import { describe, expect, it, vi } from "vitest";
import { createScanCoordinator } from "../../src/extension/serviceWorker";
import { createMemorySessionStore } from "../../src/extension/sessionStore";
import type { TranscriptChunk } from "../../src/shared";

const chunks: TranscriptChunk[] = [
  {
    chunkId: "0-30000",
    startMs: 0,
    endMs: 30_000,
    text: "This API only supports the old endpoint."
  }
];

describe("createScanCoordinator", () => {
  it("sets scanning state and appends findings", async () => {
    const store = createMemorySessionStore();
    const sendToTab = vi.fn();
    const analyzeChunk = vi.fn().mockResolvedValue({
      findings: [
        {
          videoId: "abc123",
          timestampStart: 0,
          timestampEnd: 30,
          originalClaim: "This API only supports the old endpoint.",
          updatedAnswer: "The current API supports the Responses endpoint.",
          supersessionExplanation: "Current docs supersede the older claim.",
          sources: [
            {
              title: "Current docs",
              url: "https://example.com/current",
              publisher: "Example",
              retrievedAt: "2026-04-25"
            },
            {
              title: "Migration docs",
              url: "https://example.com/migrate",
              publisher: "Example",
              retrievedAt: "2026-04-25"
            }
          ],
          confidence: "high",
          outdatednessType: "version_sensitive"
        }
      ]
    });

    const coordinator = createScanCoordinator({
      apiBaseUrl: "http://localhost:8787",
      getAccessToken: async () => "token",
      analyzeChunk,
      store,
      sendToTab
    });

    await coordinator.handleTranscriptChunks(7, {
      videoId: "abc123",
      title: "Demo",
      channel: "Demo channel",
      chunks
    });

    expect((await store.getState()).status).toBe("findings_available");
    expect(analyzeChunk).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({
          videoTitle: "Demo",
          channelName: "Demo channel"
        })
      })
    );
    expect(sendToTab).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ type: "FINDINGS_UPDATED" })
    );
  });

  it("sets quota status when backend returns quota_reached", async () => {
    const store = createMemorySessionStore();

    const coordinator = createScanCoordinator({
      apiBaseUrl: "http://localhost:8787",
      getAccessToken: async () => "token",
      analyzeChunk: async () => {
        throw new Error("quota_reached");
      },
      store,
      sendToTab: vi.fn()
    });

    await coordinator.handleTranscriptChunks(7, {
      videoId: "abc123",
      chunks
    });

    expect((await store.getState()).status).toBe("quota_reached");
  });

  it("runs interactive sign-in when requested from the popup", async () => {
    const store = createMemorySessionStore();
    const getAccessToken = vi.fn().mockResolvedValue("token");

    const coordinator = createScanCoordinator({
      apiBaseUrl: "http://localhost:8787",
      getAccessToken,
      analyzeChunk: async () => ({ findings: [] }),
      store,
      sendToTab: vi.fn()
    });

    await coordinator.handleSignIn();

    expect(getAccessToken).toHaveBeenCalledWith(true);
    expect((await store.getState()).status).toBe("no_findings");
  });
});
