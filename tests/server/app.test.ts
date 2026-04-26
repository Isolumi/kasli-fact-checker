import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../../src/server/app";
import { MemoryQuotaStore } from "../../src/server/quotaStore";
import type { EvidenceProvider } from "../../src/server/providers/types";

const highConfidenceProvider: EvidenceProvider = {
  async analyzeChunk(requestBody) {
    return [
      {
        videoId: requestBody.videoId,
        timestampStart: requestBody.chunk.startMs / 1000,
        timestampEnd: requestBody.chunk.endMs / 1000,
        originalClaim: "This API only supports the old endpoint.",
        updatedAnswer: "The current API supports the Responses endpoint.",
        supersessionExplanation: "The cited current docs supersede the older endpoint guidance.",
        sources: [
          {
            title: "Current API docs",
            url: "https://example.com/current",
            publisher: "Example Docs",
            publishedAt: "2026-01-15"
          },
          {
            title: "Migration guide",
            url: "https://example.com/migration",
            publisher: "Example Docs",
            retrievedAt: "2026-04-25"
          }
        ],
        confidence: "high",
        outdatednessType: "version_sensitive"
      }
    ];
  }
};

const validBody = {
  videoId: "abc123",
  videoTitle: "Demo video",
  channelName: "Demo channel",
  chunk: {
    chunkId: "0-30000",
    startMs: 0,
    endMs: 30_000,
    text: "This API only supports the old endpoint."
  }
};

describe("POST /api/analyze-chunk", () => {
  it("requires a bearer token", async () => {
    const app = createApp({
      authVerifier: async () => ({ id: "user-1", email: "u@example.com" }),
      quotaStore: new MemoryQuotaStore(10),
      evidenceProvider: highConfidenceProvider
    });

    const response = await request(app).post("/api/analyze-chunk").send(validBody);

    expect(response.status).toBe(401);
    expect(response.body.error).toBe("missing_bearer_token");
  });

  it("returns high-confidence findings for an authenticated request", async () => {
    const app = createApp({
      authVerifier: async () => ({ id: "user-1", email: "u@example.com" }),
      quotaStore: new MemoryQuotaStore(10),
      evidenceProvider: highConfidenceProvider
    });

    const response = await request(app)
      .post("/api/analyze-chunk")
      .set("Authorization", "Bearer good-token")
      .send(validBody);

    expect(response.status).toBe(200);
    expect(response.body.findings).toHaveLength(1);
    expect(response.body.findings[0].confidence).toBe("high");
  });

  it("rejects invalid chunk payloads", async () => {
    const app = createApp({
      authVerifier: async () => ({ id: "user-1", email: "u@example.com" }),
      quotaStore: new MemoryQuotaStore(10),
      evidenceProvider: highConfidenceProvider
    });

    const response = await request(app)
      .post("/api/analyze-chunk")
      .set("Authorization", "Bearer good-token")
      .send({ ...validBody, chunk: { ...validBody.chunk, text: "x".repeat(6001) } });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe("invalid_request");
  });

  it("enforces per-user quota", async () => {
    const app = createApp({
      authVerifier: async () => ({ id: "user-1", email: "u@example.com" }),
      quotaStore: new MemoryQuotaStore(1),
      evidenceProvider: highConfidenceProvider
    });

    await request(app)
      .post("/api/analyze-chunk")
      .set("Authorization", "Bearer good-token")
      .send(validBody);

    const response = await request(app)
      .post("/api/analyze-chunk")
      .set("Authorization", "Bearer good-token")
      .send(validBody);

    expect(response.status).toBe(429);
    expect(response.body.error).toBe("quota_reached");
  });
});
