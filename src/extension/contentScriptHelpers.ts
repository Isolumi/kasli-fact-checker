import { extractPlayerVideoId } from "./transcriptExtractor";

export interface ScanIdentity {
  token: number;
  videoId: string;
}

export function isPlayerResponseForVideo(playerResponse: unknown, videoId: string): boolean {
  return extractPlayerVideoId(playerResponse) === videoId;
}

export function isCurrentScan(scan: ScanIdentity, current: ScanIdentity): boolean {
  return scan.token === current.token && scan.videoId === current.videoId;
}
