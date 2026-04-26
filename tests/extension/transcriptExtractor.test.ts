/**
 * @vitest-environment jsdom
 * @vitest-environment-options {"url":"https://www.youtube.com/"}
 */
import { describe, expect, it, vi } from "vitest";
import {
  chooseCaptionTrack,
  extractCaptionTracks,
  extractPlayerVideoId,
  parseTimedTextXml,
  resolveVideoMetadata
} from "../../src/extension/transcriptExtractor";

describe("transcriptExtractor", () => {
  it("chooses an English caption track when available", () => {
    const track = chooseCaptionTrack([
      { baseUrl: "https://example.com/es", languageCode: "es", name: "Spanish" },
      { baseUrl: "https://example.com/en", languageCode: "en", name: "English" }
    ]);

    expect(track?.baseUrl).toBe("https://example.com/en");
  });

  it("returns no caption tracks for malformed player responses", () => {
    expect(extractCaptionTracks(null)).toEqual([]);
    expect(extractCaptionTracks({})).toEqual([]);
    expect(
      extractCaptionTracks({
        captions: {
          playerCaptionsTracklistRenderer: {
            captionTracks: "not-an-array"
          }
        }
      })
    ).toEqual([]);
  });

  it("filters invalid caption track entries", () => {
    expect(
      extractCaptionTracks({
        captions: {
          playerCaptionsTracklistRenderer: {
            captionTracks: [
              null,
              { baseUrl: 123, languageCode: "en", name: "Bad URL" },
              { baseUrl: "https://example.com/no-name", name: 42 },
              { baseUrl: "https://example.com/no-language", languageCode: 42 },
              { baseUrl: "https://example.com/en", languageCode: "en", name: "English" },
              { baseUrl: "https://example.com/es", languageCode: "es" }
            ]
          }
        }
      })
    ).toEqual([
      { baseUrl: "https://example.com/no-name" },
      { baseUrl: "https://example.com/no-language" },
      { baseUrl: "https://example.com/en", languageCode: "en", name: "English" },
      { baseUrl: "https://example.com/es", languageCode: "es" }
    ]);
  });

  it("normalizes YouTube renderer caption track names", () => {
    expect(
      extractCaptionTracks({
        captions: {
          playerCaptionsTracklistRenderer: {
            captionTracks: [
              {
                baseUrl: "https://example.com/simple",
                languageCode: "en",
                name: { simpleText: "English" }
              },
              {
                baseUrl: "https://example.com/runs",
                name: { runs: [{ text: "English" }, { text: " (United States)" }] }
              },
              {
                baseUrl: "https://example.com/unknown",
                name: { unexpected: "shape" }
              }
            ]
          }
        }
      })
    ).toEqual([
      { baseUrl: "https://example.com/simple", languageCode: "en", name: "English" },
      { baseUrl: "https://example.com/runs", name: "English (United States)" },
      { baseUrl: "https://example.com/unknown" }
    ]);
  });

  it("extracts the player response video ID from valid shapes", () => {
    expect(extractPlayerVideoId({ videoDetails: { videoId: "abc123" } })).toBe("abc123");
  });

  it("returns null for missing or invalid player response video IDs", () => {
    expect(extractPlayerVideoId(null)).toBeNull();
    expect(extractPlayerVideoId({})).toBeNull();
    expect(extractPlayerVideoId({ videoDetails: null })).toBeNull();
    expect(extractPlayerVideoId({ videoDetails: { videoId: 123 } })).toBeNull();
    expect(extractPlayerVideoId({ videoDetails: { videoId: "" } })).toBeNull();
  });

  it("parses YouTube timedtext XML into transcript segments", () => {
    const xml = `<transcript><text start="0" dur="2">Hello &amp; welcome</text><text start="2" dur="3">Current docs changed.</text></transcript>`;

    expect(parseTimedTextXml(xml)).toEqual([
      { text: "Hello & welcome", startMs: 0, endMs: 2000 },
      { text: "Current docs changed.", startMs: 2000, endMs: 5000 }
    ]);
  });

  it("filters timedtext segments with invalid timing or blank text", () => {
    const xml = `<transcript>
      <text dur="2">Missing start</text>
      <text start="-1" dur="2">Negative start</text>
      <text start="NaN" dur="2">NaN start</text>
      <text start="Infinity" dur="2">Infinite start</text>
      <text start="1">Missing duration</text>
      <text start="1" dur="-1">Negative duration</text>
      <text start="1" dur="0">Zero duration</text>
      <text start="1" dur="Infinity">Infinite duration</text>
      <text start="1" dur="2">   </text>
      <text start="3" dur="1.5">Valid segment</text>
    </transcript>`;

    expect(parseTimedTextXml(xml)).toEqual([
      { text: "Valid segment", startMs: 3000, endMs: 4500 }
    ]);
  });

  it("resolves metadata from the current YouTube document", () => {
    document.body.innerHTML = `<h1><yt-formatted-string>Demo title</yt-formatted-string></h1><ytd-channel-name><a>Demo channel</a></ytd-channel-name>`;
    window.history.pushState({}, "", "https://www.youtube.com/watch?v=abc123");

    expect(resolveVideoMetadata(document, window.location.href)).toEqual({
      videoId: "abc123",
      videoTitle: "Demo title",
      channelName: "Demo channel"
    });
  });
});
