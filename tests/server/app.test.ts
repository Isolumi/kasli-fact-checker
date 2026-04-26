import request from "supertest";
import { describe, expect, it, vi } from "vitest";
import { createApp } from "../../src/server/app";
import { MemoryQuotaStore } from "../../src/server/quotaStore";
import type { AnalyzeChunkRequest, Finding } from "../../src/shared";
import type { EvidenceProvider } from "../../src/server/providers/types";

function createHighConfidenceProvider() {
  const analyzeChunk = vi.fn(async (requestBody: AnalyzeChunkRequest): Promise<Finding[]> => {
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
  });

  return {
    provider: { analyzeChunk },
    analyzeChunk
  };
}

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

function createRouteApp(options?: {
  authVerifier?: () => Promise<{ id: string; email?: string }>;
  quotaStore?: MemoryQuotaStore;
  evidenceProvider?: EvidenceProvider;
  extensionOrigin?: string;
}) {
  const highConfidenceProvider = createHighConfidenceProvider();

  return {
    app: createApp({
      authVerifier:
        options?.authVerifier ?? (async () => ({ id: "user-1", email: "u@example.com" })),
      quotaStore: options?.quotaStore ?? new MemoryQuotaStore(10),
      evidenceProvider: options?.evidenceProvider ?? highConfidenceProvider.provider,
      ...(options?.extensionOrigin ? { extensionOrigin: options.extensionOrigin } : {})
    }),
    analyzeChunk: highConfidenceProvider.analyzeChunk
  };
}

