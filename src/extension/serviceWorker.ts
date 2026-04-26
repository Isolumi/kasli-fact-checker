import { analyzeChunk as defaultAnalyzeChunk } from "./apiClient";
import { getGoogleAccessToken } from "./auth";
import { API_BASE_URL } from "./config";
import type {
  ContentToWorkerMessage,
  ExtensionSessionState,
  PendingTranscriptBatch,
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

interface ScanToken {
  videoId: string;
  generation: number;
}

interface OpenFindingsPanelOptions {
  queryTabs: (queryInfo: chrome.tabs.QueryInfo) => Promise<chrome.tabs.Tab[]>;
  openSidePanel: (options: chrome.sidePanel.OpenOptions) => Promise<void>;
}

export async function openFindingsPanelForSender(
  sender: chrome.runtime.MessageSender,
  options: OpenFindingsPanelOptions = {
    queryTabs: (queryInfo) => chrome.tabs.query(queryInfo),
    openSidePanel: (openOptions) => chrome.sidePanel.open(openOptions)
  }
): Promise<void> {
  try {
    const tabId = sender.tab?.id ?? (await getActiveTabId(options.queryTabs));

    if (typeof tabId !== "number") {
      return;
    }

    await options.openSidePanel({ tabId });
  } catch (error) {
    console.error(error);
  }
}

async function getActiveTabId(
  queryTabs: OpenFindingsPanelOptions["queryTabs"]
): Promise<number | undefined> {
  const tabs = await queryTabs({ active: true, currentWindow: true });
  return tabs[0]?.id;
}

export function createScanCoordinator(options: ScanCoordinatorOptions) {
  let scanQueue: Promise<void> = Promise.resolve();
  let writeQueue: Promise<void> = Promise.resolve();
  let activeGeneration = 0;
  let activeVideoId: string | undefined;
  const processedChunkIdsByVideo = new Map<string, Set<string>>();

  async function setState(state: ExtensionSessionState) {
    const run = writeQueue.catch(() => undefined).then(() => options.store.setState(state));
    writeQueue = run.catch(() => undefined);
    await run;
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

  function createScanToken(videoId: string): ScanToken | null {
    if (activeVideoId !== undefined && activeVideoId !== videoId) {
      return null;
    }

    return {
      videoId,
      generation: activeGeneration
    };
  }

  function isScanTokenCurrent(token: ScanToken) {
    return (
      token.generation === activeGeneration &&
      (activeVideoId === undefined || activeVideoId === token.videoId)
    );
  }

  function invalidateActiveVideo(videoId: string) {
    activeGeneration += 1;
    activeVideoId = videoId;
  }

  async function getCurrentStateForVideo(videoId: string, token?: ScanToken) {
    if (token && !isScanTokenCurrent(token)) {
      return null;
    }

    const current = await options.store.getState();

    if (token && !isScanTokenCurrent(token)) {
      return null;
    }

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

  async function setStateIfScanCurrent(token: ScanToken, state: ExtensionSessionState) {
    if (!isScanTokenCurrent(token)) {
      return false;
    }

    await setState(state);

    if (!isScanTokenCurrent(token)) {
      await repairStaleWrite(token);
      return false;
    }

    return true;
  }

  async function repairStaleWrite(token: ScanToken) {
    await writeQueue.catch(() => undefined);

    const current = await options.store.getState();

    if (current.activeVideoId === token.videoId && activeVideoId && activeVideoId !== token.videoId) {
      await setState({
        status: "scanning",
        activeVideoId,
        findings: []
      });
    }
  }

  async function setSignedOutWithPendingChunks(
    tabId: number,
    payload: TranscriptPayload,
    token: ScanToken
  ) {
    const current = await getCurrentStateForVideo(payload.videoId, token);

    if (!current) {
      return;
    }

    const pendingTranscriptBatch =
      current.pendingTranscriptBatch?.videoId === payload.videoId
        ? mergePendingTranscriptBatch(current.pendingTranscriptBatch, tabId, payload)
        : toPendingTranscriptBatch(tabId, payload);

    await setStateIfScanCurrent(token, {
      status: "signed_out",
      activeVideoId: payload.videoId,
      findings: current.activeVideoId === payload.videoId ? current.findings : [],
      pendingTranscriptBatch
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

  async function commitAnalysisError(
    videoId: string,
    status: ExtensionSessionState["status"],
    findings: Finding[],
    token: ScanToken
  ) {
    const current = await getCurrentStateForVideo(videoId, token);

    if (!current) {
      return;
    }

    const currentFindings = current.activeVideoId === videoId ? current.findings : [];
    const merged = mergeFindings(currentFindings, findings);

    await setStateIfScanCurrent(token, {
      status,
      activeVideoId: videoId,
      findings: merged.findings
    });
  }

  async function processTranscriptChunks(
    tabId: number,
    payload: TranscriptPayload,
    accessToken: string | null,
    token: ScanToken
  ) {
    const currentBeforeToken = await getCurrentStateForVideo(payload.videoId, token);

    if (!currentBeforeToken) {
      return;
    }

    const processedChunkIds = getProcessedChunkIds(payload.videoId);
    const chunksToAnalyze = payload.chunks.filter((chunk) => !processedChunkIds.has(chunk.chunkId));

    if (chunksToAnalyze.length === 0) {
      return;
    }

    const accessTokenValue = accessToken ?? (await getAccessToken(false));

    if (!isScanTokenCurrent(token)) {
      return;
    }

    if (!accessTokenValue) {
      await setSignedOutWithPendingChunks(tabId, {
        ...payload,
        chunks: chunksToAnalyze
      }, token);
      return;
    }

    const currentBeforeScan = await getCurrentStateForVideo(payload.videoId, token);

    if (!currentBeforeScan) {
      return;
    }

    if (
      !(await setStateIfScanCurrent(token, {
        status: "scanning",
        activeVideoId: payload.videoId,
        findings: currentBeforeScan.activeVideoId === payload.videoId ? currentBeforeScan.findings : [],
        ...(currentBeforeScan.pendingTranscriptBatch
          ? { pendingTranscriptBatch: currentBeforeScan.pendingTranscriptBatch }
          : {})
      }))
    ) {
      return;
    }

    const newFindings: Finding[] = [];

    for (const chunk of chunksToAnalyze) {
      const currentBeforeChunk = await getCurrentStateForVideo(payload.videoId, token);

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
          accessToken: accessTokenValue,
          request
        });

        const currentAfterChunk = await getCurrentStateForVideo(payload.videoId, token);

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
          newFindings,
          token
        );
        return;
      }
    }

    const currentBeforeCommit = await getCurrentStateForVideo(payload.videoId, token);

    if (!currentBeforeCommit) {
      return;
    }

    const currentFindings =
      currentBeforeCommit.activeVideoId === payload.videoId ? currentBeforeCommit.findings : [];
    const merged = mergeFindings(currentFindings, newFindings);

    if (
      !(await setStateIfScanCurrent(token, {
        status: merged.findings.length > 0 ? "findings_available" : "no_findings",
        activeVideoId: payload.videoId,
        findings: merged.findings
      }))
    ) {
      return;
    }

    if (!isScanTokenCurrent(token)) {
      return;
    }

    if (merged.added.length > 0) {
      options.sendToTab(tabId, {
        type: "FINDINGS_UPDATED",
        payload: { videoId: payload.videoId, findings: merged.added }
      });
    }
  }

  return {
    async handleVideoChanged(payload: { videoId: string }) {
      invalidateActiveVideo(payload.videoId);
      processedChunkIdsByVideo.clear();

      await setState({
        status: "scanning",
        activeVideoId: payload.videoId,
        findings: []
      });
    },

    async handleNoTranscript(payload: { videoId: string }) {
      const token = createScanToken(payload.videoId);

      if (!token || !(await getCurrentStateForVideo(payload.videoId, token))) {
        return;
      }

      await setStateIfScanCurrent(token, {
        status: "no_transcript",
        activeVideoId: payload.videoId,
        findings: []
      });
    },

    async handleScanUnavailable(payload: { videoId: string }) {
      const token = createScanToken(payload.videoId);
      const current = token ? await getCurrentStateForVideo(payload.videoId, token) : null;

      if (!token || !current) {
        return;
      }

      await setStateIfScanCurrent(token, {
        status: "scan_unavailable",
        activeVideoId: payload.videoId,
        findings: current.activeVideoId === payload.videoId ? current.findings : []
      });
    },

    async handleSignIn() {
      return enqueueScan(async () => {
        const tokenValue = await getAccessToken(true);

        if (!tokenValue) {
          const current = await options.store.getState();
          await setState({
            status: "signed_out",
            ...(current.activeVideoId ? { activeVideoId: current.activeVideoId } : {}),
            findings: current.findings,
            ...(current.pendingTranscriptBatch
              ? { pendingTranscriptBatch: current.pendingTranscriptBatch }
              : {})
          });
          return;
        }

        const current = await options.store.getState();
        const pending = current.pendingTranscriptBatch;

        if (!pending) {
          await setNoFindingsAfterSignIn();
          return;
        }

        if (current.activeVideoId !== undefined && current.activeVideoId !== pending.videoId) {
          await setNoFindingsAfterSignIn();
          return;
        }

        const token = createScanToken(pending.videoId);

        if (!token) {
          await setNoFindingsAfterSignIn();
          return;
        }

        await processTranscriptChunks(
          pending.tabId,
          {
            videoId: pending.videoId,
            ...(pending.title ? { title: pending.title } : {}),
            ...(pending.channel ? { channel: pending.channel } : {}),
            chunks: pending.chunks
          },
          tokenValue,
          token
        );
      });
    },

    async handleTranscriptChunks(tabId: number, payload: TranscriptPayload) {
      const token = createScanToken(payload.videoId);

      if (!token) {
        return;
      }

      return enqueueScan(() => processTranscriptChunks(tabId, payload, null, token));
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
      void chrome.tabs.sendMessage(tabId, message).catch(console.error);
    }
  });

  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);

  chrome.runtime.onMessage.addListener((message: ContentToWorkerMessage, sender, sendResponse) => {
    const tabId = sender.tab?.id;

    if (message.type === "VIDEO_CHANGED") {
      void coordinator.handleVideoChanged(message.payload);
      return;
    }

    if (message.type === "TRANSCRIPT_CHUNKS" && typeof tabId === "number") {
      void coordinator
        .handleTranscriptChunks(tabId, message.payload)
        .then(() => sendResponse({ ok: true }))
        .catch((error) => {
          console.error(error);
          sendResponse({ ok: false });
        });
      return true;
    }

    if (message.type === "TRANSCRIPT_CHUNKS") {
      sendResponse({ ok: false });
      return;
    }

    if (message.type === "NO_TRANSCRIPT") {
      void coordinator.handleNoTranscript(message.payload);
      return;
    }

    if (message.type === "SCAN_UNAVAILABLE") {
      void coordinator.handleScanUnavailable(message.payload);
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

    if (message.type === "OPEN_FINDINGS_PANEL") {
      void openFindingsPanelForSender(sender);
    }
  });
}

if (typeof chrome !== "undefined" && chrome.runtime?.onMessage) {
  registerServiceWorker();
}

function toPendingTranscriptBatch(
  tabId: number,
  payload: TranscriptPayload
): PendingTranscriptBatch {
  return {
    tabId,
    videoId: payload.videoId,
    ...(payload.title ? { title: payload.title } : {}),
    ...(payload.channel ? { channel: payload.channel } : {}),
    chunks: payload.chunks.map((chunk) => ({ ...chunk }))
  };
}

function mergePendingTranscriptBatch(
  current: PendingTranscriptBatch,
  tabId: number,
  next: TranscriptPayload
): PendingTranscriptBatch {
  const title = next.title ?? current.title;
  const channel = next.channel ?? current.channel;

  return {
    tabId,
    videoId: next.videoId,
    ...(title ? { title } : {}),
    ...(channel ? { channel } : {}),
    chunks: mergeTranscriptChunks(current.chunks, next.chunks)
  };
}

function mergeTranscriptChunks(
  currentChunks: TranscriptChunk[],
  nextChunks: TranscriptChunk[]
): TranscriptChunk[] {
  const chunks = currentChunks.map((chunk) => ({ ...chunk }));
  const chunkIds = new Set(chunks.map((chunk) => chunk.chunkId));

  for (const chunk of nextChunks) {
    if (!chunkIds.has(chunk.chunkId)) {
      chunkIds.add(chunk.chunkId);
      chunks.push({ ...chunk });
    }
  }

  return chunks;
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
