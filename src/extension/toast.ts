import type { Finding } from "../shared";

export interface ToastOptions {
  sendMessage?: (message: unknown) => void | Promise<unknown>;
}

export function showFindingToast(finding: Finding, options: ToastOptions = {}): void {
  document.querySelector("[data-kasli-toast]")?.remove();

  const toast = document.createElement("div");
  toast.dataset.kasliToast = "true";
  toast.setAttribute("role", "button");
  toast.tabIndex = 0;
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
  toast.style.display = "flex";
  toast.style.alignItems = "center";
  toast.style.gap = "8px";

  const message = document.createElement("span");
  message.textContent = "Updated info found";
  message.style.flex = "1";

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.dataset.kasliToastClose = "true";
  closeButton.textContent = "Dismiss";
  closeButton.setAttribute("aria-label", "Dismiss updated info toast");
  closeButton.style.border = "1px solid rgba(255, 255, 255, 0.24)";
  closeButton.style.borderRadius = "6px";
  closeButton.style.background = "transparent";
  closeButton.style.color = "#ffffff";
  closeButton.style.padding = "2px 6px";
  closeButton.style.font = "500 12px/1.4 system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
  closeButton.style.cursor = "pointer";

  closeButton.addEventListener("click", (event) => {
    event.stopPropagation();
    toast.remove();
  });

  toast.addEventListener("click", () => {
    const sendMessage = options.sendMessage ?? ((message: unknown) => chrome.runtime.sendMessage(message));
    try {
      Promise.resolve(sendMessage({ type: "OPEN_FINDINGS_PANEL" })).catch(console.error);
    } catch (error) {
      console.error(error);
    }
    toast.remove();
  });

  toast.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      toast.click();
    }
  });

  toast.append(message, closeButton);
  document.body.append(toast);
}
