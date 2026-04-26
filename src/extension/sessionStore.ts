import type { ExtensionSessionState } from "./messages";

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
  return {
    ...state,
    findings: state.findings.map((finding) => ({
      ...finding,
      sources: finding.sources.map((source) => ({ ...source }))
    }))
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
