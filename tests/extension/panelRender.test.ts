import { describe, expect, it } from "vitest";
import { renderFindingsPanel } from "../../src/extension/sidepanel";

describe("renderFindingsPanel", () => {
  it("renders current-session findings with clickable sources", () => {
    const root = document.createElement("main");

    renderFindingsPanel(root, {
      status: "findings_available",
      activeVideoId: "abc123",
      findings: [
        {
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
        }
      ]
    });

    expect(root.textContent).toContain("Old claim.");
    expect(root.textContent).toContain("Confidence");
    expect(root.textContent).toContain("high");
    expect(root.querySelectorAll("a")).toHaveLength(2);
  });

  it("renders unsafe source URLs as non-clickable text", () => {
    const root = document.createElement("main");

    renderFindingsPanel(root, {
      status: "findings_available",
      activeVideoId: "abc123",
      findings: [
        {
          videoId: "abc123",
          timestampStart: 0,
          timestampEnd: 30,
          originalClaim: "Old claim.",
          updatedAnswer: "Updated answer.",
          supersessionExplanation: "Newer source supersedes it.",
          sources: [
            {
              title: "Safe source",
              url: "https://example.com/one",
              publisher: "Example",
              retrievedAt: "2026-04-25"
            },
            {
              title: "Unsafe source",
              url: "javascript:alert(1)",
              publisher: "Example",
              retrievedAt: "2026-04-25"
            }
          ],
          confidence: "high",
          outdatednessType: "event_status"
        }
      ]
    });

    expect(root.textContent).toContain("Unsafe source");
    expect(root.querySelectorAll("a")).toHaveLength(1);
    expect(root.querySelector("a")?.getAttribute("rel")).toBe("noopener noreferrer");
  });
});
