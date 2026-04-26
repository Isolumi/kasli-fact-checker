import { describe, expect, it } from "vitest";
import { chunkTranscript } from "../../src/shared/transcript";
import type { TranscriptSegment } from "../../src/shared/types";

describe("chunkTranscript", () => {
  it("groups timestamped transcript segments into bounded chunks", () => {
    const segments: TranscriptSegment[] = [
      { text: "In 2020 the tool was called Alpha.", startMs: 0, endMs: 10_000 },
      { text: "It was renamed in 2024.", startMs: 10_000, endMs: 25_000 },
      { text: "This later sentence starts a new minute.", startMs: 75_000, endMs: 90_000 }
    ];

    const chunks = chunkTranscript(segments, { targetChunkMs: 60_000, maxChars: 500 });

    expect(chunks).toEqual([
      {
        chunkId: "0-25000",
        text: "In 2020 the tool was called Alpha.\nIt was renamed in 2024.",
        startMs: 0,
        endMs: 25_000
      },
      {
        chunkId: "75000-90000",
        text: "This later sentence starts a new minute.",
        startMs: 75_000,
        endMs: 90_000
      }
    ]);
  });

  it("drops blank segments and preserves useful text", () => {
    const segments: TranscriptSegment[] = [
      { text: "   ", startMs: 0, endMs: 1_000 },
      { text: "The policy changed last year.", startMs: 1_000, endMs: 5_000 }
    ];

    expect(chunkTranscript(segments)).toHaveLength(1);
    expect(chunkTranscript(segments)[0]?.text).toBe("The policy changed last year.");
  });

  it("splits a single segment that exceeds the character limit", () => {
    const text = "alpha beta gamma delta epsilon zeta eta theta";
    const segments: TranscriptSegment[] = [
      {
        text,
        startMs: 0,
        endMs: 20_000
      }
    ];

    const chunks = chunkTranscript(segments, { targetChunkMs: 60_000, maxChars: 18 });

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.text.length <= 18)).toBe(true);
    expect(chunks.map((chunk) => chunk.text).join(" ")).toBe(text);
    expect(chunks.every((chunk) => chunk.endMs > chunk.startMs)).toBe(true);
  });

  it("hard-splits a single long word to keep chunk text within maxChars", () => {
    const text = "x".repeat(45);
    const segments: TranscriptSegment[] = [{ text, startMs: 0, endMs: 45_000 }];

    const chunks = chunkTranscript(segments, { targetChunkMs: 60_000, maxChars: 10 });

    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.text.length <= 10)).toBe(true);
    expect(chunks.map((chunk) => chunk.text).join("")).toBe(text);
  });

  it("splits a single segment that exceeds the target duration", () => {
    const segments: TranscriptSegment[] = [
      {
        text: "alpha beta gamma delta epsilon zeta",
        startMs: 0,
        endMs: 125_000
      }
    ];

    const chunks = chunkTranscript(segments, { targetChunkMs: 60_000, maxChars: 500 });

    expect(chunks).toHaveLength(3);
    expect(chunks.every((chunk) => chunk.endMs - chunk.startMs <= 60_000)).toBe(true);
    expect(chunks.every((chunk) => chunk.endMs > chunk.startMs)).toBe(true);
    expect(chunks.map((chunk) => chunk.text).join(" ")).toBe(
      "alpha beta gamma delta epsilon zeta"
    );
  });

  it("keeps a short indivisible long-duration segment as one non-duplicated chunk", () => {
    const segments: TranscriptSegment[] = [{ text: "a", startMs: 0, endMs: 125_000 }];

    const chunks = chunkTranscript(segments, { targetChunkMs: 60_000, maxChars: 500 });

    expect(chunks).toEqual([
      {
        chunkId: "0-125000",
        text: "a",
        startMs: 0,
        endMs: 125_000
      }
    ]);
  });
});
