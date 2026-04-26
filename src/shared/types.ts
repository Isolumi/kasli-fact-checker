import { z } from "zod";

const IsoDateStringPattern = /^\d{4}-\d{2}-\d{2}$/;
const IsoDateTimeStringPattern = /^\d{4}-\d{2}-\d{2}T.+$/;

function isValidIsoDate(value: string): boolean {
  if (!IsoDateStringPattern.test(value)) {
    return false;
  }

  const parts = value.split("-");
  const yearText = parts[0];
  const monthText = parts[1];
  const dayText = parts[2];
  if (!yearText || !monthText || !dayText) {
    return false;
  }

  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function isEvidenceSourceDateString(value: string): boolean {
  if (isValidIsoDate(value)) {
    return true;
  }

  if (!IsoDateTimeStringPattern.test(value)) {
    return false;
  }

  return isValidIsoDate(value.slice(0, 10)) && !Number.isNaN(Date.parse(value));
}

export const EvidenceSourceDateStringSchema = z.string().refine(isEvidenceSourceDateString, {
  message: "source date must be an ISO date or parseable ISO datetime"
});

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
    publishedAt: EvidenceSourceDateStringSchema.optional(),
    retrievedAt: EvidenceSourceDateStringSchema.optional()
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
