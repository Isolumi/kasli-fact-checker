import { chunkTranscript, type TranscriptChunk } from "../shared";
import {
  isCurrentScan,
  isPlayerResponseForVideo,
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
let pendingScanVideoId: string | null = null;
let scanGeneration = 0;
let announcedVideoId: string | null = null;

const LOOKAHEAD_MS = 30_000;
const PLAYER_RESPONSE_TIMEOUT_MS = 5_000;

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

    const segments = await fetchTranscriptSegments(track);

    if (!isStillCurrentScan(scan)) {
      return;
    }

    setActiveTranscript(metadata, chunkTranscript(segments));
    emitChunksForPlayback();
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
    (chunk) => chunk.startMs <= currentMs + LOOKAHEAD_MS && !sentChunkIds.has(chunk.chunkId)
  );

  if (readyChunks.length === 0) {
    return;
  }

  for (const chunk of readyChunks) {
    sentChunkIds.add(chunk.chunkId);
  }

  chrome.runtime.sendMessage({
    type: "TRANSCRIPT_CHUNKS",
    payload: { ...activeMetadata, chunks: readyChunks }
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
