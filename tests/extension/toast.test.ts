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
    expect(toast?.tagName).toBe("BUTTON");
    expect(toast?.textContent).toContain("Updated info found");
    expect(toast?.querySelector("[data-kasli-toast-close]")).toBeNull();
    expect(toast?.querySelector("button, [role='button'], [tabindex]")).toBeNull();

    toast?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(sendMessage).toHaveBeenCalledWith({ type: "OPEN_FINDINGS_PANEL" });
  });

  it("replaces duplicate toasts and dismisses without opening the panel", () => {
    const sendMessage = vi.fn();

    showFindingToast(finding, { sendMessage });
    showFindingToast(finding, { sendMessage });

    expect(document.querySelectorAll("[data-kasli-toast]")).toHaveLength(1);
    expect(document.querySelectorAll("[data-kasli-toast-container]")).toHaveLength(1);

    const closeButton = document.querySelector("[data-kasli-toast-close]");
    closeButton?.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    expect(document.querySelector("[data-kasli-toast]")).toBeNull();
    expect(document.querySelector("[data-kasli-toast-container]")).toBeNull();
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it("logs rejected panel-open messages without an unhandled rejection", async () => {
    const sendMessage = vi.fn().mockRejectedValue(new Error("send failed"));
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    showFindingToast(finding, { sendMessage });

    document
      .querySelector("[data-kasli-toast]")
      ?.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    await vi.waitFor(() => expect(consoleError).toHaveBeenCalled());
    consoleError.mockRestore();
  });
});
