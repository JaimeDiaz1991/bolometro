// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fileDownloader, renderList } from "../web/src/render.js";
import { setLanguage } from "../web/src/i18n.js";

function concert(changes = {}) {
  return { date: "2027-02-05", fullDate: "5 feb 2027", dateParts: { day: "5", month: "feb", weekday: "vie" },
    timeInfo: "21:00", isNext: false, daysLeft: null, timePending: false, time: "21:00", doors: "20:00",
    artist: "Itaca Band", city: "Burgos", venue: "Sala Hangar", ticketUrl: null, ...changes };
}
const view = (...concerts) => ({ updated: "2026-12-02", sources: [], artist: "Itaca Band", concerts });

let container;
beforeEach(() => {
  setLanguage("es", { storage: null });
  document.body.innerHTML = "";
  container = document.createElement("div");
  document.body.append(container);
});
afterEach(() => vi.restoreAllMocks());

describe("add to calendar", () => {
  it("adds a button and a safe Google link to every concert", () => {
    renderList(container, view(concert(), concert({ date: "2027-03-01", city: "Madrid" })));
    const items = container.querySelectorAll("li.concert");
    expect(items).toHaveLength(2);
    for (const li of items) {
      const button = li.querySelector("button.add-to-calendar");
      expect(button.textContent).toBe("Apple / Outlook (.ics)");
      expect(button.getAttribute("aria-label")).toMatch(/Burgos|Madrid/);
      const link = li.querySelector("a.google-calendar");
      expect(link.href.startsWith("https://calendar.google.com/calendar/render?")).toBe(true);
      expect(link.rel).toContain("noopener");
      expect(link.target).toBe("_blank");
    }
  });

  it("downloads an .ics when the button is clicked", () => {
    const download = vi.spyOn(fileDownloader, "download").mockImplementation(() => {});
    renderList(container, view(concert()));
    container.querySelector("button.add-to-calendar").click();
    expect(download).toHaveBeenCalledTimes(1);
    const [name, text] = download.mock.calls[0];
    expect(name).toBe("itaca-band-burgos-2027-02-05.ics");
    expect(text.startsWith("BEGIN:VCALENDAR")).toBe(true);
    expect(text).toContain("DTSTART;TZID=Europe/Madrid:20270205T210000");
    expect(text).toContain("Puertas 20:00");
  });

  it("creates and revokes a blob URL in the real downloader", () => {
    URL.createObjectURL = vi.fn(() => "blob:x");
    URL.revokeObjectURL = vi.fn();
    fileDownloader.download("a.ics", "BEGIN:VCALENDAR");
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:x");
  });

  it("treats venue names as plain text", () => {
    renderList(container, view(concert({ venue: '<img src=x onerror="alert(1)">' })));
    expect(container.querySelector("li.concert img")).toBeNull();
  });

  it("does not render the actions when the date is invalid", () => {
    renderList(container, view(concert({ date: "nope" })));
    expect(container.querySelector(".calendar-actions")).toBeNull();
  });

  it("changes language", () => {
    setLanguage("en", { storage: null });
    renderList(container, view(concert()));
    expect(container.querySelector("button.add-to-calendar").textContent).toBe("Apple / Outlook (.ics)");
  });
});
