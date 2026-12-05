// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installPopoverPolyfill } from "./helpers/popover-polyfill.js";
import { hideToast, mountToast, showError, showToast } from "../web/src/toast.js";

beforeEach(() => { vi.useFakeTimers(); document.body.replaceChildren(); mountToast(); });
afterEach(() => { vi.useRealTimers(); });

describe("toast", () => {
  it("exists with role status before showing anything", () => {
    expect(document.getElementById("toast").getAttribute("role")).toBe("status");
  });

  it("shows the message as text and disappears after 5 s", () => {
    showToast({ message: "<img src=x onerror=alert(1)>" });
    const box = document.getElementById("toast");
    expect(box.hidden).toBe(false);
    expect(box.querySelector("img")).toBeNull();
    vi.advanceTimersByTime(4900);
    expect(box.hidden).toBe(false);
    vi.advanceTimersByTime(200);
    expect(box.hidden).toBe(true);
  });

  it("the action button runs the callback and closes the toast", () => {
    const onAction = vi.fn();
    showToast({ message: "m", actionLabel: "Undo", onAction });
    document.querySelector(".toast-action").click();
    expect(onAction).toHaveBeenCalledOnce();
    expect(document.getElementById("toast").hidden).toBe(true);
  });

  it("errors are visible with role alert and last longer", () => {
    showError("could not save");
    const box = document.getElementById("toast");
    expect(box.getAttribute("role")).toBe("alert");
    expect(box.textContent).toBe("could not save");
    vi.advanceTimersByTime(6000);
    expect(box.hidden).toBe(false);
  });

  it("pauses while focused", () => {
    showToast({ message: "m", actionLabel: "Undo", onAction() {} });
    const box = document.getElementById("toast");
    box.onfocusin();
    vi.advanceTimersByTime(20000);
    expect(box.hidden).toBe(false);
    box.onfocusout();
    vi.advanceTimersByTime(5100);
    expect(box.hidden).toBe(true);
    hideToast();
  });
});

describe("toast as a native popover", () => {
  let uninstall;
  beforeEach(() => { uninstall = installPopoverPolyfill(); document.body.replaceChildren(); mountToast(); });
  afterEach(() => { hideToast(); uninstall(); });

  it("is popover=manual (top layer), not hidden, and opens and closes with the popover API", () => {
    const box = document.getElementById("toast");
    expect(box.getAttribute("popover")).toBe("manual");
    expect(box.hidden).toBe(false);
    showToast({ message: "hi" });
    expect(box.matches(":popover-open")).toBe(true);
    vi.advanceTimersByTime(5100);
    expect(box.matches(":popover-open")).toBe(false);
  });

  it("showing twice does not throw and errors switch to role alert", () => {
    showToast({ message: "a" });
    expect(() => showToast({ message: "b" })).not.toThrow();
    showError("x");
    expect(document.getElementById("toast").getAttribute("role")).toBe("alert");
  });
});
