import { describe, expect, it } from "vitest";
import { createMemorySessionStore } from "../../src/extension/sessionStore";

describe("memory session store", () => {
  it("stores and clears current video findings", async () => {
    const store = createMemorySessionStore();

    await store.setState({
      status: "findings_available",
      activeVideoId: "abc123",
      findings: []
    });

    expect(await store.getState()).toEqual({
      status: "findings_available",
      activeVideoId: "abc123",
      findings: []
    });

    await store.clearVideo("abc123");

    expect(await store.getState()).toEqual({
      status: "no_findings",
      findings: []
    });
  });
});
