import { describe, expect, it, vi } from "vitest";
import { OpenAIEvidenceProvider } from "../../src/server/providers/openaiProvider";
import type { AnalyzeChunkRequest } from "../../src/shared";

const requestBody: AnalyzeChunkRequest = {
  videoId: "abc123",
  videoTitle: "Demo video",
  channelName: "Demo channel",
  chunk: {
    chunkId: "0-30000",
    startMs: 0,
    endMs: 30_000,
    text: "This software only supports the old endpoint."
  }
};

describe("OpenAIEvidenceProvider", () => {
  it("passes transcript context to the Responses API and returns parsed findings", async () => {
    const expectedFinding = {
      videoId: "abc123",
      timestampStart: 0,
      timestampEnd: 30,
      originalClaim: "This software only supports the old endpoint.",
      updatedAnswer: "The software now supports the Responses endpoint.",
      supersessionExplanation: "Current docs supersede the old endpoint claim.",
      sources: [
        {
          title: "Current docs",
          url: "https://example.com/current",
          publisher: "Example",
          publishedAt: "2026-02-01"
        },
        {
          title: "Migration docs",
          url: "https://example.com/migrate",
          publisher: "Example",
          retrievedAt: "2026-04-25"
        }
      ],
      confidence: "high",
      outdatednessType: "version_sensitive"
    };
    const parse = vi.fn().mockResolvedValue({
      output_parsed: {
        findings: [expectedFinding]
      }
    });

    const provider = new OpenAIEvidenceProvider({
      client: { responses: { parse } },
      model: "gpt-5"
    });

    const findings = await provider.analyzeChunk(requestBody);

    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      originalClaim: expectedFinding.originalClaim,
      updatedAnswer: expectedFinding.updatedAnswer,
      supersessionExplanation: expectedFinding.supersessionExplanation,
      sources: expectedFinding.sources
    });
    expect(parse).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "gpt-5",
        tools: [{ type: "web_search" }]
      })
    );

    const parseInput = parse.mock.calls[0]?.[0] as
      | { input?: Array<{ role?: string; content?: unknown }> }
      | undefined;
    const userMessage = parseInput?.input?.find((message) => message.role === "user");

    expect(userMessage?.content).toEqual(expect.stringContaining("Video ID: abc123"));
    expect(userMessage?.content).toEqual(expect.stringContaining("Video title: Demo video"));
    expect(userMessage?.content).toEqual(expect.stringContaining("Channel: Demo channel"));
    expect(userMessage?.content).toEqual(expect.stringContaining("Chunk start ms: 0"));
    expect(userMessage?.content).toEqual(expect.stringContaining("Chunk end ms: 30000"));
    expect(userMessage?.content).toEqual(
      expect.stringContaining("This software only supports the old endpoint.")
    );
  });

  it("filters non-high-confidence findings", async () => {
    const parse = vi.fn().mockResolvedValue({
      output_parsed: {
        findings: [
          {
            videoId: "abc123",
            timestampStart: 0,
            timestampEnd: 30,
            originalClaim: "Weak claim.",
            updatedAnswer: "Weak answer.",
            supersessionExplanation: "Weak explanation.",
            sources: [
              {
                title: "Source one",
                url: "https://example.com/one",
                publisher: "Example",
                retrievedAt: "2026-04-25"
              },
              {
                title: "Source two",
                url: "https://example.com/two",
                publisher: "Example",
                retrievedAt: "2026-04-25"
              }
            ],
            confidence: "medium",
            outdatednessType: "event_status"
          }
        ]
      }
    });

    const provider = new OpenAIEvidenceProvider({
      client: { responses: { parse } },
      model: "gpt-5"
    });

    await expect(provider.analyzeChunk(requestBody)).rejects.toThrow();
  });
});
