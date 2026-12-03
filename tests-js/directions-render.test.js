// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { renderList } from "../web/src/render.js";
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

describe("directions link", () => {
  it("renders a safe external link with an accessible label", () => {
    renderList(container, view(concert()));
    const link = container.querySelector("li.concert a.directions");
    expect(link.getAttribute("href")).toBe("https://www.google.com/maps/search/?api=1&query=Sala%20Hangar%2C%20Burgos");
    expect(link.rel).toBe("noopener noreferrer");
    expect(link.target).toBe("_blank");
    expect(link.textContent).toBe("C\u00f3mo llegar");
    expect(link.getAttribute("aria-label")).toContain("se abre en una pesta\u00f1a nueva");
    expect(link.getAttribute("aria-label")).toContain("Sala Hangar");
  });

  it("changes language", () => {
    setLanguage("en", { storage: null });
    renderList(container, view(concert()));
    const link = container.querySelector("a.directions");
    expect(link.textContent).toBe("Directions");
    expect(link.getAttribute("aria-label")).toContain("opens in a new tab");
  });

  it("is hidden for cancelled and postponed concerts", () => {
    renderList(container, view(concert({ status: "cancelled" }), concert({ status: "postponed" })));
    expect(container.querySelector("a.directions")).toBeNull();
  });

  it("is hidden without venue and city", () => {
    renderList(container, view(concert({ venue: "", city: "" })));
    expect(container.querySelector("a.directions")).toBeNull();
  });

  it("treats the venue as plain text", () => {
    renderList(container, view(concert({ venue: '<img src=x onerror="alert(1)">' })));
    expect(container.querySelector("li.concert img")).toBeNull();
    expect(container.querySelector("a.directions").href).toContain("%3Cimg");
  });
});
