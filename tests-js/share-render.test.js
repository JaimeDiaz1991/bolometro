// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderList } from "../web/src/render.js";
import { setLanguage } from "../web/src/i18n.js";
import { loadAndRender } from "../web/src/app.js";
import { highlightFromHash } from "../web/src/share.js";

function concert(changes = {}) {
  return { date: "2027-02-05", fullDate: "5 feb 2027", dateParts: { day: "5", month: "feb", weekday: "vie" },
    timeInfo: "21:00", isNext: false, daysLeft: null, timePending: false, time: "21:00", doors: "20:00",
    artist: "Itaca Band", city: "Burgos", venue: "Sala Hangar", ticketUrl: null, ...changes };
}
const view = (...concerts) => ({ updated: "2026-12-02", sources: [], artist: "Itaca Band", concerts });
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

let container;
beforeEach(() => {
  setLanguage("es", { storage: null });
  document.body.innerHTML = "";
  container = document.createElement("div");
  document.body.append(container);
  history.replaceState(null, "", "/");
  Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
  Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn().mockResolvedValue() }, configurable: true });
});
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

describe("share button", () => {
  it("gives every concert an id and a labelled button", () => {
    renderList(container, view(concert(), concert({ date: "2027-03-01", city: "A Coru\u00f1a" })));
    const items = [...container.querySelectorAll("li.concert")];
    expect(items.map((li) => li.id)).toEqual(["2027-02-05-burgos", "2027-03-01-a-coruna"]);
    for (const li of items) {
      expect(li.getAttribute("tabindex")).toBe("-1");
      const button = li.querySelector("button.share");
      expect(button.textContent).toBe("Compartir");
      expect(button.getAttribute("aria-label")).toMatch(/Compartir/);
    }
  });

  it("names band, venue, city and date in the accessible name", () => {
    renderList(container, view(concert({ artist: "Ginebras", venue: "La Riviera", city: "Madrid", fullDate: "jueves 4 de marzo de 2027" })));
    expect(container.querySelector("button.share").getAttribute("aria-label"))
      .toBe("Compartir concierto de Ginebras en La Riviera, Madrid, jueves 4 de marzo de 2027");
    expect(container.querySelector("button.add-to-calendar").getAttribute("aria-label"))
      .toBe("Apple / Outlook (.ics): a\u00f1adir al calendario el concierto de Ginebras en La Riviera, Madrid, jueves 4 de marzo de 2027");
    expect(container.querySelector("a.google-calendar").getAttribute("aria-label"))
      .toBe("A\u00f1adir a Google Calendar: concierto de Ginebras en La Riviera, Madrid, jueves 4 de marzo de 2027");
  });

  it("falls back to the city without a venue and keeps the visible text in the name (WCAG 2.5.3)", () => {
    renderList(container, view(concert({ venue: "" })));
    const label = container.querySelector("button.share").getAttribute("aria-label");
    expect(label).toBe("Compartir concierto de Itaca Band en Burgos, 5 feb 2027");
    expect(label).toContain(container.querySelector("button.share").textContent);
  });

  it("keeps ids unique with duplicates", () => {
    renderList(container, view(concert(), concert()));
    const ids = [...container.querySelectorAll("li.concert")].map((li) => li.id);
    expect(ids).toEqual(["2027-02-05-burgos", "2027-02-05-burgos-2"]);
  });

  it("without navigator.share the button opens the card dialog declaratively", () => {
    renderList(container, view(concert()));
    const button = container.querySelector("button.share");
    const dialog = container.querySelector("dialog.share-dialog");
    expect(button.getAttribute("command")).toBe("show-modal");
    expect(button.getAttribute("commandfor")).toBe(dialog.id);
    expect(dialog.id).toBe("2027-02-05-burgos-compartir");
    expect(dialog.getAttribute("aria-labelledby")).toBe(`${dialog.id}-titulo`);
    expect(dialog.querySelector("input[readonly]").value).toMatch(/#2027-02-05-burgos$/);
    expect(dialog.closest("ul.actions-menu")).toBeNull(); // outside the popover
    expect(dialog.open).toBe(false);
    button.click();
    expect(dialog.open).toBe(true);
    dialog.querySelector(".share-close").click();
    expect(dialog.open).toBe(false);
    expect(dialog.querySelector(".share-close").getAttribute("command")).toBe("close");
  });

  it("with navigator.share there is no dialog and the button has no command", () => {
    Object.defineProperty(navigator, "share", { value: vi.fn(), configurable: true });
    renderList(container, view(concert()));
    expect(container.querySelector("dialog")).toBeNull();
    expect(container.querySelector("button.share").hasAttribute("command")).toBe(false);
  });

  it("calls navigator.share with title, text and url", async () => {
    const share = vi.fn().mockResolvedValue();
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    renderList(container, view(concert()));
    container.querySelector("button.share").click();
    await flush();
    const arg = share.mock.calls[0][0];
    expect(arg.title).toBe("Itaca Band - Burgos");
    expect(arg.text).toContain("Sala Hangar");
    expect(arg.url).toMatch(/#2027-02-05-burgos$/);
    expect(arg.url).not.toContain("?");
  });

  it("copies the link and announces it in a live region, then clears it", async () => {
    renderList(container, view(concert()));
    const status = container.querySelector(".share-status");
    expect(status.getAttribute("role")).toBe("status");
    expect(status.getAttribute("aria-live")).toBe("polite");
    expect(status.textContent).toBe("");
    vi.useFakeTimers();
    container.querySelector("button.share").click(); // opens the card dialog (no navigator.share)
    container.querySelector("dialog .share-copy").click();
    await vi.advanceTimersByTimeAsync(0);
    expect(navigator.clipboard.writeText).toHaveBeenCalledTimes(1);
    expect(status.textContent).toBe("Enlace copiado");
    await vi.advanceTimersByTimeAsync(5000);
    expect(status.textContent).toBe("");
  });

  it("announces the copy inside the dialog too (the page behind is inert while it is modal)", async () => {
    renderList(container, view(concert()));
    const region = container.querySelector("dialog .share-dialog-status");
    expect(region.getAttribute("role")).toBe("status");
    container.querySelector("dialog .share-copy").click();
    await flush();
    expect(region.textContent).toBe("Enlace copiado");
  });

  it("opening the dialog hides a visible toast", async () => {
    const { showToast, mountToast } = await import("../web/src/toast.js");
    mountToast();
    showToast({ message: "x" });
    renderList(container, view(concert()));
    container.querySelector("button.share").click();
    expect(document.getElementById("toast").hidden).toBe(true);
  });

  it("announces in English", async () => {
    setLanguage("en", { storage: null });
    renderList(container, view(concert()));
    container.querySelector("dialog .share-copy").click();
    await flush();
    expect(container.querySelector(".share-status").textContent).toBe("Link copied");
  });

  it("does not interpret HTML in concert data", () => {
    renderList(container, view(concert({ city: "<img src=x onerror=alert(1)>", venue: "<script>x</script>" })));
    expect(container.querySelector("li.concert img")).toBeNull();
    expect(container.querySelector("li.concert script")).toBeNull();
  });
});

describe("highlight from the URL anchor", () => {
  const data = { updated: "2026-12-02", sources: [], artist: "Itaca Band",
    concerts: [{ date: "2027-02-05", city: "Burgos", venue: "Sala", time: "21:00", artist: "Itaca Band" },
      { date: "2027-03-01", city: "Madrid", venue: "Sala", time: "21:00", artist: "Itaca Band" }] };

  it("highlights and focuses the anchored concert after loading", async () => {
    history.replaceState(null, "", "/#2027-03-01-madrid");
    await loadAndRender(container, async () => data);
    const li = container.querySelector("li.highlight");
    expect(li.classList.contains("highlight")).toBe(true);
    expect(document.activeElement).toBe(li);
  });

  it("clears filters that hide the anchored concert", async () => {
    history.replaceState(null, "", "/?ciudad=Burgos#2027-03-01-madrid");
    await loadAndRender(container, async () => data);
    expect(container.querySelector("li.highlight")?.id).toBe("2027-03-01-madrid");
  });

  it("ignores a missing anchor without error", async () => {
    history.replaceState(null, "", "/#nope");
    await loadAndRender(container, async () => data);
    expect(container.querySelector(".highlight")).toBeNull();
  });

  it("moves the highlight on hashchange", async () => {
    await loadAndRender(container, async () => data);
    history.replaceState(null, "", "/#2027-02-05-burgos");
    window.dispatchEvent(new Event("hashchange"));
    expect(container.querySelector("li.highlight")?.id).toBe("2027-02-05-burgos");
    history.replaceState(null, "", "/#2027-03-01-madrid");
    window.dispatchEvent(new Event("hashchange"));
    expect(container.querySelectorAll("li.highlight")).toHaveLength(1);
    expect(container.querySelector("li.highlight").id).toBe("2027-03-01-madrid");
  });

  it("highlightFromHash returns false with an empty hash", () => {
    expect(highlightFromHash(container)).toBe(false);
  });
});
