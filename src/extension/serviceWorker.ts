import { analyzeChunk as defaultAnalyzeChunk } from "./apiClient";
import { getGoogleAccessToken } from "./auth";
import { API_BASE_URL } from "./config";
import type {
  ContentToWorkerMessage,
  ExtensionSessionState,
  WorkerToContentMessage
} from "./messages";
import { createChromeSessionStore, type SessionStore } from "./sessionStore";
import type { AnalyzeChunkRequest, AnalyzeChunkResponse, Finding, TranscriptChunk } from "../shared";

interface TranscriptPayload {
  videoId: string;
  title?: string;
  channel?: string;
  chunks: TranscriptChunk[];
}

interface ScanCoordinatorOptions {
  apiBaseUrl: string;
  getAccessToken: (interactive: boolean) => Promise<string | null>;
  analyzeChunk: (options: {
    apiBaseUrl: string;
    accessToken: string;
    request: AnalyzeChunkRequest;
  }) => Promise<AnalyzeChunkResponse>;
  store: SessionStore;
  sendToTab: (tabId: number, message: WorkerToContentMessage) => void;
}

interface PendingTranscriptBatch {
  tabId: number;
  payload: TranscriptPayload;
}

export function createScanCoordinator(options: ScanCoordinatorOptions) {
  let scanQueue: Promise<void> = Promise.resolve();
  let pendingBatch: PendingTranscriptBatch | null = null;
  const processedChunkIdsByVideo = new Map<string, Set<string>>();

  async function setState(state: ExtensionSessionState) {
    await options.store.setState(state);
  }

  function enqueueScan(work: () => Promise<void>) {
    const run = scanQueue.catch(() => undefined).then(work);
    scanQueue = run.catch(() => undefined);
    return run;
  }

  async function getAccessToken(interactive: boolean) {
    try {
      return await options.getAccessToken(interactive);
    } catch {
      return null;
    }
  }

  async function getCurrentStateForVideo(videoId: string) {
    const current = await options.store.getState();

    if (current.activeVideoId !== undefined && current.activeVideoId !== videoId) {
      return null;
    }

    return current;
  }

  function getProcessedChunkIds(videoId: string) {
    let processedChunkIds = processedChunkIdsByVideo.get(videoId);

    if (!processedChunkIds) {
      processedChunkIds = new Set();
      processedChunkIdsByVideo.set(videoId, processedChunkIds);
    }

    return processedChunkIds;
  }

  async function setSignedOutWithPendingChunks(tabId: number, payload: TranscriptPayload) {
    const current = await getCurrentStateForVideo(payload.videoId);

    if (!current) {
      return;
    }

    pendingBatch =
      pendingBatch?.payload.videoId === payload.videoId
        ? {
            tabId,
            payload: mergeTranscriptPayload(pendingBatch.payload, payload)
          }
        : { tabId, payload };

    await setState({
      status: "signed_out",
      activeVideoId: payload.videoId,
      findings: current.activeVideoId === payload.videoId ? current.findings : []
    });
  }

  async function setNoFindingsAfterSignIn() {
    const current = await options.store.getState();
    await setState({
      status: "no_findings",
      ...(current.activeVideoId ? { activeVideoId: current.activeVideoId } : {}),
      findings: []
    });
  }

  async function commitAnalysisError(videoId: string, status: ExtensionSessionState["status"], findings: Finding[]) {
    const current = await getCurrentStateForVideo(videoId);

    if (!current) {
      return;
    }

    const currentFindings = current.activeVideoId === videoId ? current.findings : [];
    const merged = mergeFindings(currentFindings, findings);

    await setState({
      status,
      activeVideoId: videoId,
      findings: merged.findings
    });
  }

  async function processTranscriptChunks(
    tabId: number,
    payload: TranscriptPayload,
    accessToken: string | null
  ) {
    const currentBeforeToken = await getCurrentStateForVideo(payload.videoId);

    if (!currentBeforeToken) {
      return;
    }

    const processedChunkIds = getProcessedChunkIds(payload.videoId);
    const chunksToAnalyze = payload.chunks.filter((chunk) => !processedChunkIds.has(chunk.chunkId));

    if (chunksToAnalyze.length === 0) {
      return;
    }

    const token = accessToken ?? (await getAccessToken(false));

    if (!token) {
      await setSignedOutWithPendingChunks(tabId, {
        ...payload,
        chunks: chunksToAnalyze
      });
      return;
    }

    const currentBeforeScan = await getCurrentStateForVideo(payload.videoId);

    if (!currentBeforeScan) {
      return;
    }

    await setState({
      status: "scanning",
      activeVideoId: payload.videoId,
      findings: currentBeforeScan.activeVideoId === payload.videoId ? currentBeforeScan.findings : []
    });

    const newFindings: Finding[] = [];

    for (const chunk of chunksToAnalyze) {
      const currentBeforeChunk = await getCurrentStateForVideo(payload.videoId);

      if (!currentBeforeChunk) {
        return;
      }

      const request: AnalyzeChunkRequest = {
        videoId: payload.videoId,
        chunk,
        ...(payload.title ? { videoTitle: payload.title } : {}),
        ...(payload.channel ? { channelName: payload.channel } : {})
      };

      try {
        const result = await options.analyzeChunk({
          apiBaseUrl: options.apiBaseUrl,
          accessToken: token,
          request
        });

        const currentAfterChunk = await getCurrentStateForVideo(payload.videoId);

        if (!currentAfterChunk) {
          return;
        }

        processedChunkIds.add(chunk.chunkId);
        newFindings.push(...result.findings);
      } catch (error) {
        const message = error instanceof Error ? error.message : "analysis_failed";
        await commitAnalysisError(
          payload.videoId,
          message === "quota_reached" ? "quota_reached" : "scan_unavailable",
          newFindings
        );
        return;
      }
    }

    const currentBeforeCommit = await getCurrentStateForVideo(payload.videoId);

    if (!currentBeforeCommit) {
      return;
    }

    const currentFindings =
      currentBeforeCommit.activeVideoId === payload.videoId ? currentBeforeCommit.findings : [];
    const merged = mergeFindings(currentFindings, newFindings);

    await setState({
      status: merged.findings.length > 0 ? "findings_available" : "no_findings",
      activeVideoId: payload.videoId,
      findings: merged.findings
    });

    if (merged.added.length > 0) {
      options.sendToTab(tabId, {
        type: "FINDINGS_UPDATED",
        payload: { videoId: payload.videoId, findings: merged.added }
      });
    }
  }

  return {
    async handleVideoChanged(payload: { videoId: string }) {
      if (pendingBatch?.payload.videoId !== payload.videoId) {
        pendingBatch = null;
      }
      processedChunkIdsByVideo.clear();

      await setState({
        status: "scanning",
        activeVideoId: payload.videoId,
        findings: []
      });
    },

    async handleNoTranscript(payload: { videoId: string }) {
      await setState({
        status: "no_transcript",
        activeVideoId: payload.videoId,
        findings: []
      });
    },

    async handleSignIn() {
      return enqueueScan(async () => {
        const token = await getAccessToken(true);

        if (!token) {
          const current = await options.store.getState();
          await setState({
            status: "signed_out",
            ...(current.activeVideoId ? { activeVideoId: current.activeVideoId } : {}),
            findings: current.findings
          });
          return;
        }

        const pending = pendingBatch;

        if (!pending) {
          await setNoFindingsAfterSignIn();
          return;
        }

        pendingBatch = null;

        if (!(await getCurrentStateForVideo(pending.payload.videoId))) {
          await setNoFindingsAfterSignIn();
          return;
        }

        await processTranscriptChunks(pending.tabId, pending.payload, token);
      });
    },

    async handleTranscriptChunks(tabId: number, payload: TranscriptPayload) {
      return enqueueScan(() => processTranscriptChunks(tabId, payload, null));
    },

    async pauseVideo(videoId: string) {
      const current = await options.store.getState();
      await setState({
        ...current,
        activeVideoId: videoId,
        status: "paused"
      });
    }
  };
}

