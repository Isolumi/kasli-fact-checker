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
  videoTitle?: string;
  channelName?: string;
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

export function createScanCoordinator(options: ScanCoordinatorOptions) {
  async function setState(state: ExtensionSessionState) {
    await options.store.setState(state);
  }

  return {
    async handleVideoChanged(payload: { videoId: string }) {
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
      const token = await options.getAccessToken(true);
      await setState({
        status: token ? "no_findings" : "signed_out",
        findings: []
      });
    },

    async handleTranscriptChunks(tabId: number, payload: TranscriptPayload) {
      const accessToken = await options.getAccessToken(false);
      const current = await options.store.getState();
      const allFindings: Finding[] =
        current.activeVideoId === payload.videoId ? [...current.findings] : [];

      if (!accessToken) {
        await setState({
          status: "signed_out",
          activeVideoId: payload.videoId,
          findings: allFindings
        });
        return;
      }

      await setState({
        status: "scanning",
        activeVideoId: payload.videoId,
        findings: allFindings
      });

      for (const chunk of payload.chunks) {
        const request: AnalyzeChunkRequest = {
          videoId: payload.videoId,
          chunk,
          ...(payload.videoTitle ? { videoTitle: payload.videoTitle } : {}),
          ...(payload.channelName ? { channelName: payload.channelName } : {})
        };

        try {
          const result = await options.analyzeChunk({
            apiBaseUrl: options.apiBaseUrl,
            accessToken,
            request
          });

          allFindings.push(...result.findings);
        } catch (error) {
          const message = error instanceof Error ? error.message : "analysis_failed";
          await setState({
            status: message === "quota_reached" ? "quota_reached" : "scan_unavailable",
            activeVideoId: payload.videoId,
            findings: allFindings
          });
          return;
        }
      }

      await setState({
        status: allFindings.length > 0 ? "findings_available" : "no_findings",
        activeVideoId: payload.videoId,
        findings: allFindings
      });

      if (allFindings.length > 0) {
        options.sendToTab(tabId, {
          type: "FINDINGS_UPDATED",
          payload: { videoId: payload.videoId, findings: allFindings }
        });
      }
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
      void chrome.sidePanel.open({ tabId });
    }
  });
}

if (typeof chrome !== "undefined" && chrome.runtime?.onMessage) {
  registerServiceWorker();
}
