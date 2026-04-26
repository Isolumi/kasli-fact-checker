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
    .sort((a, b) => a.startMs - b.startMs)
    .flatMap((segment) => splitOversizedSegment(segment, targetChunkMs, maxChars));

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

function splitOversizedSegment(
  segment: TranscriptSegment,
  targetChunkMs: number,
  maxChars: number
): TranscriptSegment[] {
  const durationMs = segment.endMs - segment.startMs;
  const targetPieceCount = Math.max(
    Math.ceil(segment.text.length / maxChars),
    Math.ceil(durationMs / targetChunkMs)
  );

  if (targetPieceCount <= 1) {
    return [segment];
  }

  // maxChars is hard; duration only asks for more pieces when text can split without duplication.
  const textPieces = splitTextWithoutDuplicating(segment.text, targetPieceCount, maxChars);
  const pieceTotal = textPieces.length;

  return textPieces.map((text, index) => {
    const rawStartMs = Math.round(segment.startMs + (durationMs * index) / pieceTotal);
    const rawEndMs =
      index === pieceTotal - 1
        ? segment.endMs
        : Math.round(segment.startMs + (durationMs * (index + 1)) / pieceTotal);
    const startMs = Math.min(rawStartMs, segment.endMs - 1);
    const endMs = Math.max(startMs + 1, rawEndMs);

    return {
      text,
      startMs,
      endMs
    };
  });
}

function splitTextWithoutDuplicating(
  text: string,
  targetPieceCount: number,
  maxChars: number
): string[] {
  const pieces = splitTextForHardCharacterLimit(text, maxChars);

  while (pieces.length < targetPieceCount) {
    const splitIndex = findLongestSplittablePieceIndex(pieces);

    if (splitIndex === undefined) {
      break;
    }

    const piece = pieces[splitIndex];

    if (piece === undefined) {
      break;
    }

    const splitPieces = splitPieceOnWordBoundary(piece);

    if (!splitPieces) {
      break;
    }

    pieces.splice(splitIndex, 1, ...splitPieces);
  }

  return pieces;
}

function splitTextForHardCharacterLimit(text: string, maxChars: number): string[] {
  const pieces: string[] = [];
  let active = "";

  for (const word of text.split(" ")) {
    if (word.length > maxChars) {
      if (active.length > 0) {
        pieces.push(active);
        active = "";
      }

      for (let start = 0; start < word.length; start += maxChars) {
        pieces.push(word.slice(start, start + maxChars));
      }

      continue;
    }

    if (active.length === 0) {
      active = word;
      continue;
    }

    const next = `${active} ${word}`;

    if (next.length <= maxChars) {
      active = next;
    } else {
      pieces.push(active);
      active = word;
    }
  }

  if (active.length > 0) {
    pieces.push(active);
  }

  return pieces;
}

function findLongestSplittablePieceIndex(pieces: string[]): number | undefined {
  let splitIndex: number | undefined;
  let longestLength = 1;

  pieces.forEach((piece, index) => {
    const boundary = findNearestWordBoundary(piece, Math.ceil(piece.length / 2));

    if (boundary !== undefined && piece.length > longestLength) {
      splitIndex = index;
      longestLength = piece.length;
    }
  });

  return splitIndex;
}

function splitPieceOnWordBoundary(piece: string): [string, string] | undefined {
  if (piece.length <= 1) {
    return undefined;
  }

  const midpoint = Math.ceil(piece.length / 2);
  const boundary = findNearestWordBoundary(piece, midpoint);

  if (boundary !== undefined) {
    return [piece.slice(0, boundary).trim(), piece.slice(boundary + 1).trim()];
  }

  return undefined;
}

function findNearestWordBoundary(text: string, midpoint: number): number | undefined {
  let bestBoundary: number | undefined;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (let index = 1; index < text.length - 1; index += 1) {
    if (text[index] === " ") {
      const distance = Math.abs(index - midpoint);

      if (
        distance < bestDistance ||
        (distance === bestDistance && (bestBoundary === undefined || index > bestBoundary))
      ) {
        bestBoundary = index;
        bestDistance = distance;
      }
    }
  }

  return bestBoundary;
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
