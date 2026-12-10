// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import "./helpers/popover-polyfill.js";
import { initI18n } from "../web/src/i18n.js";
import { fileDownloader } from "../web/src/render.js";
import { openReminderSheet } from "../web/src/reminder-sheet.js";
import { remindButton } from "../web/src/render.js";
import { favorites } from "../web/src/favorites.js";

const NOW = new Date("2026-12-01T10:00:00Z");
const concert = (sale) => ({ date: "2027-06-10", time: "21:00", city: "Vigo", artist: "Los Uno", bandSlug: "los-uno", slug: "los-uno-vigo-2027-06-10", status: null, sale });
const sale = {
  onSaleAt: "2099-12-20T10:00", limitPerPerson: 4,
  channels: [{ name: "Ticketmaster", url: "https://tm.example/x" }],
  presales: [{ startsAt: "2099-12-15T10:00", registrationEndsAt: "2099-12-10T23:00" }],
};

beforeEach(async () => {
  await initI18n("es");
  document.body.replaceChildren();
  localStorage.clear();
});

describe("remind sheet", () => {
  it("no milestones: no button and no sheet", () => {
    expect(remindButton({ ...concert(null) }, "a")).toBeNull();
    expect(openReminderSheet(concert(null), NOW)).toBeNull();
  });
  it("future milestones: button whose accessible name starts with the visible text", () => {
    const button = remindButton({ ...concert(sale), date: "2100-06-10" }, "a");
    expect(button.textContent).toBe("Av\u00edsame");
    expect(button.getAttribute("aria-label").startsWith("Av\u00edsame")).toBe(true);
  });
  it("boxes checked by default and unchecking removes the milestone from the .ics", () => {
    const spy = vi.spyOn(fileDownloader, "download").mockImplementation(() => {});
    const dialog = openReminderSheet(concert(sale), new Date("2026-12-01T10:00:00Z"));
    const boxes = [...dialog.querySelectorAll("input[type=checkbox]")];
    expect(boxes).toHaveLength(3);
    expect(boxes.every((b) => b.checked)).toBe(true);
    boxes[0].checked = false;
    boxes[0].dispatchEvent(new Event("change"));
    dialog.querySelector(".remind-ics").click();
    const text = spy.mock.calls[0][1];
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(dialog.querySelectorAll(".remind-google a")).toHaveLength(2);
  });
  it("Follow adds the favorite and the guide has 6 points with seller and limit", () => {
    const dialog = openReminderSheet(concert(sale), NOW);
    dialog.querySelector(".remind-follow").click();
    expect(favorites.list()).toContain("los-uno");
    const items = dialog.querySelectorAll(".sale-prep li");
    expect(items).toHaveLength(6);
    expect(dialog.querySelector(".sale-prep").textContent).toContain("Ticketmaster");
    expect(dialog.querySelector(".sale-prep").textContent).toContain("m\u00e1ximo 4");
  });
  it("Close closes the sheet", () => {
    const dialog = openReminderSheet(concert(sale), NOW);
    expect(dialog.hasAttribute("open")).toBe(true);
    dialog.querySelector("[data-sheet-close]").click();
    expect(dialog.hasAttribute("open")).toBe(false);
  });
});
