// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { setLanguage } from "../web/src/i18n.js";
import { saleInput, ticketAction, toViewModel } from "../web/src/view.js";
import { stateOf } from "../web/src/sale-view.js";

const DATA = {
  artist: "Itaca Band",
  updated_on: "2026-12-02",
  today: "2026-12-02",
  sources: ["https://example.org/agenda", "http://insegura.org"],
  concerts: [
    { date: "2027-01-15", time: "21:00", city: "Bilbao", venue: "Stage Live",
      ticket_url: "https://entradas.example/x", source: "https://example.org/agenda" },
    { date: "2027-01-16", time: null, city: "Madrid", venue: "Sala Mon",
      ticket_url: "http://entradas.example/y", source: "https://example.org/agenda" },
    { date: "2027-01-17", time: null, city: "Murcia", venue: "GBC",
      ticket_url: "javascript:alert(1)", source: "https://example.org/agenda" },
  ],
};

describe("toViewModel", () => {
  const view = toViewModel(DATA);

  it("has the agreed keys", () => {
    expect(Object.keys(view).sort()).toEqual(["artist", "concerts", "sources", "updated"]);
    expect(Object.keys(view.concerts[0]).sort()).toEqual(["announcedOn", "area", "artist", "band", "bandSlug", "checkedOn", "checkedOnText", "city", "date", "dateConfirmed", "dateEnd", "dateParts", "daysLeft", "daysTo", "doors", "festival", "fullDate", "history", "isNext", "lat", "lon", "notes", "previousVenue", "price",
      "sale", "slug", "source", "sourceHost", "sourceKind", "staleness", "status", "statusLabel", "ticketCheck", "ticketNote", "ticketUrl", "time", "timeInfo", "timePending", "updatedOn", "updatedOnText", "venue", "when"]);
    expect(Object.keys(view.sources[0]).sort()).toEqual(["text", "url"]);
  });

  it("adds the time suffix when there is a time", () => {
    expect(view.concerts[0].when).toMatch(/ · 21:00$/);
    expect(view.concerts[0].timePending).toBe(false);
  });

  it("without time it shows \"Hora por confirmar\" and flags timePending", () => {
    expect(view.concerts[1].when).toMatch(/ · Hora por confirmar$/);
    expect(view.concerts[1].timePending).toBe(true);
  });

  it("with doors and time it adds \"Puertas HH:MM\"", () => {
    const v = toViewModel({ concerts: [{ date: "2027-01-15", time: "21:00", doors: "20:00" }] });
    expect(v.concerts[0].when).toMatch(/ · 21:00 · Puertas 20:00$/);
    expect(v.concerts[0].timePending).toBe(false);
  });

  it("with doors and no time it shows only the doors (no \"Hora por confirmar\")", () => {
    const v = toViewModel({ concerts: [{ date: "2027-01-15", time: null, doors: "20:00" }] });
    expect(v.concerts[0].when).toMatch(/ · Puertas 20:00$/);
    expect(v.concerts[0].when).not.toMatch(/Hora por confirmar/);
    expect(v.concerts[0].timeInfo).toBe("Puertas 20:00");
    expect(v.concerts[0].timePending).toBe(true);
  });

  it("an empty-string time counts as no time", () => {
    const v = toViewModel({ concerts: [{ date: "2027-01-15", time: "" }] });
    expect(v.concerts[0].when).toMatch(/ · Hora por confirmar$/);
    expect(v.concerts[0].timePending).toBe(true);
  });

  it("texts follow the given locale", () => {
    const v = toViewModel({ concerts: [{ date: "2027-01-15", time: null, doors: "20:00" }] }, "en");
    expect(v.concerts[0].when).toMatch(/ · Doors 20:00$/);
    expect(v.concerts[0].when).not.toMatch(/to be confirmed/);
  });

  it("keeps ISO date, city and venue", () => {
    expect(view.concerts[0]).toMatchObject({ date: "2027-01-15", city: "Bilbao", venue: "Stage Live" });
  });

  it("exposes time and ticketUrl (only if https)", () => {
    expect(view.concerts.map((c) => c.time)).toEqual(["21:00", null, null]);
    expect(view.concerts.map((c) => c.ticketUrl)).toEqual(["https://entradas.example/x", null, null]);
  });

  it("sources only https, with text without the https:// prefix", () => {
    expect(view.sources).toEqual([{ url: "https://example.org/agenda", text: "example.org/agenda" }]);
  });

  it("formats the date with the given locale", () => {
    expect(toViewModel(DATA, "en").concerts[0].when).toContain("Jan");
    expect(toViewModel(DATA, "es").concerts[0].when).toContain("ene");
  });

  it("exposes the update date", () => {
    expect(view.updated).toBe("2026-12-02");
  });

  it("tolerates missing sources and an empty list", () => {
    const v = toViewModel({ updated_on: "2026-12-02", concerts: [] });
    expect(v.sources).toEqual([]);
    expect(v.concerts).toEqual([]);
  });
});

