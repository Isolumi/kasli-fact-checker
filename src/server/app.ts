import cors from "cors";
import express from "express";
import type { ErrorRequestHandler } from "express";
import { AnalyzeChunkRequestSchema, AnalyzeChunkResponseSchema } from "../shared";
import type { AuthVerifier } from "./auth";
import { readBearerToken } from "./auth";
import type { QuotaStore } from "./quotaStore";
import type { EvidenceProvider } from "./providers/types";

export interface CreateAppOptions {
  authVerifier: AuthVerifier;
  quotaStore: QuotaStore;
  evidenceProvider: EvidenceProvider;
  extensionOrigin?: string;
}

interface JsonBodyError {
  type?: string;
}

function isJsonBodyError(error: unknown): error is JsonBodyError {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  return (
    "type" in error &&
    (error.type === "entity.parse.failed" || error.type === "entity.too.large")
  );
}

const jsonBodyErrorHandler: ErrorRequestHandler = (error, _request, response, next) => {
  if (!isJsonBodyError(error)) {
    next(error);
    return;
  }

  if (error.type === "entity.too.large") {
    response.status(413).json({ error: "payload_too_large" });
    return;
  }

  response.status(400).json({ error: "invalid_request" });
};

export function createApp(options: CreateAppOptions) {
  const app = express();

  app.use(express.json({ limit: "32kb" }));
  app.use(
    cors({
      origin: options.extensionOrigin ?? true,
      methods: ["GET", "POST"],
      allowedHeaders: ["Content-Type", "Authorization"]
    })
  );

  app.get("/health", (_request, response) => {
    response.json({ ok: true });
  });

  app.post("/api/analyze-chunk", async (request, response) => {
    const token = readBearerToken(request.header("Authorization"));

    if (!token) {
      response.status(401).json({ error: "missing_bearer_token" });
      return;
    }

    let user;
    try {
      user = await options.authVerifier(token);
    } catch {
      response.status(401).json({ error: "invalid_bearer_token" });
      return;
    }

    const parsed = AnalyzeChunkRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: "invalid_request", issues: parsed.error.issues });
      return;
    }

    const quotaAccepted = await options.quotaStore.consume(user.id);
    if (!quotaAccepted) {
      response.status(429).json({ error: "quota_reached" });
      return;
    }

    try {
      const findings = await options.evidenceProvider.analyzeChunk(parsed.data);
      const responseBody = AnalyzeChunkResponseSchema.parse({ findings });
      response.json(responseBody);
    } catch (error) {
      console.error(error);
      response.status(502).json({ error: "analysis_failed" });
    }
  });

  app.use(jsonBodyErrorHandler);

  return app;
}
