import { describe, expect, it } from "vitest";
import { reminderMilestones, milestoneTitle } from "../web/src/reminders.js";
import { buildReminderIcs, googleReminderUrl } from "../web/src/ics.js";

const NOW = new Date("2026-12-01T10:00:00Z");
const concert = (sale, extra = {}) => ({ date: "2027-06-10", time: "21:00", city: "Vigo", status: null, sale, ...extra });
const full = {
  onSaleAt: "2026-12-20T10:00",
  limitPerPerson: 4,
  presales: [{ name: "Fans", startsAt: "2026-12-15T10:00", registrationEndsAt: "2026-12-10T23:00", registrationUrl: "https://r.example/x", limitPerPerson: 2 }],
};
import es from "../web/src/locales/es.json";
const ES = es;
const t = (key, p) => ES[key].replace(/\{\{(\w+)\}\}/g, (_, k) => p[k] ?? "");
const ctx = { artist: "Los Uno", city: "Vigo", t };

describe("reminderMilestones", () => {
  it("returns registration, presale and sale in order with titles and limits", () => {
    const m = reminderMilestones(concert(full), NOW, ctx);
    expect(m.map((x) => x.id)).toEqual(["inscripcion-1", "preventa-1", "venta"]);
    expect(m[0].title).toBe("Entradas: Los Uno, Vigo (inscripci\u00f3n preventa)");
    expect(m[1].title).toBe("Entradas: Los Uno, Vigo (preventa Fans)");
    expect(m[2].title).toBe("Entradas: Los Uno, Vigo (venta general)");
    expect(m[1].limit).toBe(2);
    expect(m[0].alarms).toEqual(["EVE20", "-PT15M"]);
    expect(m[2].alarms).toEqual(["EVE20", "-PT15M"]);
  });
  it("only future milestones", () => {
    const later = new Date("2026-12-16T10:00:00Z");
    expect(reminderMilestones(concert(full), later, ctx).map((x) => x.kind)).toEqual(["on_sale"]);
  });
  it("no sale data: empty list", () => {
    expect(reminderMilestones(concert(null), NOW, ctx)).toEqual([]);
    expect(reminderMilestones(concert(full, { status: "cancelled" }), NOW, ctx)).toEqual([]);
  });
  it("unnamed presale", () => {
    expect(milestoneTitle({ kind: "presale", name: null }, ctx)).toBe("Entradas: Los Uno, Vigo (preventa)");
  });
});

describe("reminder ics", () => {
  const m = reminderMilestones(concert(full), NOW, { ...ctx, artist: "Los, Uno; \\" });
  const ics = () => buildReminderIcs(m, { artist: "Los Uno", slug: "los-uno-vigo", now: NOW, limitText: (n) => `Limit ${n}` });
  it("Madrid DTSTART, 15 minutes and VALARM per kind", () => {
    const text = ics();
    expect(text).toContain("DTSTART;TZID=Europe/Madrid:20261210T230000");
    expect(text).toContain("DTEND;TZID=Europe/Madrid:20261210T231500");
    // The day before at 20:00 Madrid (CET = 19:00Z) for the registration closing on the 10th
    expect(text.match(/TRIGGER;VALUE=DATE-TIME:/g)).toHaveLength(3);
    expect(text).toContain("TRIGGER;VALUE=DATE-TIME:20261209T190000Z");
    expect(text.match(/TRIGGER:-PT15M/g)).toHaveLength(3);
    expect(text).toContain("UID:los-uno-vigo-inscripcion-1@bolometro");
    expect(text).toContain("UID:los-uno-vigo-venta@bolometro");
  });
  it("stable UID, escaping and folding at 75 octets", () => {
    expect(ics()).toBe(ics());
    const text = ics().replace(/\r\n /g, "");
    expect(text).toContain("Los\\, Uno\\; \\\\");
    expect(text.split("\r\n").every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
  });
  it("description with link and limit; one Google link per milestone", () => {
    const text = ics().replace(/\r\n /g, "");
    expect(text).toContain("https://r.example/x\\nLimit 2");
    const url = new URL(googleReminderUrl(m[0]));
    expect(url.searchParams.get("ctz")).toBe("Europe/Madrid");
    expect(url.searchParams.get("dates")).toBe("20261210T230000/20261210T231500");
  });
});
