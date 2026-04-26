import { chunkTranscript, type TranscriptChunk } from "../shared";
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

const LOOKAHEAD_MS = 30_000;

async function requestPlayerResponse(): Promise<unknown> {
  return new Promise((resolve) => {
    const listener = (event: MessageEvent) => {
      if (event.source !== window || event.data?.source !== "kasli-page-bridge") {
        return;
      }

      if (event.data.type === "KASLI_PLAYER_RESPONSE") {
        window.removeEventListener("message", listener);
        resolve(event.data.payload);
      }
    };

    window.addEventListener("message", listener);

    const script = document.createElement("script");
    script.src = chrome.runtime.getURL("pageBridge.js");
    script.onload = () => script.remove();
    (document.head || document.documentElement).appendChild(script);
  });
}

async function scanCurrentVideo() {
  const metadata = resolveVideoMetadata(document, window.location.href);

  if (!metadata.videoId || metadata.videoId === activeVideoId) {
    return;
  }

  activeVideoId = metadata.videoId;
  activeMetadata = metadata;
  activeChunks = [];
  sentChunkIds = new Set();
  chrome.runtime.sendMessage({ type: "VIDEO_CHANGED", payload: metadata });

  const playerResponse = await requestPlayerResponse();
  const track = chooseCaptionTrack(extractCaptionTracks(playerResponse));

  if (!track) {
    chrome.runtime.sendMessage({
      type: "NO_TRANSCRIPT",
      payload: { videoId: metadata.videoId }
    });
    return;
  }

  const segments = await fetchTranscriptSegments(track);
  activeChunks = chunkTranscript(segments);
  emitChunksForPlayback();
}

function emitChunksForPlayback() {
  if (!activeMetadata || activeChunks.length === 0) {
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

void scanCurrentVideo();
