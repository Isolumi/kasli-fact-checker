import { describe, expect, it, vi } from "vitest";
import { createScanCoordinator } from "../../src/extension/serviceWorker";
import { createMemorySessionStore } from "../../src/extension/sessionStore";
import type { Finding, TranscriptChunk } from "../../src/shared";

const chunks: TranscriptChunk[] = [
  {
    chunkId: "0-30000",
    startMs: 0,
    endMs: 30_000,
    text: "This API only supports the old endpoint."
  }
];

function createChunk(chunkId: string, startMs: number, text: string): TranscriptChunk {
  return {
    chunkId,
    startMs,
    endMs: startMs + 30_000,
    text
  };
}

function createFinding(videoId: string, timestampStart: number, originalClaim: string): Finding {
  return {
    videoId,
    timestampStart,
    timestampEnd: timestampStart + 30,
    originalClaim,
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
  };
}

describe("createScanCoordinator", () => {
  it("sets scanning state and appends findings", async () => {
    const store = createMemorySessionStore();
    const sendToTab = vi.fn();
    const finding = createFinding("abc123", 0, "This API only supports the old endpoint.");
    const analyzeChunk = vi.fn().mockResolvedValue({
      findings: [finding]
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
    expect((await store.getState()).findings).toEqual([finding]);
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
      {
        type: "FINDINGS_UPDATED",
        payload: { videoId: "abc123", findings: [finding] }
      }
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

  it("does not let stale video completion overwrite a newer active video", async () => {
    const store = createMemorySessionStore();
    const sendToTab = vi.fn();
    const finding = createFinding("video-a", 0, "Old video claim.");
    let resolveAnalysis: (value: { findings: Finding[] }) => void = () => undefined;
    const analyzeChunk = vi.fn(
      () =>
        new Promise<{ findings: Finding[] }>((resolve) => {
          resolveAnalysis = resolve;
        })
    );

    const coordinator = createScanCoordinator({
      apiBaseUrl: "http://localhost:8787",
      getAccessToken: async () => "token",
      analyzeChunk,
      store,
      sendToTab
    });

    await coordinator.handleVideoChanged({ videoId: "video-a" });
    const scan = coordinator.handleTranscriptChunks(7, {
      videoId: "video-a",
      chunks: [createChunk("0-30000", 0, "Old video claim.")]
    });

    await vi.waitFor(() => expect(analyzeChunk).toHaveBeenCalledTimes(1));
    await coordinator.handleVideoChanged({ videoId: "video-b" });

    resolveAnalysis({ findings: [finding] });
    await scan;

    expect(await store.getState()).toEqual({
      status: "scanning",
      activeVideoId: "video-b",
      findings: []
    });
    expect(sendToTab).not.toHaveBeenCalled();
  });

  it("preserves findings from concurrent same-video batches", async () => {
    const store = createMemorySessionStore();
    const sendToTab = vi.fn();
    const firstChunk = createChunk("0-30000", 0, "First claim.");
    const secondChunk = createChunk("30000-60000", 30_000, "Second claim.");
    const firstFinding = createFinding("abc123", 0, "First claim.");
    const secondFinding = createFinding("abc123", 30, "Second claim.");
    const analyzeChunk = vi.fn(async ({ request }) => ({
      findings: [request.chunk.chunkId === firstChunk.chunkId ? firstFinding : secondFinding]
    }));

    const coordinator = createScanCoordinator({
      apiBaseUrl: "http://localhost:8787",
      getAccessToken: async () => "token",
      analyzeChunk,
      store,
      sendToTab
    });

    await Promise.all([
      coordinator.handleTranscriptChunks(7, { videoId: "abc123", chunks: [firstChunk] }),
      coordinator.handleTranscriptChunks(7, { videoId: "abc123", chunks: [secondChunk] })
    ]);

    expect((await store.getState()).findings).toEqual([firstFinding, secondFinding]);
    expect(sendToTab).toHaveBeenNthCalledWith(1, 7, {
      type: "FINDINGS_UPDATED",
      payload: { videoId: "abc123", findings: [firstFinding] }
    });
    expect(sendToTab).toHaveBeenNthCalledWith(2, 7, {
      type: "FINDINGS_UPDATED",
      payload: { videoId: "abc123", findings: [secondFinding] }
    });
  });

  it.each([
    ["returns null", async () => null],
    [
      "rejects",
      async () => {
        throw new Error("identity unavailable");
      }
    ]
  ])("sets signed_out and does not throw when noninteractive token acquisition %s", async (_, getToken) => {
    const store = createMemorySessionStore();
    const analyzeChunk = vi.fn();

    const coordinator = createScanCoordinator({
      apiBaseUrl: "http://localhost:8787",
      getAccessToken: getToken,
      analyzeChunk,
      store,
      sendToTab: vi.fn()
    });

    await expect(
      coordinator.handleTranscriptChunks(7, {
        videoId: "abc123",
        chunks
      })
    ).resolves.toBeUndefined();

    expect((await store.getState()).status).toBe("signed_out");
    expect(analyzeChunk).not.toHaveBeenCalled();
  });

  it("processes pending signed-out chunks after interactive sign-in when the video is still active", async () => {
    const store = createMemorySessionStore();
    const sendToTab = vi.fn();
    const finding = createFinding("abc123", 0, "This API only supports the old endpoint.");
    const getAccessToken = vi.fn(async (interactive: boolean) => (interactive ? "token" : null));
    const analyzeChunk = vi.fn().mockResolvedValue({ findings: [finding] });

    const coordinator = createScanCoordinator({
      apiBaseUrl: "http://localhost:8787",
      getAccessToken,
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
    expect((await store.getState()).status).toBe("signed_out");
    expect(analyzeChunk).not.toHaveBeenCalled();

    await coordinator.handleSignIn();

    expect(getAccessToken).toHaveBeenCalledWith(false);
    expect(getAccessToken).toHaveBeenCalledWith(true);
    expect(analyzeChunk).toHaveBeenCalledWith(
      expect.objectContaining({
        accessToken: "token",
        request: expect.objectContaining({
          videoTitle: "Demo",
          channelName: "Demo channel"
        })
      })
    );
    expect((await store.getState()).status).toBe("findings_available");
    expect((await store.getState()).findings).toEqual([finding]);
    expect(sendToTab).toHaveBeenCalledWith(7, {
      type: "FINDINGS_UPDATED",
      payload: { videoId: "abc123", findings: [finding] }
    });
  });

  it("does not process pending signed-out chunks after the active video changes", async () => {
    const store = createMemorySessionStore();
    const sendToTab = vi.fn();
    const getAccessToken = vi.fn(async (interactive: boolean) => (interactive ? "token" : null));
    const analyzeChunk = vi.fn().mockResolvedValue({
      findings: [createFinding("video-a", 0, "Old video claim.")]
    });

    const coordinator = createScanCoordinator({
      apiBaseUrl: "http://localhost:8787",
      getAccessToken,
      analyzeChunk,
      store,
      sendToTab
    });

    await coordinator.handleTranscriptChunks(7, {
      videoId: "video-a",
      chunks: [createChunk("0-30000", 0, "Old video claim.")]
    });
    await coordinator.handleVideoChanged({ videoId: "video-b" });
    await coordinator.handleSignIn();

    expect(analyzeChunk).not.toHaveBeenCalled();
    expect(await store.getState()).toEqual({
      status: "no_findings",
      activeVideoId: "video-b",
      findings: []
    });
    expect(sendToTab).not.toHaveBeenCalled();
  });

  it("dedupes duplicate findings and does not resend stored findings", async () => {
    const store = createMemorySessionStore();
    const sendToTab = vi.fn();
    const firstChunk = createChunk("0-30000", 0, "Repeated claim.");
    const secondChunk = createChunk("30000-60000", 30_000, "Repeated claim with context.");
    const duplicateFinding = createFinding("abc123", 0, "Repeated claim.");
    const analyzeChunk = vi.fn().mockResolvedValue({ findings: [duplicateFinding] });

    const coordinator = createScanCoordinator({
      apiBaseUrl: "http://localhost:8787",
      getAccessToken: async () => "token",
      analyzeChunk,
      store,
      sendToTab
    });

    await coordinator.handleTranscriptChunks(7, { videoId: "abc123", chunks: [firstChunk] });
    await coordinator.handleTranscriptChunks(7, { videoId: "abc123", chunks: [secondChunk] });
    await coordinator.handleTranscriptChunks(7, { videoId: "abc123", chunks: [firstChunk] });

    expect(analyzeChunk).toHaveBeenCalledTimes(2);
    expect((await store.getState()).findings).toEqual([duplicateFinding]);
    expect(sendToTab).toHaveBeenCalledTimes(1);
    expect(sendToTab).toHaveBeenCalledWith(7, {
      type: "FINDINGS_UPDATED",
      payload: { videoId: "abc123", findings: [duplicateFinding] }
    });
  });
});
