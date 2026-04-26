import { z } from "zod";

export const TranscriptSegmentSchema = z
  .object({
    text: z.string().min(1),
    startMs: z.number().int().nonnegative(),
    endMs: z.number().int().positive()
  })
  .refine((value) => value.endMs > value.startMs, {
    message: "endMs must be greater than startMs",
    path: ["endMs"]
  });

export type TranscriptSegment = z.infer<typeof TranscriptSegmentSchema>;

export const TranscriptChunkSchema = z
  .object({
    chunkId: z.string().min(1),
    text: z.string().min(1).max(6000),
    startMs: z.number().int().nonnegative(),
    endMs: z.number().int().positive()
  })
  .refine((value) => value.endMs > value.startMs, {
    message: "endMs must be greater than startMs",
    path: ["endMs"]
  });

export type TranscriptChunk = z.infer<typeof TranscriptChunkSchema>;

export const EvidenceSourceSchema = z
  .object({
    title: z.string().min(1),
    url: z.string().url(),
    publisher: z.string().min(1),
    publishedAt: z.string().optional(),
    retrievedAt: z.string().optional()
  })
  .refine((value) => Boolean(value.publishedAt || value.retrievedAt), {
    message: "source must include publishedAt or retrievedAt"
  });

export type EvidenceSource = z.infer<typeof EvidenceSourceSchema>;

export const OutdatednessTypeSchema = z.enum([
  "event_status",
  "research_data",
  "version_sensitive"
]);

export type OutdatednessType = z.infer<typeof OutdatednessTypeSchema>;

export const FindingSchema = z
  .object({
    videoId: z.string().min(1),
    timestampStart: z.number().nonnegative(),
    timestampEnd: z.number().positive(),
    originalClaim: z.string().min(1),
    updatedAnswer: z.string().min(1),
    supersessionExplanation: z.string().min(1),
    sources: z.array(EvidenceSourceSchema).min(2).max(3),
    confidence: z.enum(["high"]),
    outdatednessType: OutdatednessTypeSchema
  })
  .refine((value) => value.timestampEnd > value.timestampStart, {
    message: "timestampEnd must be greater than timestampStart",
    path: ["timestampEnd"]
  });

export type Finding = z.infer<typeof FindingSchema>;

export const AnalyzeChunkRequestSchema = z.object({
  videoId: z.string().min(1),
  videoTitle: z.string().min(1).optional(),
  channelName: z.string().min(1).optional(),
  chunk: TranscriptChunkSchema
});

export type AnalyzeChunkRequest = z.infer<typeof AnalyzeChunkRequestSchema>;

export const AnalyzeChunkResponseSchema = z.object({
  findings: z.array(FindingSchema)
});

export type AnalyzeChunkResponse = z.infer<typeof AnalyzeChunkResponseSchema>;

export type ScanStatus =
  | "signed_out"
  | "scanning"
  | "no_findings"
  | "findings_available"
  | "paused"
  | "scan_unavailable"
  | "quota_reached"
  | "no_transcript";
