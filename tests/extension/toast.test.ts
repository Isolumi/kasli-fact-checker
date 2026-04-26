import { describe, expect, it, vi } from "vitest";
import { showFindingToast } from "../../src/extension/toast";
import type { Finding } from "../../src/shared";

const finding: Finding = {
  videoId: "abc123",
  timestampStart: 0,
  timestampEnd: 30,
  originalClaim: "Old claim.",
  updatedAnswer: "Updated answer.",
  supersessionExplanation: "Newer source supersedes it.",
  sources: [
    {
      title: "Source one",
      url: "https://example.com/one",
      publisher: "Example",
      retrievedAt: "2026-04-25"
    },
    {
      title: "Source two",
      url: "https://example.com/two",
      publisher: "Example",
      retrievedAt: "2026-04-25"
    }
  ],
  confidence: "high",
  outdatednessType: "event_status"
};

describe("showFindingToast", () => {
  it("renders a dismissible toast and sends panel open message on click", () => {
    const sendMessage = vi.fn();

    showFindingToast(finding, { sendMessage });

    const toast = document.querySelector("[data-kasli-toast]");
    expect(toast?.textContent).toContain("Updated info found");

    toast?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(sendMessage).toHaveBeenCalledWith({ type: "OPEN_FINDINGS_PANEL" });
  });
});