describe("next concert", () => {
  const at = (...dates) => ({ concerts: dates.map((date) => ({ date, city: "X", venue: "Y", time: "21:00" })) });

  it("only the first future concert is isNext; past ones are not", () => {
    const v = toViewModel(at("2027-01-01", "2027-02-10", "2027-03-01"), "es", "2027-02-01");
    expect(v.concerts.map((c) => c.isNext)).toEqual([false, true, false]);
  });

  it("picks the minimum future date even if the list is unsorted", () => {
    const v = toViewModel(at("2027-03-01", "2027-02-10"), "es", "2027-02-01");
    expect(v.concerts.map((c) => c.isNext)).toEqual([false, true]);
  });

  it("no future concerts -> none is next", () => {
    const v = toViewModel(at("2027-01-01"), "es", "2027-02-01");
    expect(v.concerts[0].isNext).toBe(false);
    expect(v.concerts[0].daysLeft).toBeNull();
  });

  it("staleness follows the injected today", () => {
    const data = { ...at("2027-03-01"), concerts: [
      { ...at("2027-03-01").concerts[0], checked_on: "2027-01-01" },
      { ...at("2027-03-01").concerts[0], checked_on: "2027-02-01" },
      { ...at("2027-03-01").concerts[0] }] };
    const v = toViewModel(data, "es", "2027-02-10");
    expect(v.concerts.map((c) => c.staleness)).toEqual([{ unit: "week", count: 5 }, null, null]);
  });

  it("daysLeft: 0 today, 29 present, 30 and more null", () => {
    expect(toViewModel(at("2027-02-01"), "es", "2027-02-01").concerts[0].daysLeft).toBe(0);
    expect(toViewModel(at("2027-03-02"), "es", "2027-02-01").concerts[0].daysLeft).toBe(29);
    expect(toViewModel(at("2027-03-03"), "es", "2027-02-01").concerts[0].daysLeft).toBeNull();
    expect(toViewModel(at("2027-06-03"), "es", "2027-02-01").concerts[0].daysLeft).toBeNull();
  });

  it("daysLeft is null for concerts that are not next", () => {
    const v = toViewModel(at("2027-02-02", "2027-02-03"), "es", "2027-02-01");
    expect(v.concerts[1].daysLeft).toBeNull();
  });

  it("dateParts and timeInfo follow the locale", () => {
    const c = { date: "2027-01-15", time: null, doors: "20:00", city: "X", venue: "Y" };
    const es = toViewModel({ concerts: [c] }, "es", "2027-01-01").concerts[0];
    const en = toViewModel({ concerts: [c] }, "en", "2027-01-01").concerts[0];
    expect(es.dateParts.month).toBe("ene");
    expect(en.dateParts.month).toBe("Jan");
    expect(es.timeInfo).toBe("Puertas 20:00");
    expect(en.timeInfo).toBe("Doors 20:00");
  });
});

describe("concert state in the view model", () => {
  const base = { time: null, city: "Bilbao", venue: "Sala", ticket_url: "https://t.example/x", source: "https://example.org/a" };
  const build = (concerts, locale = "es") => {
    setLanguage(locale, { storage: null });
    return toViewModel({ artist: "X", updated_on: "2026-12-02", sources: [], concerts }, locale, "2026-12-02");
  };

  it("status and statusLabel in es and en; unknown or missing -> null", () => {
    const es = build([
      { ...base, date: "2027-01-01", status: "sold_out" }, { ...base, date: "2027-01-02", status: "cancelled" },
      { ...base, date: "2027-01-03", status: "postponed" }, { ...base, date: "2027-01-04", status: "free" },
      { ...base, date: "2027-01-05", status: "raro" }, { ...base, date: "2027-01-06" }]);
    expect(es.concerts.map((c) => c.status)).toEqual(["sold_out", "cancelled", "postponed", "free", null, null]);
    expect(es.concerts.map((c) => c.statusLabel)).toEqual(["Agotado", "Cancelado", "Aplazado", "Gratis", null, null]);
    const en = build([{ ...base, date: "2027-01-01", status: "sold_out" }], "en");
    expect(en.concerts[0].statusLabel).toBe("Sold out");
    setLanguage("es", { storage: null });
  });

  it("cancelled and postponed concerts are never the next one", () => {
    const view = build([{ ...base, date: "2027-01-01", status: "cancelled" }, { ...base, date: "2027-01-02", status: "postponed" },
      { ...base, date: "2027-01-03", status: "sold_out" }, { ...base, date: "2027-01-04" }]);
    expect(view.concerts.map((c) => c.isNext)).toEqual([false, false, true, false]);
  });
});

