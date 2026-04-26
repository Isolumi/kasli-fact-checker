import type { TranscriptSegment } from "../shared";

export interface CaptionTrack {
  baseUrl: string;
  languageCode?: string;
  name?: string;
}

interface PlayerResponseLike {
  captions?: {
    playerCaptionsTracklistRenderer?: {
      captionTracks?: CaptionTrack[];
    };
  };
}

export function chooseCaptionTrack(tracks: CaptionTrack[]): CaptionTrack | null {
  return (
    tracks.find((track) => track.languageCode?.toLowerCase().startsWith("en")) ??
    tracks[0] ??
    null
  );
}

export function extractCaptionTracks(playerResponse: unknown): CaptionTrack[] {
  const typed = playerResponse as PlayerResponseLike | null;
  return typed?.captions?.playerCaptionsTracklistRenderer?.captionTracks ?? [];
}

export async function fetchTranscriptSegments(
  track: CaptionTrack,
  fetchImpl: typeof fetch = fetch
): Promise<TranscriptSegment[]> {
  const response = await fetchImpl(track.baseUrl);

  if (!response.ok) {
    throw new Error(`caption_fetch_failed_${response.status}`);
  }

  return parseTimedTextXml(await response.text());
}

export function parseTimedTextXml(xml: string): TranscriptSegment[] {
  const document = new DOMParser().parseFromString(xml, "text/xml");

  return Array.from(document.querySelectorAll("text"))
    .map((node) => {
      const startSeconds = Number(node.getAttribute("start") ?? 0);
      const durationSeconds = Number(node.getAttribute("dur") ?? 0);
      const text = node.textContent?.replace(/\s+/g, " ").trim() ?? "";

      return {
        text,
        startMs: Math.round(startSeconds * 1000),
        endMs: Math.round((startSeconds + durationSeconds) * 1000)
      };
    })
    .filter((segment) => segment.text.length > 0 && segment.endMs > segment.startMs);
}

export function resolveVideoMetadata(doc: Document, href: string) {
  const url = new URL(href);
  const videoId = url.searchParams.get("v") ?? "";
  const title =
    doc.querySelector("h1 yt-formatted-string")?.textContent?.trim() ??
    doc.title.replace(" - YouTube", "").trim();
  const channelName =
    doc.querySelector("ytd-channel-name a")?.textContent?.trim() ??
    doc.querySelector("#owner #channel-name a")?.textContent?.trim();

  return {
    videoId,
    ...(title ? { videoTitle: title } : {}),
    ...(channelName ? { channelName } : {})
  };
}
