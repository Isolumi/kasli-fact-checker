import { extractPlayerVideoId } from "./transcriptExtractor";

export interface ScanIdentity {
  token: number;
  videoId: string;
}

export interface ScanFailureRecord {
  videoId: string;
  failures: number;
}

export function isPlayerResponseForVideo(playerResponse: unknown, videoId: string): boolean {
  return extractPlayerVideoId(playerResponse) === videoId;
}

export function isCurrentScan(scan: ScanIdentity, current: ScanIdentity): boolean {
  return scan.token === current.token && scan.videoId === current.videoId;
}

export function nextScanFailureRecord(
  current: ScanFailureRecord | null,
  videoId: string
): ScanFailureRecord {
  return {
    videoId,
    failures: current?.videoId === videoId ? current.failures + 1 : 1
  };
}

export function isTranscriptChunksAckOk(response: unknown): boolean {
  return (
    typeof response === "object" &&
    response !== null &&
    "ok" in response &&
    response.ok === true
  );
}