describe("ticketAction", () => {
  const url = "https://t.example/x";
  it("buy without status or with free", () => {
    expect(ticketAction({ status: null, ticketUrl: url })).toEqual({ kind: "buy", url });
    expect(ticketAction({ ticketUrl: url })).toEqual({ kind: "buy", url });
    expect(ticketAction({ status: "free", ticketUrl: url })).toEqual({ kind: "buy", url });
  });
  it("soldOut keeps the url", () => {
    expect(ticketAction({ status: "sold_out", ticketUrl: url })).toEqual({ kind: "soldOut", url });
  });
  it("nothing for cancelled/postponed or without a valid https url", () => {
    expect(ticketAction({ status: "cancelled", ticketUrl: url })).toBeNull();
    expect(ticketAction({ status: "postponed", ticketUrl: url })).toBeNull();
    expect(ticketAction({ status: "sold_out", ticketUrl: null })).toBeNull();
    expect(ticketAction({ status: null, ticketUrl: "http://x" })).toBeNull();
  });
});

describe("toViewModel: price", () => {
  const PRICE = { min: 18, max: 25, currency: "EUR", fees_included: false, door_min: null,
    source: "https://entradas.example/x", checked_on: "2026-12-03" };
  const one = (extra) => toViewModel({ artist: "A", concerts: [
    { date: "2027-01-15", time: "21:00", city: "Bilbao", venue: "S", ticket_url: null, ...extra },
  ] }, "en", "2026-12-03").concerts[0];

  it("is localized in the view model", () => {
    setLanguage("en", { storage: null });
    const { price } = one({ price: PRICE });
    expect(price.text.replace(/\s/g, " ")).toBe("\u20ac18 \u2013 \u20ac25");
    expect(price.feesText).toBe("+ booking fees");
  });

  it("is null without price or with an invalid one", () => {
    expect(one({}).price).toBeNull();
    expect(one({ price: null }).price).toBeNull();
  });

  it("is omitted for free, cancelled and postponed concerts", () => {
    for (const status of ["free", "cancelled", "postponed"]) expect(one({ status, price: PRICE }).price).toBeNull();
    expect(one({ status: "sold_out", price: PRICE }).price).not.toBeNull();
  });
});

describe("artist per concert", () => {
  it("uses concert.band.name over the global artist (several bands on home)", () => {
    const base = { time: null, city: "X", venue: "V", ticket_url: null, source: "https://e.org", checked_on: "2026-12-02" };
    const vm = toViewModel({ artist: null, concerts: [
      { ...base, date: "2027-01-01", band: { slug: "a", name: "Band A" } },
      { ...base, date: "2027-01-02", band: { slug: "b", name: "Band B" } },
    ] }, "en", "2026-12-03");
    expect(vm.concerts.map((c) => c.artist)).toEqual(["Band A", "Band B"]);
  });
});

describe("notes", () => {
  it("passes notes through, null when absent", () => {
    const vm = toViewModel({ ...DATA, concerts: [{ ...DATA.concerts[0], notes: "Aviso" }, DATA.concerts[1]] });
    expect(vm.concerts.map((c) => c.notes)).toEqual(["Aviso", null]);
  });
});

describe("bandSlug", () => {
  it("is carried to each concert", () => {
    const vm = toViewModel({ concerts: [{ date: "2027-01-01", city: "X", venue: "Y", band: { slug: "a", name: "A" } }] }, "es", "2026-12-01");
    expect(vm.concerts[0].bandSlug).toBe("a");
  });
});