describe("GET /health", () => {
  it("returns an ok response", async () => {
    const { app } = createRouteApp();

    const response = await request(app).get("/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
  });
});

describe("POST /api/analyze-chunk", () => {
  it("requires a bearer token", async () => {
    const { app, analyzeChunk } = createRouteApp();

    const response = await request(app).post("/api/analyze-chunk").send(validBody);

    expect(response.status).toBe(401);
    expect(response.body.error).toBe("missing_bearer_token");
    expect(analyzeChunk).not.toHaveBeenCalled();
  });

  it("returns high-confidence findings for an authenticated request", async () => {
    const { app } = createRouteApp();

    const response = await request(app)
      .post("/api/analyze-chunk")
      .set("Authorization", "Bearer good-token")
      .send(validBody);

    expect(response.status).toBe(200);
    expect(response.body.findings).toHaveLength(1);
    expect(response.body.findings[0].confidence).toBe("high");
  });

  it("does not reflect arbitrary CORS origins when extensionOrigin is unconfigured", async () => {
    const { app } = createRouteApp();

    const response = await request(app)
      .post("/api/analyze-chunk")
      .set("Origin", "https://extension.example")
      .set("Authorization", "Bearer good-token")
      .send(validBody);

    expect(response.status).toBe(200);
    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("rejects invalid bearer tokens", async () => {
    const { app, analyzeChunk } = createRouteApp({
      authVerifier: async () => {
        throw new Error("bad token");
      }
    });

    const response = await request(app)
      .post("/api/analyze-chunk")
      .set("Authorization", "Bearer bad-token")
      .send(validBody);

    expect(response.status).toBe(401);
    expect(response.body.error).toBe("invalid_bearer_token");
    expect(analyzeChunk).not.toHaveBeenCalled();
  });

  it("rejects invalid chunk payloads", async () => {
    const { app, analyzeChunk } = createRouteApp();

    const response = await request(app)
      .post("/api/analyze-chunk")
      .set("Authorization", "Bearer good-token")
      .send({ ...validBody, chunk: { ...validBody.chunk, text: "x".repeat(6001) } });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe("invalid_request");
    expect(analyzeChunk).not.toHaveBeenCalled();
  });

  it("returns generic JSON for malformed JSON", async () => {
    const { app, analyzeChunk } = createRouteApp();

    const response = await request(app)
      .post("/api/analyze-chunk")
      .set("Authorization", "Bearer good-token")
      .set("Content-Type", "application/json")
      .send('{"videoId":');

    expect(response.status).toBe(400);
    expect(response.type).toBe("application/json");
    expect(response.body).toEqual({ error: "invalid_request" });
    expect(response.text).not.toContain("SyntaxError");
    expect(response.text).not.toContain("src/server");
    expect(analyzeChunk).not.toHaveBeenCalled();
  });

  it("returns generic JSON when the request body is too large", async () => {
    const { app, analyzeChunk } = createRouteApp();

    const response = await request(app)
      .post("/api/analyze-chunk")
      .set("Authorization", "Bearer good-token")
      .send({
        ...validBody,
        chunk: { ...validBody.chunk, text: "x".repeat(40_000) }
      });

    expect(response.status).toBe(413);
    expect(response.type).toBe("application/json");
    expect(response.body).toEqual({ error: "payload_too_large" });
    expect(response.text).not.toContain("PayloadTooLargeError");
    expect(response.text).not.toContain("src/server");
    expect(analyzeChunk).not.toHaveBeenCalled();
  });

  it("returns generic JSON and CORS headers for unsupported JSON charsets", async () => {
    const { app, analyzeChunk } = createRouteApp({
      extensionOrigin: "https://extension.example"
    });

    const response = await request(app)
      .post("/api/analyze-chunk")
      .set("Origin", "https://extension.example")
      .set("Authorization", "Bearer good-token")
      .set("Content-Type", "application/json; charset=bogus")
      .send("{}");

    expect(response.status).toBe(415);
    expect(response.type).toBe("application/json");
    expect(response.headers["access-control-allow-origin"]).toBe("https://extension.example");
    expect(response.body).toEqual({ error: "unsupported_media_type" });
    expect(response.text).not.toContain("UnsupportedMediaTypeError");
    expect(response.text).not.toContain("src/server");
    expect(analyzeChunk).not.toHaveBeenCalled();
  });

  it("returns generic JSON and CORS headers for invalid gzip request bodies", async () => {
    const { app, analyzeChunk } = createRouteApp({
      extensionOrigin: "https://extension.example"
    });

    const response = await request(app)
      .post("/api/analyze-chunk")
      .set("Origin", "https://extension.example")
      .set("Authorization", "Bearer good-token")
      .set("Content-Type", "application/json")
      .set("Content-Encoding", "gzip")
      .send(Buffer.from("not gzipped"));

    expect(response.status).toBe(400);
    expect(response.type).toBe("application/json");
    expect(response.headers["access-control-allow-origin"]).toBe("https://extension.example");
    expect(response.body).toEqual({ error: "invalid_request" });
    expect(response.text).not.toContain("Error");
    expect(response.text).not.toContain("zlib");
    expect(response.text).not.toContain("<!DOCTYPE");
    expect(response.text).not.toContain("src/server");
    expect(analyzeChunk).not.toHaveBeenCalled();
  });

  it("enforces per-user quota", async () => {
    const highConfidenceProvider = createHighConfidenceProvider();
    const app = createApp({
      authVerifier: async () => ({ id: "user-1", email: "u@example.com" }),
      quotaStore: new MemoryQuotaStore(1),
      evidenceProvider: highConfidenceProvider.provider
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
    expect(highConfidenceProvider.analyzeChunk).toHaveBeenCalledTimes(1);
  });

  it("returns a generic analysis error when the provider throws", async () => {
    const analyzeChunk = vi.fn(async (): Promise<Finding[]> => {
      throw new Error("provider exploded");
    });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { app } = createRouteApp({ evidenceProvider: { analyzeChunk } });

    try {
      const response = await request(app)
        .post("/api/analyze-chunk")
        .set("Authorization", "Bearer good-token")
        .send(validBody);

      expect(response.status).toBe(502);
      expect(response.body).toEqual({ error: "analysis_failed" });
      expect(response.text).not.toContain("provider exploded");
      expect(analyzeChunk).toHaveBeenCalledOnce();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it("returns a generic analysis error for schema-invalid provider findings", async () => {
    const analyzeChunk = vi.fn(async (): Promise<Finding[]> => {
      return [
        {
          videoId: "abc123",
          timestampStart: 10,
          timestampEnd: 5,
          originalClaim: "Invalid finding",
          updatedAnswer: "Invalid finding",
          supersessionExplanation: "Invalid finding",
          sources: [],
          confidence: "high",
          outdatednessType: "version_sensitive"
        } as unknown as Finding
      ];
    });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { app } = createRouteApp({ evidenceProvider: { analyzeChunk } });

    try {
      const response = await request(app)
        .post("/api/analyze-chunk")
        .set("Authorization", "Bearer good-token")
        .send(validBody);

      expect(response.status).toBe(502);
      expect(response.body).toEqual({ error: "analysis_failed" });
      expect(analyzeChunk).toHaveBeenCalledOnce();
    } finally {
      errorSpy.mockRestore();
    }
  });
});

describe("MemoryQuotaStore", () => {
  it("rejects non-positive and non-finite daily limits", () => {
    expect(() => new MemoryQuotaStore(0)).toThrow("positive finite");
    expect(() => new MemoryQuotaStore(-1)).toThrow("positive finite");
    expect(() => new MemoryQuotaStore(Number.NaN)).toThrow("positive finite");
    expect(() => new MemoryQuotaStore(Number.POSITIVE_INFINITY)).toThrow("positive finite");
    expect(() => new MemoryQuotaStore(1.5)).toThrow("positive finite");
  });
});
