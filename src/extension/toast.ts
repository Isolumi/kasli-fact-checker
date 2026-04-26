import type { Finding } from "../shared";

export interface ToastOptions {
  sendMessage?: (message: unknown) => void;
}

export function showFindingToast(finding: Finding, options: ToastOptions = {}): void {
  document.querySelector("[data-kasli-toast]")?.remove();

  const toast = document.createElement("button");
  toast.type = "button";
  toast.dataset.kasliToast = "true";
  toast.textContent = "Updated info found";
  toast.setAttribute("aria-label", `Updated info found for claim: ${finding.originalClaim}`);
  toast.style.position = "fixed";
  toast.style.right = "16px";
  toast.style.bottom = "16px";
  toast.style.zIndex = "2147483647";
  toast.style.maxWidth = "280px";
  toast.style.padding = "10px 12px";
  toast.style.border = "1px solid rgba(255, 255, 255, 0.14)";
  toast.style.borderRadius = "8px";
  toast.style.background = "#171717";
  toast.style.color = "#ffffff";
  toast.style.boxShadow = "0 8px 24px rgba(0, 0, 0, 0.24)";
  toast.style.font = "500 13px/1.4 system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  toast.style.textAlign = "left";
  toast.style.cursor = "pointer";

  toast.addEventListener("click", () => {
    const sendMessage = options.sendMessage ?? ((message: unknown) => chrome.runtime.sendMessage(message));
    sendMessage({ type: "OPEN_FINDINGS_PANEL" });
    toast.remove();
  });

  document.body.append(toast);
}