export function registerServiceWorker() {
  const coordinator = createScanCoordinator({
    apiBaseUrl: API_BASE_URL,
    getAccessToken: getGoogleAccessToken,
    analyzeChunk: defaultAnalyzeChunk,
    store: createChromeSessionStore(),
    sendToTab(tabId, message) {
      chrome.tabs.sendMessage(tabId, message);
    }
  });

  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);

  chrome.runtime.onMessage.addListener((message: ContentToWorkerMessage, sender) => {
    const tabId = sender.tab?.id;

    if (message.type === "VIDEO_CHANGED") {
      void coordinator.handleVideoChanged(message.payload);
      return;
    }

    if (message.type === "TRANSCRIPT_CHUNKS" && typeof tabId === "number") {
      void coordinator.handleTranscriptChunks(tabId, message.payload);
      return;
    }

    if (message.type === "NO_TRANSCRIPT") {
      void coordinator.handleNoTranscript(message.payload);
      return;
    }

    if (message.type === "SIGN_IN") {
      void coordinator.handleSignIn();
      return;
    }

    if (message.type === "PAUSE_VIDEO") {
      void coordinator.pauseVideo(message.payload.videoId);
      return;
    }

    if (message.type === "OPEN_FINDINGS_PANEL" && typeof tabId === "number") {
      void chrome.sidePanel.open({ tabId }).catch(console.error);
    }
  });
}

if (typeof chrome !== "undefined" && chrome.runtime?.onMessage) {
  registerServiceWorker();
}

function mergeTranscriptPayload(
  current: TranscriptPayload,
  next: TranscriptPayload
): TranscriptPayload {
  const chunks = [...current.chunks];
  const chunkIds = new Set(chunks.map((chunk) => chunk.chunkId));

  for (const chunk of next.chunks) {
    if (!chunkIds.has(chunk.chunkId)) {
      chunkIds.add(chunk.chunkId);
      chunks.push(chunk);
    }
  }

  const title = next.title ?? current.title;
  const channel = next.channel ?? current.channel;

  return {
    videoId: next.videoId,
    ...(title ? { title } : {}),
    ...(channel ? { channel } : {}),
    chunks
  };
}

function mergeFindings(existing: Finding[], incoming: Finding[]) {
  const findings = [...existing];
  const seen = new Set(findings.map((finding) => findingKey(finding)));
  const added: Finding[] = [];

  for (const finding of incoming) {
    const key = findingKey(finding);

    if (!seen.has(key)) {
      seen.add(key);
      findings.push(finding);
      added.push(finding);
    }
  }

  return { findings, added };
}

function findingKey(finding: Finding) {
  return JSON.stringify([
    finding.videoId,
    finding.timestampStart,
    finding.timestampEnd,
    finding.originalClaim,
    finding.updatedAnswer,
    finding.supersessionExplanation,
    finding.confidence,
    finding.outdatednessType
  ]);
}
