import { describe, expect, it, vi } from "vitest";
import { analyzeChunk } from "../../src/extension/apiClient";
import type { AnalyzeChunkRequest } from "../../src/shared";

const body: AnalyzeChunkRequest = {
  videoId: "abc123",
  chunk: {
    chunkId: "0-30000",
    startMs: 0,
    endMs: 30_000,
    text: "This is an outdated demo claim."
  }
};

describe("analyzeChunk", () => {
  it("sends an authenticated analysis request", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ findings: [] })
    });

    const response = await analyzeChunk({
      apiBaseUrl: "http://localhost:8787",
      accessToken: "token",
      request: body,
      fetchImpl: fetchMock
    });

    expect(response.findings).toEqual([]);
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8787/api/analyze-chunk",
      expect.objectContaining({
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer token"
        }
      })
    );
  });

  it("maps quota failures to quota_reached", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({ error: "quota_reached" })
    });

    await expect(
      analyzeChunk({
        apiBaseUrl: "http://localhost:8787",
        accessToken: "token",
        request: body,
        fetchImpl: fetchMock
      })
    ).rejects.toThrow("quota_reached");
  });
});
