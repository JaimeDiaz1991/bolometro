// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { track, trackTicketClick, trackVisit } from "../web/src/analytics.js";
import { setConsent } from "../web/src/consent.js";
import { favorites } from "../web/src/favorites.js";

let fetchMock;
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetchMock);
  history.replaceState(null, "", "/");
});
afterEach(() => { delete window.bolometroAnalytics; vi.unstubAllGlobals(); });

const sent = () => fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body));

describe("local analytics", () => {
  it("emits a DOM event with the name and the source, never a slug", () => {
    const fn = vi.fn();
    document.addEventListener("bolometro:analytics", (e) => fn(e.detail), { once: true });
    track("favorite_add", { source: "band", slug: "secret-band" });
    expect(fn).toHaveBeenCalledWith({ name: "favorite_add", source: "band" });
  });

  it("ignores unknown event names", () => {
    const fn = vi.fn();
    document.addEventListener("bolometro:analytics", fn, { once: true });
    track("something_else");
    expect(fn).not.toHaveBeenCalled();
    document.dispatchEvent(new Event("bolometro:analytics"));
  });

  it("calls the optional hook and survives one that throws", () => {
    window.bolometroAnalytics = vi.fn(() => { throw new Error("boom"); });
    expect(() => track("favorites_view")).not.toThrow();
    expect(window.bolometroAnalytics).toHaveBeenCalledWith({ name: "favorites_view" });
  });
});

describe("sending with consent", () => {
  beforeEach(() => favorites.list().forEach((x) => favorites.remove(x)));

  it("without consent (undecided or denied) nothing is sent", () => {
    track("favorite_add", { source: "band", slug: "alfa" });
    trackVisit();
    setConsent("denied");
    track("favorite_add", { source: "band", slug: "alfa" });
    trackVisit();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends each event with the ticket names and only allowed properties", () => {
    setConsent("granted");
    track("favorite_add", { source: "band", slug: "alfa", extra: "x" });
    track("favorite_remove", { source: "concert", slug: "alfa" });
    track("favorite_undo", { source: "directory", slug: "alfa", undoOf: "add" });
    track("favorites_filter_toggle");
    track("favorites_view");
    expect(sent()).toEqual([
      { name: "favorite_added", source: "band", band_id: "alfa", favorites_count: 0 },
      { name: "favorite_removed", source: "concert", band_id: "alfa", favorites_count: 0 },
      { name: "favorite_undo", source: "directory", band_id: "alfa", undo_of: "add", favorites_count: 0 },
      { name: "favorites_filter_toggled", favorites_count: 0 },
      { name: "favorites_page_viewed", favorites_count: 0 },
    ]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/events");
    expect(init).toMatchObject({ method: "POST", keepalive: true, credentials: "omit" });
  });

  it("drops band events with an invalid slug or a bad undo direction", () => {
    setConsent("granted");
    track("favorite_add", { source: "band", slug: "../etc" });
    track("favorite_add", { source: "band" });
    track("favorite_undo", { source: "band", slug: "alfa", undoOf: "x" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("a network failure or a throwing fetch never breaks the page", async () => {
    setConsent("granted");
    fetchMock.mockRejectedValueOnce(new TypeError("offline"));
    expect(() => track("favorites_view")).not.toThrow();
    fetchMock.mockImplementationOnce(() => { throw new Error("boom"); });
    expect(() => track("favorites_view")).not.toThrow();
    await Promise.resolve();
  });
});

describe("ticket clicks", () => {
  beforeEach(() => favorites.list().forEach((x) => favorites.remove(x)));
  it("count only on /favorites or with ?fav=1", () => {
    setConsent("granted");
    trackTicketClick();
    expect(fetchMock).not.toHaveBeenCalled();
    history.replaceState(null, "", "/favorites");
    trackTicketClick();
    history.replaceState(null, "", "/?fav=1");
    trackTicketClick();
    expect(sent()).toEqual([{ name: "ticket_click_from_favorites", favorites_count: 0 }, { name: "ticket_click_from_favorites", favorites_count: 0 }]);
  });

  it("also counts on /en/favorites", () => {
    setConsent("granted");
    history.replaceState(null, "", "/en/favorites");
    trackTicketClick();
    expect(sent()).toEqual([{ name: "ticket_click_from_favorites", favorites_count: 0 }]);
  });
});

describe("visit", () => {
  it("is sent once per session with the favorites count, and returning from the second session", () => {
    setConsent("granted");
    favorites.list().forEach((s) => favorites.remove(s));
    favorites.add("alfa");
    favorites.add("zeta");
    trackVisit();
    trackVisit();
    expect(sent()).toEqual([{ name: "visit", returning: false, favorites_count: 2 }]);
    sessionStorage.clear(); // new session
    trackVisit();
    expect(sent()[1]).toEqual({ name: "visit", returning: true, favorites_count: 2 });
  });
});
