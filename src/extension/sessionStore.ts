import type { ExtensionSessionState } from "./messages";

const STORAGE_KEY = "kasliSession";

export interface SessionStore {
  getState(): Promise<ExtensionSessionState>;
  setState(state: ExtensionSessionState): Promise<void>;
  clearVideo(videoId: string): Promise<void>;
}

const initialState: ExtensionSessionState = {
  status: "no_findings",
  findings: []
};

export function createChromeSessionStore(): SessionStore {
  return {
    async getState() {
      const result = await chrome.storage.session.get(STORAGE_KEY);
      return (result[STORAGE_KEY] as ExtensionSessionState | undefined) ?? initialState;
    },
    async setState(state) {
      await chrome.storage.session.set({ [STORAGE_KEY]: state });
    },
    async clearVideo(videoId) {
      const state = await this.getState();
      if (state.activeVideoId === videoId) {
        await this.setState(initialState);
      }
    }
  };
}

export function createMemorySessionStore(seed: ExtensionSessionState = initialState): SessionStore {
  let state = seed;

  return {
    async getState() {
      return state;
    },
    async setState(nextState) {
      state = nextState;
    },
    async clearVideo(videoId) {
      if (state.activeVideoId === videoId) {
        state = initialState;
      }
    }
  };
}
