import { describe, expect, it, vi } from "vitest";
import { concertAnchor, shareConcert, shareUrl, uniqueAnchors } from "../web/src/share.js";

const payload = { title: "Itaca Band - Burgos", text: "texto", url: "https://x.test/#2027-02-05-burgos" };

describe("concertAnchor", () => {
  it("builds date + city slug", () => {
    expect(concertAnchor({ date: "2027-02-05", city: "Burgos" })).toBe("2027-02-05-burgos");
    expect(concertAnchor({ date: "2027-03-01", city: "A Coru\u00f1a" })).toBe("2027-03-01-a-coruna");
    expect(concertAnchor({ date: "2027-03-01", city: "  Sant Cugat / (del) Vall\u00e8s! " })).toBe("2027-03-01-sant-cugat-del-valles");
  });
  it("falls back to the date when the slug is empty", () => {
    expect(concertAnchor({ date: "2027-03-01", city: "東京" })).toBe("2027-03-01");
  });
});

describe("uniqueAnchors", () => {
  it("adds a numeric suffix to repeated anchors", () => {
    const concerts = [
      { date: "2027-02-05", city: "Burgos" }, { date: "2027-02-05", city: "Burgos" },
      { date: "2027-02-05", city: "Burgos" }, { date: "2027-02-06", city: "Burgos" },
    ];
    expect(uniqueAnchors(concerts)).toEqual([
      "2027-02-05-burgos", "2027-02-05-burgos-2", "2027-02-05-burgos-3", "2027-02-06-burgos"]);
  });
});

describe("shareUrl", () => {
  it("has no query filters", () => {
    const loc = { origin: "https://x.test", pathname: "/", search: "?ciudad=Burgos", hash: "#old" };
    expect(shareUrl("2027-02-05-burgos", loc)).toBe("https://x.test/#2027-02-05-burgos");
  });
});

describe("shareConcert", () => {
  it("uses navigator.share when available", async () => {
    const nav = { share: vi.fn().mockResolvedValue() };
    const clipboard = { writeText: vi.fn() };
    expect(await shareConcert(payload, { nav, clipboard })).toBe("shared");
    expect(nav.share).toHaveBeenCalledWith(payload);
    expect(clipboard.writeText).not.toHaveBeenCalled();
  });
  it("does not use share when canShare denies it", async () => {
    const nav = { share: vi.fn(), canShare: () => false };
    const clipboard = { writeText: vi.fn().mockResolvedValue() };
    expect(await shareConcert(payload, { nav, clipboard })).toBe("copied");
    expect(nav.share).not.toHaveBeenCalled();
  });
  it("AbortError is cancelled and does not copy", async () => {
    const nav = { share: vi.fn().mockRejectedValue(new DOMException("x", "AbortError")) };
    const clipboard = { writeText: vi.fn() };
    expect(await shareConcert(payload, { nav, clipboard })).toBe("cancelled");
    expect(clipboard.writeText).not.toHaveBeenCalled();
  });
  it("copies the URL without share", async () => {
    const clipboard = { writeText: vi.fn().mockResolvedValue() };
    expect(await shareConcert(payload, { nav: {}, clipboard })).toBe("copied");
    expect(clipboard.writeText).toHaveBeenCalledWith(payload.url);
  });
  it("falls back to the clipboard when share fails", async () => {
    const nav = { share: vi.fn().mockRejectedValue(new Error("boom")) };
    const clipboard = { writeText: vi.fn().mockResolvedValue() };
    expect(await shareConcert(payload, { nav, clipboard })).toBe("copied");
  });
  it("falls back to execCommand without clipboard", async () => {
    const copyCommand = vi.fn(() => true);
    expect(await shareConcert(payload, { nav: {}, clipboard: undefined, copyCommand })).toBe("copied");
    expect(copyCommand).toHaveBeenCalledWith(payload.url);
  });
  it("returns failed when everything fails", async () => {
    const clipboard = { writeText: vi.fn().mockRejectedValue(new Error("no")) };
    expect(await shareConcert(payload, { nav: {}, clipboard, copyCommand: () => false })).toBe("failed");
  });
});
