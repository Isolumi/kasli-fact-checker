import type { Finding } from "../shared";
import type { ExtensionSessionState } from "./messages";
import { createChromeSessionStore } from "./sessionStore";

export function renderFindingsPanel(root: HTMLElement, state: ExtensionSessionState): void {
  root.replaceChildren();
  root.style.boxSizing = "border-box";
  root.style.minWidth = "280px";
  root.style.margin = "0";
  root.style.padding = "16px";
  root.style.color = "#171717";
  root.style.background = "#ffffff";
  root.style.font = "13px/1.45 system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

  const heading = document.createElement("h1");
  heading.textContent = "Current Video Findings";
  heading.style.margin = "0 0 14px";
  heading.style.fontSize = "18px";
  heading.style.lineHeight = "1.25";
  root.append(heading);

  if (state.findings.length === 0) {
    const emptyState = document.createElement("p");
    emptyState.textContent =
      state.status === "scanning" ? "Scanning..." : "No high-confidence outdated claims found.";
    emptyState.style.margin = "0";
    emptyState.style.color = "#525252";
    root.append(emptyState);
    return;
  }

  const list = document.createElement("section");
  list.setAttribute("aria-label", "Findings");
  list.style.display = "grid";
  list.style.gap = "12px";
  root.append(list);

  for (const finding of state.findings) {
    list.append(createFindingArticle(finding));
  }
}

function createFindingArticle(finding: Finding): HTMLElement {
  const article = document.createElement("article");
  article.style.border = "1px solid #d4d4d4";
  article.style.borderRadius = "8px";
  article.style.padding = "12px";
  article.style.background = "#fafafa";

  article.append(
    createFindingSection("Original claim", finding.originalClaim),
    createFindingSection("Updated answer", finding.updatedAnswer),
    createFindingSection("Why it changed", finding.supersessionExplanation),
    createFindingSection("Confidence", finding.confidence),
    createSourcesList(finding)
  );

  return article;
}

function createFindingSection(label: string, text: string): HTMLElement {
  const section = document.createElement("section");
  section.style.margin = "0 0 10px";

  const heading = document.createElement("h2");
  heading.textContent = label;
  heading.style.margin = "0 0 4px";
  heading.style.fontSize = "12px";
  heading.style.lineHeight = "1.3";
  heading.style.color = "#404040";

  const paragraph = document.createElement("p");
  paragraph.textContent = text;
  paragraph.style.margin = "0";

  section.append(heading, paragraph);
  return section;
}

function createSourcesList(finding: Finding): HTMLElement {
  const section = document.createElement("section");

  const heading = document.createElement("h2");
  heading.textContent = "Sources";
  heading.style.margin = "0 0 6px";
  heading.style.fontSize = "12px";
  heading.style.lineHeight = "1.3";
  heading.style.color = "#404040";

  const list = document.createElement("ul");
  list.style.margin = "0";
  list.style.paddingLeft = "18px";

  for (const source of finding.sources) {
    const item = document.createElement("li");
    item.style.margin = "0 0 4px";

    const safeUrl = getSafeSourceUrl(source.url);

    if (safeUrl) {
      const link = document.createElement("a");
      link.href = safeUrl.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = source.title;
      link.setAttribute("aria-label", `Open source: ${source.title}`);
      link.style.color = "#0f5f8c";
      item.append(link);
    } else {
      item.textContent = source.title;
    }

    list.append(item);
  }

  section.append(heading, list);
  return section;
}

function getSafeSourceUrl(url: string): URL | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed : null;
  } catch {
    return null;
  }
}

function renderLoadError(root: HTMLElement): void {
  root.replaceChildren();
  root.style.padding = "16px";
  root.style.font = "13px/1.45 system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";

  const message = document.createElement("p");
  message.textContent = "Unable to load findings.";
  message.style.margin = "0";
  root.append(message);
}

async function loadFindingsPanel(): Promise<void> {
  const root = document.querySelector<HTMLElement>("#app");
  if (!root) {
    return;
  }

  try {
    const state = await createChromeSessionStore().getState();
    renderFindingsPanel(root, state);
  } catch (error) {
    console.error("Unable to load findings.", error);
    renderLoadError(root);
  }
}

if (typeof document !== "undefined") {
  void loadFindingsPanel();
}
