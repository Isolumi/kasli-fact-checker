import type { Finding, ScanStatus, TranscriptChunk } from "../shared";

export interface VideoMetadata {
  videoId: string;
  title?: string;
  channel?: string;
}

export interface PendingTranscriptBatch {
  tabId: number;
  videoId: string;
  title?: string;
  channel?: string;
  chunks: TranscriptChunk[];
}

export type ContentToWorkerMessage =
  | { type: "VIDEO_CHANGED"; payload: VideoMetadata }
  | { type: "TRANSCRIPT_CHUNKS"; payload: VideoMetadata & { chunks: TranscriptChunk[] } }
  | { type: "NO_TRANSCRIPT"; payload: { videoId: string } }
  | { type: "SCAN_UNAVAILABLE"; payload: { videoId: string } }
  | { type: "SIGN_IN" }
  | { type: "OPEN_FINDINGS_PANEL" }
  | { type: "PAUSE_VIDEO"; payload: { videoId: string } };

export type WorkerToContentMessage =
  | { type: "FINDINGS_UPDATED"; payload: { videoId: string; findings: Finding[] } }
  | { type: "SCAN_STATUS"; payload: { videoId?: string; status: ScanStatus } };

export interface ExtensionSessionState {
  status: ScanStatus;
  activeVideoId?: string;
  findings: Finding[];
  pendingTranscriptBatch?: PendingTranscriptBatch;
}
