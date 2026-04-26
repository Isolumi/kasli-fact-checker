import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import {
  EvidenceSourceDateStringSchema,
  FindingSchema,
  OutdatednessTypeSchema,
  type AnalyzeChunkRequest,
  type Finding
} from "../../shared";
import type { EvidenceProvider } from "./types";

const ModelResultSchema = z.object({
  findings: z.array(FindingSchema)
});

const ModelTextFormatSchema = z.object({
  findings: z.array(
    z
      .object({
        videoId: z.string().min(1),
        timestampStart: z.number().nonnegative(),
        timestampEnd: z.number().positive(),
        originalClaim: z.string().min(1),
        updatedAnswer: z.string().min(1),
        supersessionExplanation: z.string().min(1),
        sources: z
          .array(
            z
              .object({
                title: z.string().min(1),
                url: z.string().url(),
                publisher: z.string().min(1),
                publishedAt: EvidenceSourceDateStringSchema.nullable(),
                retrievedAt: EvidenceSourceDateStringSchema.nullable()
              })
              .refine((value) => Boolean(value.publishedAt || value.retrievedAt), {
                message: "source must include publishedAt or retrievedAt"
              })
          )
          .min(2)
          .max(3),
        confidence: z.enum(["high"]),
        outdatednessType: OutdatednessTypeSchema
      })
      .refine((value) => value.timestampEnd > value.timestampStart, {
        message: "timestampEnd must be greater than timestampStart",
        path: ["timestampEnd"]
      })
  )
});

interface ResponsesParseClient {
  responses: {
    parse(input: unknown): Promise<{ output_parsed: unknown }>;
  };
}

export interface OpenAIEvidenceProviderOptions {
  client?: ResponsesParseClient;
  model: string;
}

function normalizeModelResult(value: unknown): unknown {
  if (typeof value !== "object" || value === null) {
    return value;
  }

  const result = value as { findings?: unknown };
  if (!Array.isArray(result.findings)) {
    return value;
  }

  return {
    ...value,
    findings: result.findings.map((finding) => {
      if (typeof finding !== "object" || finding === null) {
        return finding;
      }

      const parsedFinding = finding as { sources?: unknown };
      if (!Array.isArray(parsedFinding.sources)) {
        return finding;
      }

      return {
        ...finding,
        sources: parsedFinding.sources.map((source) => {
          if (typeof source !== "object" || source === null) {
            return source;
          }

          const normalizedSource: Record<string, unknown> = {
            ...(source as Record<string, unknown>)
          };
          if (normalizedSource.publishedAt === null) {
            delete normalizedSource.publishedAt;
          }
          if (normalizedSource.retrievedAt === null) {
            delete normalizedSource.retrievedAt;
          }

          return normalizedSource;
        })
      };
    })
  };
}

export class OpenAIEvidenceProvider implements EvidenceProvider {
  private readonly client: ResponsesParseClient;
  private readonly model: string;

  constructor(options: OpenAIEvidenceProviderOptions) {
    this.client = options.client ?? (new OpenAI() as ResponsesParseClient);
    this.model = options.model;
  }

  async analyzeChunk(request: AnalyzeChunkRequest): Promise<Finding[]> {
    const response = await this.client.responses.parse({
      model: this.model,
      tools: [{ type: "web_search" }],
      input: [
        {
          role: "system",
          content:
            "You detect claims in YouTube transcript chunks that are out of date. Return JSON only. Only include findings when newer evidence clearly supersedes the claim. Ignore opinions, jokes, vague commentary, and claims without a time-sensitive dimension. Every visible finding must have confidence high and 2 or 3 credible source links."
        },
        {
          role: "user",
          content: [
            `Video ID: ${request.videoId}`,
            `Video title: ${request.videoTitle ?? "unknown"}`,
            `Channel: ${request.channelName ?? "unknown"}`,
            `Chunk start ms: ${request.chunk.startMs}`,
            `Chunk end ms: ${request.chunk.endMs}`,
            "Transcript chunk:",
            request.chunk.text
          ].join("\n")
        }
      ],
      text: {
        format: zodTextFormat(ModelTextFormatSchema, "outdatedness_findings")
      }
    });

    return ModelResultSchema.parse(normalizeModelResult(response.output_parsed)).findings;
  }
}