describe("BOLO-75: new states and history in the view model", () => {
  const base = { time: null, city: "Bilbao", venue: "Sala Nueva", ticket_url: "https://t.example/x", source: "https://example.org/a", checked_on: "2026-11-20" };
  const build = (concerts, locale = "es") => {
    setLanguage(locale, { storage: null });
    return toViewModel({ artist: "X", updated_on: "2026-12-02", sources: [], concerts }, locale, "2026-12-02").concerts;
  };

  it("labels of confirmed and venue_changed (es and en)", () => {
    const list = build([{ ...base, date: "2027-01-01", status: "confirmed" }, { ...base, date: "2027-01-02", status: "venue_changed", previous_venue: "Sala Vieja" }]);
    expect(list.map((c) => c.statusLabel)).toEqual(["Confirmado", "Cambio de sala"]);
    expect(list[1].previousVenue).toBe("Sala Vieja");
    expect(build([{ ...base, date: "2027-01-02", status: "venue_changed" }], "en")[0].statusLabel).toBe("Venue changed");
    setLanguage("es", { storage: null });
  });

  it("venue_changed and confirmed can be the next concert and keep the tickets link", () => {
    const list = build([{ ...base, date: "2027-01-01", status: "venue_changed" }, { ...base, date: "2027-01-02", status: "confirmed" }]);
    expect(list[0].isNext).toBe(true);
    expect(list.every((c) => ticketAction(c)?.kind === "buy")).toBe(true);
  });

  it("previousVenue only with venue_changed", () => {
    expect(build([{ ...base, date: "2027-01-01", previous_venue: "Sala Vieja" }])[0].previousVenue).toBeNull();
  });

  it("updatedOn: latest history entry, else checked_on; history is passed through", () => {
    const entry = { on: "2026-12-01", change: "venue", from: "A", to: "B" };
    const [withHistory, without] = build([{ ...base, date: "2027-01-01", history: [entry] }, { ...base, date: "2027-01-02" }]);
    expect(withHistory.updatedOn).toBe("2026-12-01");
    expect(withHistory.history).toEqual([entry]);
    expect(without.updatedOn).toBe("2026-11-20");
    expect(without.history).toEqual([]);
  });

  it("provenance: source only if https, host, kind and check date", () => {
    const [ok, bad, none] = build([
      { ...base, date: "2027-01-01", source: "https://www.laganzua.net/x" },
      { ...base, date: "2027-01-02", source: "http://laganzua.net/x" },
      { ...base, date: "2027-01-03", source: undefined, checked_on: undefined },
    ]);
    expect([ok.source, ok.sourceHost, ok.sourceKind, ok.checkedOn]).toEqual(["https://www.laganzua.net/x", "laganzua.net", "aggregator", "2026-11-20"]);
    expect(ok.checkedOnText).toBeTruthy();
    expect([bad.source, bad.sourceHost, bad.sourceKind]).toEqual([null, null, null]);
    expect([none.checkedOn, none.checkedOnText]).toEqual([null, null]);
  });
});

describe("BOLO-148: fields for saleState", () => {
  const raw = {
    date: "2027-06-01", city: "Madrid", venue: "Sala", slug: "x", band: { name: "Grupo X", slug: "grupo-x" }, announced_on: "2026-12-05",
    ticket_url: "https://t.example/x", ticket_check: { state: "ok", availability: "limited", checked_on: "2026-12-09" }, ticket_note: "free",
  };
  const [c] = toViewModel({ concerts: [raw] }).concerts;

  it("the band, announcedOn, ticketCheck (object) and ticketNote reach the view", () => {
    expect(c.band).toEqual({ name: "Grupo X", slug: "grupo-x" });
    expect(c.announcedOn).toBe("2026-12-05");
    expect(c.ticketCheck.availability).toBe("limited");
    expect(c.ticketNote).toBe("free");
    expect(toViewModel({ concerts: [{ date: "2027-06-01" }] }).concerts[0]).toMatchObject({ band: null, announcedOn: null, ticketCheck: null, ticketNote: null });
  });
  it("saleInput gives saleState what it reads", () => {
    expect(saleInput(c)).toMatchObject({ slug: "x", ticket_url: "https://t.example/x", announced_on: "2026-12-05", band: { slug: "grupo-x" }, ticket_check: { state: "ok" } });
  });
  it("a link that the check found broken or mismatching is not offered", () => {
    for (const state of ["broken", "mismatch"]) {
      const [bad] = toViewModel({ concerts: [{ ...raw, ticket_check: { state } }] }).concerts;
      expect(bad.ticketUrl).toBeNull();
      expect(ticketAction(bad)).toBeNull();
      expect(stateOf(bad, new Date("2026-12-10T10:00:00Z")).buyUrl).toBeNull();
    }
  });
});
