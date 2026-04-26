import type { ExtensionSessionState } from "./messages";
import { createChromeSessionStore } from "./sessionStore";

export function renderPopup(root: HTMLElement, state: ExtensionSessionState): void {
  root.replaceChildren();
  root.style.boxSizing = "border-box";
  root.style.width = "260px";
  root.style.margin = "0";
  root.style.padding = "14px";
  root.style.color = "#171717";
  root.style.background = "#ffffff";
  root.style.font = "13px/1.45 system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

  const title = document.createElement("h1");
  title.textContent = "Kasli";
  title.style.margin = "0 0 8px";
  title.style.fontSize = "18px";
  title.style.lineHeight = "1.25";

  const status = document.createElement("p");
  status.textContent = getStatusCopy(state);
  status.style.margin = "0 0 12px";
  status.style.color = "#404040";

  const button = document.createElement("button");
  button.type = "button";
  button.textContent = state.status === "signed_out" ? "Sign in" : "Open findings";
  button.style.width = "100%";
  button.style.padding = "8px 10px";
  button.style.border = "1px solid #171717";
  button.style.borderRadius = "8px";
  button.style.background = "#171717";
  button.style.color = "#ffffff";
  button.style.font = "600 13px/1.4 system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  button.style.cursor = "pointer";
  button.addEventListener("click", () => {
    const type = state.status === "signed_out" ? "SIGN_IN" : "OPEN_FINDINGS_PANEL";
    try {
      Promise.resolve(chrome.runtime.sendMessage({ type }))
        .catch(console.error)
        .finally(() => window.close());
    } catch (error) {
      console.error(error);
      window.close();
    }
  });

  root.append(title, status, button);
}

function getStatusCopy(state: ExtensionSessionState): string {
  switch (state.status) {
    case "signed_out":
      return "Sign in required.";
    case "scanning":
      return "Scanning this video.";
    case "findings_available":
      return `${state.findings.length} finding${state.findings.length === 1 ? "" : "s"} available.`;
    case "quota_reached":
      return "Demo limit reached.";
    case "no_transcript":
      return "No transcript available.";
    case "scan_unavailable":
      return "Scan unavailable.";
    case "paused":
      return "Scanning paused.";
    case "no_findings":
      return "No high-confidence findings.";
  }
}

function renderLoadError(root: HTMLElement): void {
  root.replaceChildren();
  root.style.padding = "14px";
  root.style.font = "13px/1.45 system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

  const message = document.createElement("p");
  message.textContent = "Unable to load status.";
  message.style.margin = "0";
  root.append(message);
}

async function loadPopup(): Promise<void> {
  const root = document.querySelector<HTMLElement>("#app");
  if (!root) {
    return;
  }

  try {
    const state = await createChromeSessionStore().getState();
    renderPopup(root, state);
  } catch (error) {
    console.error("Unable to load status.", error);
    renderLoadError(root);
  }
}

if (typeof document !== "undefined") {
  void loadPopup();
}
