import { describe, expect, it } from "vitest";
import {
  isCurrentScan,
  isPlayerResponseForVideo,
  isTranscriptChunksAckOk,
  nextScanFailureRecord
} from "../../src/extension/contentScriptHelpers";

describe("contentScriptHelpers", () => {
  it("rejects stale player responses for a different video", () => {
    expect(
      isPlayerResponseForVideo({ videoDetails: { videoId: "old-video" } }, "new-video")
    ).toBe(false);
    expect(isPlayerResponseForVideo({ videoDetails: { videoId: "new-video" } }, "new-video")).toBe(
      true
    );
    expect(isPlayerResponseForVideo({}, "new-video")).toBe(false);
  });

  it("rejects stale scan tokens and video IDs", () => {
    expect(
      isCurrentScan(
        { token: 1, videoId: "abc123" },
        { token: 1, videoId: "abc123" }
      )
    ).toBe(true);
    expect(
      isCurrentScan(
        { token: 1, videoId: "abc123" },
        { token: 2, videoId: "abc123" }
      )
    ).toBe(false);
    expect(
      isCurrentScan(
        { token: 1, videoId: "abc123" },
        { token: 1, videoId: "def456" }
      )
    ).toBe(false);
  });

  it("tracks repeated scan discovery failures per video", () => {
    const first = nextScanFailureRecord(null, "abc123");
    const second = nextScanFailureRecord(first, "abc123");
    const newVideo = nextScanFailureRecord(second, "def456");

    expect(first).toEqual({ videoId: "abc123", failures: 1 });
    expect(second).toEqual({ videoId: "abc123", failures: 2 });
    expect(newVideo).toEqual({ videoId: "def456", failures: 1 });
  });

  it("accepts only successful transcript chunk acknowledgements", () => {
    expect(isTranscriptChunksAckOk({ ok: true })).toBe(true);
    expect(isTranscriptChunksAckOk({ ok: false })).toBe(false);
    expect(isTranscriptChunksAckOk(undefined)).toBe(false);
    expect(isTranscriptChunksAckOk({})).toBe(false);
  });
});
