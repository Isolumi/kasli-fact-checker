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

interface BodyParserHttpError {
  status?: number;
  statusCode?: number;
  type?: string;
}

function getHttpErrorStatus(error: { status?: number; statusCode?: number }): number | null {
  const status = error.status ?? error.statusCode;
  if (typeof status !== "number") {
    return null;
  }

  return Number.isInteger(status) && status >= 400 && status < 500 ? status : null;
}

function isHttpError(error: unknown): error is BodyParserHttpError {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const candidate = error as BodyParserHttpError;
  return getHttpErrorStatus(candidate) !== null;
}

const bodyParserErrorHandler: ErrorRequestHandler = (error, _request, response, next) => {
  if (
    !isHttpError(error) ||
    response.locals.bodyParserStarted !== true ||
    response.locals.bodyParserComplete === true
  ) {
    next(error);
    return;
  }

  const status = getHttpErrorStatus(error);
  const type = typeof error.type === "string" ? error.type : "";

  if (type === "entity.too.large" || status === 413) {
    response.status(413).json({ error: "payload_too_large" });
    return;
  }

  if (type.endsWith(".unsupported") || status === 415) {
    response.status(415).json({ error: "unsupported_media_type" });
    return;
  }

  response.status(400).json({ error: "invalid_request" });
};

export function createApp(options: CreateAppOptions) {
  const app = express();

  app.use(
    cors({
      origin: options.extensionOrigin ?? false,
      methods: ["GET", "POST"],
      allowedHeaders: ["Content-Type", "Authorization"]
    })
  );
  app.use((_request, response, next) => {
    response.locals.bodyParserStarted = true;
    response.locals.bodyParserComplete = false;
    next();
  });
  app.use(express.json({ limit: "32kb" }));
  app.use((_request, response, next) => {
    response.locals.bodyParserComplete = true;
    next();
  });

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

  app.use(bodyParserErrorHandler);

  return app;
}
