import { describe, expect, it, vi } from "vitest";
import { renderPopup } from "../../src/extension/popup";

describe("renderPopup", () => {
  it("waits for the open-panel message attempt before closing", async () => {
    const root = document.createElement("main");
    let resolveSend: (value: unknown) => void = () => undefined;
    const sendMessage = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveSend = resolve;
        })
    );
    const close = vi.spyOn(window, "close").mockImplementation(() => undefined);
    vi.stubGlobal("chrome", { runtime: { sendMessage } });

    renderPopup(root, {
      status: "findings_available",
      activeVideoId: "abc123",
      findings: []
    });

    root.querySelector("button")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    expect(sendMessage).toHaveBeenCalledWith({ type: "OPEN_FINDINGS_PANEL" });
    expect(close).not.toHaveBeenCalled();

    resolveSend(undefined);

    await vi.waitFor(() => expect(close).toHaveBeenCalled());
    vi.unstubAllGlobals();
    close.mockRestore();
  });

  it("logs send failures and still closes", async () => {
    const root = document.createElement("main");
    const sendMessage = vi.fn().mockRejectedValue(new Error("send failed"));
    const close = vi.spyOn(window, "close").mockImplementation(() => undefined);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("chrome", { runtime: { sendMessage } });

    renderPopup(root, {
      status: "signed_out",
      findings: []
    });

    root.querySelector("button")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    await vi.waitFor(() => expect(consoleError).toHaveBeenCalled());
    expect(sendMessage).toHaveBeenCalledWith({ type: "SIGN_IN" });
    expect(close).toHaveBeenCalled();

    vi.unstubAllGlobals();
    close.mockRestore();
    consoleError.mockRestore();
  });
});
