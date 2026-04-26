import { describe, expect, it } from "vitest";
import {
  isCurrentScan,
  isPlayerResponseForVideo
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
});
