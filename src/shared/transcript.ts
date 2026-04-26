import type { TranscriptChunk, TranscriptSegment } from "./types";

export interface ChunkTranscriptOptions {
  targetChunkMs?: number;
  maxChars?: number;
}

const DEFAULT_TARGET_CHUNK_MS = 60_000;
const DEFAULT_MAX_CHARS = 4_000;

export function chunkTranscript(
  segments: TranscriptSegment[],
  options: ChunkTranscriptOptions = {}
): TranscriptChunk[] {
  const targetChunkMs = options.targetChunkMs ?? DEFAULT_TARGET_CHUNK_MS;
  const maxChars = options.maxChars ?? DEFAULT_MAX_CHARS;
  const cleanSegments = segments
    .map((segment) => ({ ...segment, text: normalizeTranscriptText(segment.text) }))
    .filter((segment) => segment.text.length > 0)
    .sort((a, b) => a.startMs - b.startMs);

  const chunks: TranscriptChunk[] = [];
  let active: TranscriptSegment[] = [];

  for (const segment of cleanSegments) {
    if (active.length === 0) {
      active.push(segment);
      continue;
    }

    const start = active[0]?.startMs ?? segment.startMs;
    const currentText = active.map((item) => item.text).join("\n");
    const nextText = `${currentText}\n${segment.text}`;
    const exceedsTime = segment.endMs - start > targetChunkMs;
    const exceedsChars = nextText.length > maxChars;

    if (exceedsTime || exceedsChars) {
      chunks.push(toChunk(active));
      active = [segment];
    } else {
      active.push(segment);
    }
  }

  if (active.length > 0) {
    chunks.push(toChunk(active));
  }

  return chunks;
}

export function normalizeTranscriptText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function toChunk(segments: TranscriptSegment[]): TranscriptChunk {
  const first = segments[0];
  const last = segments[segments.length - 1];

  if (!first || !last) {
    throw new Error("Cannot create a transcript chunk from an empty segment list.");
  }

  return {
    chunkId: `${first.startMs}-${last.endMs}`,
    text: segments.map((segment) => segment.text).join("\n"),
    startMs: first.startMs,
    endMs: last.endMs
  };
}
