import type { ExtensionSessionState, PendingTranscriptBatch } from "./messages";

const STORAGE_KEY = "kasliSession";

export interface SessionStore {
  getState(): Promise<ExtensionSessionState>;
  setState(state: ExtensionSessionState): Promise<void>;
  clearVideo(videoId: string): Promise<void>;
}

function createInitialState(): ExtensionSessionState {
  return {
    status: "no_findings",
    findings: []
  };
}

function cloneState(state: ExtensionSessionState): ExtensionSessionState {
  const pendingTranscriptBatch = clonePendingTranscriptBatch(state.pendingTranscriptBatch);

  return {
    status: state.status,
    ...(state.activeVideoId ? { activeVideoId: state.activeVideoId } : {}),
    findings: state.findings.map((finding) => ({
      ...finding,
      sources: finding.sources.map((source) => ({ ...source }))
    })),
    ...(pendingTranscriptBatch ? { pendingTranscriptBatch } : {})
  };
}

function clonePendingTranscriptBatch(
  pendingTranscriptBatch: PendingTranscriptBatch | undefined
): PendingTranscriptBatch | undefined {
  if (!pendingTranscriptBatch) {
    return undefined;
  }

  return {
    tabId: pendingTranscriptBatch.tabId,
    videoId: pendingTranscriptBatch.videoId,
    ...(pendingTranscriptBatch.title ? { title: pendingTranscriptBatch.title } : {}),
    ...(pendingTranscriptBatch.channel ? { channel: pendingTranscriptBatch.channel } : {}),
    chunks: pendingTranscriptBatch.chunks.map((chunk) => ({ ...chunk }))
  };
}

export function createChromeSessionStore(): SessionStore {
  return {
    async getState() {
      const result = await chrome.storage.session.get(STORAGE_KEY);
      const state = result[STORAGE_KEY] as ExtensionSessionState | undefined;
      return cloneState(state ?? createInitialState());
    },
    async setState(state) {
      await chrome.storage.session.set({ [STORAGE_KEY]: cloneState(state) });
    },
    async clearVideo(videoId) {
      const state = await this.getState();
      if (state.activeVideoId === videoId) {
        await this.setState(createInitialState());
      }
    }
  };
}

export function createMemorySessionStore(seed: ExtensionSessionState = createInitialState()): SessionStore {
  let state = cloneState(seed);

  return {
    async getState() {
      return cloneState(state);
    },
    async setState(nextState) {
      state = cloneState(nextState);
    },
    async clearVideo(videoId) {
      if (state.activeVideoId === videoId) {
        state = createInitialState();
      }
    }
  };
}
