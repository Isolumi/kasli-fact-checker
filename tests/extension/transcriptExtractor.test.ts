/**
 * @vitest-environment jsdom
 * @vitest-environment-options {"url":"https://www.youtube.com/"}
 */
import { describe, expect, it, vi } from "vitest";
import {
  chooseCaptionTrack,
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

  it("parses YouTube timedtext XML into transcript segments", () => {
    const xml = `<transcript><text start="0" dur="2">Hello &amp; welcome</text><text start="2" dur="3">Current docs changed.</text></transcript>`;

    expect(parseTimedTextXml(xml)).toEqual([
      { text: "Hello & welcome", startMs: 0, endMs: 2000 },
      { text: "Current docs changed.", startMs: 2000, endMs: 5000 }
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
