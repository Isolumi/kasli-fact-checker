import { describe, expect, it } from "vitest";
import { AnalyzeChunkResponseSchema } from "../../src/shared";
import type { AnalyzeChunkRequest } from "../../src/shared";
import { MockEvidenceProvider } from "../../src/server/providers/mockProvider";

const baseRequest: AnalyzeChunkRequest = {
  videoId: "abc123",
  videoTitle: "Demo video",
  channelName: "Demo channel",
  chunk: {
    chunkId: "0-30000",
    startMs: 0,
    endMs: 30_000,
    text: "Normal transcript text."
  }
};

describe("MockEvidenceProvider", () => {
  it("returns no findings for normal text", async () => {
    const provider = new MockEvidenceProvider();

    const findings = await provider.analyzeChunk(baseRequest);

    expect(findings).toEqual([]);
  });

  it("returns schema-valid findings for demo outdatedness triggers", async () => {
    const provider = new MockEvidenceProvider();

    for (const text of [
      "This API only supports the old endpoint.",
      "This is an outdated demo claim."
    ]) {
      const findings = await provider.analyzeChunk({
        ...baseRequest,
        chunk: { ...baseRequest.chunk, text }
      });

      expect(findings).toHaveLength(1);
      expect(() => AnalyzeChunkResponseSchema.parse({ findings })).not.toThrow();
      expect(findings[0]?.confidence).toBe("high");
    }
  });
});
