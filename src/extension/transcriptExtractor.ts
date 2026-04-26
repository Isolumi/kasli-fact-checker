import type { TranscriptSegment } from "../shared";

export interface CaptionTrack {
  baseUrl: string;
  languageCode?: string;
  name?: string;
}

export function chooseCaptionTrack(tracks: CaptionTrack[]): CaptionTrack | null {
  return (
    tracks.find((track) => track.languageCode?.toLowerCase().startsWith("en")) ??
    tracks[0] ??
    null
  );
}

export function extractCaptionTracks(playerResponse: unknown): CaptionTrack[] {
  if (!isRecord(playerResponse)) {
    return [];
  }

  const captions = playerResponse.captions;
  if (!isRecord(captions)) {
    return [];
  }

  const tracklistRenderer = captions.playerCaptionsTracklistRenderer;
  if (!isRecord(tracklistRenderer) || !Array.isArray(tracklistRenderer.captionTracks)) {
    return [];
  }

  return tracklistRenderer.captionTracks
    .map((track) => toCaptionTrack(track))
    .filter((track): track is CaptionTrack => track !== null);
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
    .flatMap((node) => {
      const startSeconds = parseRequiredFiniteSeconds(node.getAttribute("start"));
      const durationSeconds = parseRequiredFiniteSeconds(node.getAttribute("dur"));
      const text = node.textContent?.replace(/\s+/g, " ").trim() ?? "";

      if (
        startSeconds === null ||
        durationSeconds === null ||
        startSeconds < 0 ||
        durationSeconds <= 0 ||
        text.length === 0
      ) {
        return [];
      }

      const startMs = Math.round(startSeconds * 1000);
      const endMs = Math.round((startSeconds + durationSeconds) * 1000);

      if (endMs <= startMs) {
        return [];
      }

      return {
        text,
        startMs,
        endMs
      };
    });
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function toCaptionTrack(value: unknown): CaptionTrack | null {
  if (!isRecord(value)) {
    return null;
  }

  const { baseUrl, languageCode, name } = value;

  if (typeof baseUrl !== "string") {
    return null;
  }

  if (languageCode !== undefined && typeof languageCode !== "string") {
    return null;
  }

  if (name !== undefined && typeof name !== "string") {
    return null;
  }

  return {
    baseUrl,
    ...(languageCode !== undefined ? { languageCode } : {}),
    ...(name !== undefined ? { name } : {})
  };
}

function parseRequiredFiniteSeconds(value: string | null): number | null {
  if (value === null || value.trim().length === 0) {
    return null;
  }

  const seconds = Number(value);

  return Number.isFinite(seconds) ? seconds : null;
}
