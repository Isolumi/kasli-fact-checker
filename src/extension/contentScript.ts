import { chunkTranscript, type TranscriptChunk } from "../shared";
import {
  isCurrentScan,
  isPlayerResponseForVideo,
  isTranscriptChunksAckOk,
  nextScanFailureRecord,
  type ScanFailureRecord,
  type ScanIdentity
} from "./contentScriptHelpers";
import type { VideoMetadata, WorkerToContentMessage } from "./messages";
import {
  chooseCaptionTrack,
  extractCaptionTracks,
  fetchTranscriptSegments,
  resolveVideoMetadata
} from "./transcriptExtractor";
import { showFindingToast } from "./toast";

let activeVideoId: string | null = null;
let activeMetadata: VideoMetadata | null = null;
let activeChunks: TranscriptChunk[] = [];
let sentChunkIds = new Set<string>();
let pendingChunkIds = new Set<string>();
let pendingScanVideoId: string | null = null;
let scanGeneration = 0;
let announcedVideoId: string | null = null;
let scanFailureRecord: ScanFailureRecord | null = null;

const LOOKAHEAD_MS = 30_000;
const PLAYER_RESPONSE_TIMEOUT_MS = 5_000;
const MAX_SCAN_DISCOVERY_FAILURES = 3;

async function requestPlayerResponse(): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let timeoutId: number | undefined;
    const script = document.createElement("script");

    const listener = (event: MessageEvent) => {
      if (event.source !== window || event.data?.source !== "kasli-page-bridge") {
        return;
      }

      if (event.data.type === "KASLI_PLAYER_RESPONSE") {
        resolveOnce(event.data.payload);
      }
    };

    const cleanup = () => {
      window.removeEventListener("message", listener);
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }
      script.onload = null;
      script.onerror = null;
      script.remove();
    };

    const resolveOnce = (value: unknown) => {
      if (settled) {
        return;
      }

      settled = true;
      cleanup();
      resolve(value);
    };

    const rejectOnce = (error: Error) => {
      if (settled) {
        return;
      }

      settled = true;
      cleanup();
      reject(error);
    };

    window.addEventListener("message", listener);

    script.src = chrome.runtime.getURL("pageBridge.js");
    script.onload = () => script.remove();
    script.onerror = () => rejectOnce(new Error("player_response_script_error"));
    timeoutId = window.setTimeout(
      () => rejectOnce(new Error("player_response_timeout")),
      PLAYER_RESPONSE_TIMEOUT_MS
    );
    (document.head || document.documentElement).appendChild(script);
  });
}

async function scanCurrentVideo() {
  const metadata = resolveVideoMetadata(document, window.location.href);

  if (!metadata.videoId || metadata.videoId === activeVideoId) {
    return;
  }

  if (metadata.videoId === pendingScanVideoId) {
    return;
  }

  const scan = startScan(metadata.videoId);
  announceVideoChanged(metadata);

  try {
    const playerResponse = await requestPlayerResponse();

    if (!isStillCurrentScan(scan) || !isPlayerResponseForVideo(playerResponse, metadata.videoId)) {
      if (isStillCurrentScan(scan)) {
        handleScanDiscoveryFailure(scan, metadata);
      }
      return;
    }

    const track = chooseCaptionTrack(extractCaptionTracks(playerResponse));

    if (!isStillCurrentScan(scan)) {
      return;
    }

    if (!track) {
      setActiveTranscript(metadata, []);
      chrome.runtime.sendMessage({
        type: "NO_TRANSCRIPT",
        payload: { videoId: metadata.videoId }
      });
      return;
    }

    let segments;
    try {
      segments = await fetchTranscriptSegments(track);
    } catch (error) {
      if (isStillCurrentScan(scan)) {
        console.error("Kasli transcript fetch failed", error);
        handleScanDiscoveryFailure(scan, metadata);
      }
      return;
    }

    if (!isStillCurrentScan(scan)) {
      return;
    }

    setActiveTranscript(metadata, chunkTranscript(segments));
    emitChunksForPlayback();
  } catch (error) {
    if (isStillCurrentScan(scan)) {
      console.error("Kasli player response discovery failed", error);
      handleScanDiscoveryFailure(scan, metadata);
    }
  } finally {
    if (isStillCurrentScan(scan)) {
      pendingScanVideoId = null;
    }
  }
}

