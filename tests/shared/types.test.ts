import { describe, expect, it } from "vitest";
import {
  AnalyzeChunkRequestSchema,
  FindingSchema,
  TranscriptSegmentSchema
} from "../../src/shared/types";

function createValidFinding() {
  return {
    videoId: "abc123",
    timestampStart: 10,
    timestampEnd: 20,
    originalClaim: "The API uses the old endpoint.",
    updatedAnswer: "The current API uses the Responses endpoint.",
    supersessionExplanation: "The newer docs replace the old endpoint guidance.",
    sources: [
      {
        title: "API docs",
        url: "https://example.com/docs",
        publisher: "Example",
        publishedAt: "2026-01-15"
      },
      {
        title: "Migration guide",
        url: "https://example.com/migrate",
        publisher: "Example",
        retrievedAt: "2026-04-25T18:45:00Z"
      }
    ],
    confidence: "high",
    outdatednessType: "version_sensitive"
  };
}

describe("shared schemas", () => {
  it("validates transcript segment timing", () => {
    expect(() =>
      TranscriptSegmentSchema.parse({ text: "valid", startMs: 500, endMs: 400 })
    ).toThrow();
  });

  it("accepts a valid high-confidence finding", () => {
    const parsed = FindingSchema.parse(createValidFinding());

    expect(parsed.sources).toHaveLength(2);
  });

  it("rejects an inverted finding timestamp range", () => {
    expect(() =>
      FindingSchema.parse({
        ...createValidFinding(),
        timestampStart: 20,
        timestampEnd: 10
      })
    ).toThrow();
  });

  it("rejects malformed source date strings", () => {
    for (const dateField of [{ publishedAt: "not-a-date" }, { retrievedAt: "not-a-date" }]) {
      expect(() =>
        FindingSchema.parse({
          ...createValidFinding(),
          sources: [
            {
              title: "Bad date source",
              url: "https://example.com/bad-date",
              publisher: "Example",
              ...dateField
            },
            {
              title: "Valid date source",
              url: "https://example.com/valid-date",
              publisher: "Example",
              retrievedAt: "2026-04-25"
            }
          ]
        })
      ).toThrow();
    }
  });

  it("rejects oversized transcript chunk requests", () => {
    expect(() =>
      AnalyzeChunkRequestSchema.parse({
        videoId: "abc123",
        videoTitle: "Demo",
        channelName: "Channel",
        chunk: {
          chunkId: "0-1",
          startMs: 0,
          endMs: 1,
          text: "x".repeat(6001)
        }
      })
    ).toThrow();
  });
});
