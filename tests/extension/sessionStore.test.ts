import { describe, expect, it } from "vitest";
import { createMemorySessionStore } from "../../src/extension/sessionStore";
import type { ExtensionSessionState } from "../../src/extension/messages";
import type { Finding, TranscriptChunk } from "../../src/shared";

const finding: Finding = {
  videoId: "abc123",
  timestampStart: 0,
  timestampEnd: 30,
  originalClaim: "Original claim",
  updatedAnswer: "Updated answer",
  supersessionExplanation: "The original claim is outdated.",
  sources: [
    {
      title: "Source one",
      url: "https://example.com/source-one",
      publisher: "Example",
      publishedAt: "2025-01-01"
    },
    {
      title: "Source two",
      url: "https://example.com/source-two",
      publisher: "Example",
      publishedAt: "2025-01-02"
    }
  ],
  confidence: "high",
  outdatednessType: "event_status"
};

const pendingChunk: TranscriptChunk = {
  chunkId: "0-30000",
  startMs: 0,
  endMs: 30_000,
  text: "Pending claim"
};

describe("memory session store", () => {
  it("stores and clears current video findings", async () => {
    const store = createMemorySessionStore();

    await store.setState({
      status: "findings_available",
      activeVideoId: "abc123",
      findings: []
    });

    expect(await store.getState()).toEqual({
      status: "findings_available",
      activeVideoId: "abc123",
      findings: []
    });

    await store.clearVideo("abc123");

    expect(await store.getState()).toEqual({
      status: "no_findings",
      findings: []
    });
  });

  it("returns cloned state so callers cannot mutate stored state", async () => {
    const store = createMemorySessionStore();

    await store.setState({
      status: "findings_available",
      activeVideoId: "abc123",
      findings: []
    });

    const returnedState = await store.getState();
    returnedState.status = "no_findings";
    returnedState.activeVideoId = "mutated";
    returnedState.findings.push(finding);

    expect(await store.getState()).toEqual({
      status: "findings_available",
      activeVideoId: "abc123",
      findings: []
    });
  });

  it("clones state passed to setState", async () => {
    const store = createMemorySessionStore();
    const nextState: ExtensionSessionState = {
      status: "findings_available",
      activeVideoId: "abc123",
      findings: []
    };

    await store.setState(nextState);

    nextState.status = "no_findings";
    nextState.activeVideoId = "mutated";
    nextState.findings.push(finding);

    expect(await store.getState()).toEqual({
      status: "findings_available",
      activeVideoId: "abc123",
      findings: []
    });
  });

  it("deep clones pending transcript batches", async () => {
    const store = createMemorySessionStore();
    const nextState: ExtensionSessionState = {
      status: "signed_out",
      activeVideoId: "abc123",
      findings: [],
      pendingTranscriptBatch: {
        tabId: 7,
        videoId: "abc123",
        title: "Demo",
        channel: "Demo channel",
        chunks: [pendingChunk]
      }
    };

    await store.setState(nextState);

    nextState.pendingTranscriptBatch?.chunks.push({
      chunkId: "30000-60000",
      startMs: 30_000,
      endMs: 60_000,
      text: "Mutated pending claim"
    });

    const returnedState = await store.getState();
    returnedState.pendingTranscriptBatch?.chunks.push({
      chunkId: "60000-90000",
      startMs: 60_000,
      endMs: 90_000,
      text: "Another mutation"
    });

    expect(await store.getState()).toEqual({
      status: "signed_out",
      activeVideoId: "abc123",
      findings: [],
      pendingTranscriptBatch: {
        tabId: 7,
        videoId: "abc123",
        title: "Demo",
        channel: "Demo channel",
        chunks: [pendingChunk]
      }
    });
  });

  it("does not share initial state references between memory stores", async () => {
    const firstStore = createMemorySessionStore();
    const secondStore = createMemorySessionStore();

    const firstInitialState = await firstStore.getState();
    firstInitialState.status = "findings_available";
    firstInitialState.findings.push(finding);

    expect(await firstStore.getState()).toEqual({
      status: "no_findings",
      findings: []
    });
    expect(await secondStore.getState()).toEqual({
      status: "no_findings",
      findings: []
    });
  });
});
