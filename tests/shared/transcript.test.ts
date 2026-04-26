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
});