function emitChunksForPlayback() {
  if (!activeMetadata || activeChunks.length === 0) {
    return;
  }

  const currentMetadata = resolveVideoMetadata(document, window.location.href);
  if (currentMetadata.videoId !== activeMetadata.videoId) {
    return;
  }

  const video = document.querySelector("video");
  const currentMs = Math.round((video?.currentTime ?? 0) * 1000);
  const readyChunks = activeChunks.filter(
    (chunk) =>
      chunk.startMs <= currentMs + LOOKAHEAD_MS &&
      !sentChunkIds.has(chunk.chunkId) &&
      !pendingChunkIds.has(chunk.chunkId)
  );

  if (readyChunks.length === 0) {
    return;
  }

  const videoId = activeMetadata.videoId;
  const chunkIds = readyChunks.map((chunk) => chunk.chunkId);

  for (const chunk of readyChunks) {
    pendingChunkIds.add(chunk.chunkId);
  }

  void chrome.runtime
    .sendMessage({
      type: "TRANSCRIPT_CHUNKS",
      payload: { ...activeMetadata, chunks: readyChunks }
    })
    .then((response) => {
      completeChunkSend(videoId, chunkIds, isTranscriptChunksAckOk(response));
    })
    .catch((error) => {
      console.error("Kasli transcript chunk send failed", error);
      completeChunkSend(videoId, chunkIds, false);
    });
}

function startScan(videoId: string): ScanIdentity {
  scanGeneration += 1;
  pendingScanVideoId = videoId;

  return { token: scanGeneration, videoId };
}

function isStillCurrentScan(scan: ScanIdentity): boolean {
  return (
    pendingScanVideoId !== null &&
    isCurrentScan(scan, { token: scanGeneration, videoId: pendingScanVideoId })
  );
}

function announceVideoChanged(metadata: VideoMetadata) {
  if (announcedVideoId === metadata.videoId) {
    return;
  }

  announcedVideoId = metadata.videoId;
  chrome.runtime.sendMessage({ type: "VIDEO_CHANGED", payload: metadata });
}

function setActiveTranscript(metadata: VideoMetadata, chunks: TranscriptChunk[]) {
  activeVideoId = metadata.videoId;
  activeMetadata = metadata;
  activeChunks = chunks;
  sentChunkIds = new Set();
  pendingChunkIds = new Set();
  scanFailureRecord = null;
}

function handleScanDiscoveryFailure(scan: ScanIdentity, metadata: VideoMetadata) {
  if (!isStillCurrentScan(scan)) {
    return;
  }

  scanFailureRecord = nextScanFailureRecord(scanFailureRecord, metadata.videoId);

  if (scanFailureRecord.failures < MAX_SCAN_DISCOVERY_FAILURES) {
    return;
  }

  markScanUnavailable(metadata);
}

function markScanUnavailable(metadata: VideoMetadata) {
  activeVideoId = metadata.videoId;
  activeMetadata = metadata;
  activeChunks = [];
  sentChunkIds = new Set();
  pendingChunkIds = new Set();
  scanFailureRecord = null;

  chrome.runtime.sendMessage({
    type: "SCAN_UNAVAILABLE",
    payload: { videoId: metadata.videoId }
  });
}

function completeChunkSend(videoId: string, chunkIds: string[], accepted: boolean) {
  if (activeMetadata?.videoId !== videoId) {
    return;
  }

  for (const chunkId of chunkIds) {
    pendingChunkIds.delete(chunkId);

    if (accepted) {
      sentChunkIds.add(chunkId);
    }
  }
}

chrome.runtime.onMessage.addListener((message: WorkerToContentMessage) => {
  if (message.type === "FINDINGS_UPDATED" && message.payload.findings.length > 0) {
    const [firstFinding] = message.payload.findings;
    if (firstFinding) {
      showFindingToast(firstFinding);
    }
  }
});

setInterval(() => {
  void scanCurrentVideo().catch((error) => {
    console.error("Kasli scan failed", error);
  });
  emitChunksForPlayback();
}, 2_000);

void scanCurrentVideo().catch((error) => {
  console.error("Kasli scan failed", error);
});
