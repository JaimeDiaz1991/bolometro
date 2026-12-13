// @vitest-environment happy-dom
// BOLO-148 (B): tickets block of the concert page: state and action by kind, sale calendar, where to buy, if it sells out
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import "./helpers/popover-polyfill.js";
import { initI18n, setLanguage } from "../web/src/i18n.js";
import { announcer } from "../web/src/filter-bar.js";
import { pendingRows, unregisterAll } from "../web/src/sale-clock.js";
import { renderConcertCard } from "../web/src/render.js";
import { isConcertPast, renderIfSoldOut, renderSaleTimeline, renderTicketsBlock, renderWhereToBuy, saleMeta, timelineSteps } from "../web/src/ticket-block.js";
import { stateOf } from "../web/src/sale-view.js";
import { madridToUtcMs } from "../web/src/shared/dates.ts";
import { trackTicketClick } from "../web/src/analytics.js";

vi.mock("../web/src/analytics.js", async (original) => ({ ...(await original()), trackTicketClick: vi.fn() }));

const NOW = new Date(madridToUtcMs("2026-12-10", "12:00"));
const SELLER = "https://tickets.example/x";
const base = { slug: "g-madrid", artist: "Grupo", bandSlug: "g", city: "Madrid", venue: "Sala", date: "2027-06-01", fullDate: "1 jun 2027", ticketUrl: SELLER, status: null };
const withSale = (sale, extra = {}) => ({ ...base, sale, ...extra });
const render = (c, now = NOW) => renderTicketsBlock(c, { now });
const links = (node) => [...node.querySelectorAll("a")].map((a) => a.getAttribute("href"));

beforeAll(async () => {
  await initI18n("es");
});
beforeEach(async () => {
  await setLanguage("es", { storage: null });
  document.body.replaceChildren();
});

// [kind, concert, text of the state, text of the main action or null]
const KINDS = [
  ["cancelled", { ...base, status: "cancelled" }, "Cancelado", null],
  ["postponed", { ...base, status: "postponed" }, "Aplazado", null],
  ["back_on_sale", { ...base, history: [{ on: "2026-12-09", change: "status", from: "sold_out", to: null }] }, "Vuelven a salir entradas", "Entradas"],
  ["sold_out", { ...base, status: "sold_out" }, "Agotado", "Entradas agotadas"],
  ["presale_open", withSale({ presales: [{ starts_at: "2026-12-10T10:00", ends_at: "2026-12-11T10:00", url: "https://pre.example/p" }] }), "Preventa abierta hasta", "Preventa"],
  ["registration_open", withSale({ presales: [{ starts_at: "2027-01-10T10:00", registration_ends_at: "2026-12-12T22:00", registration_url: "https://r.example/i" }] }), "Inscr\u00edbete", "Inscribirme"],
  ["on_sale_soon", withSale({ on_sale_at: "2026-12-11T10:00" }), "A la venta ma\u00f1ana a las 10:00", "Av\u00edsame"],
  ["limited", { ...base, ticketCheck: { state: "ok", availability: "limited", checked_on: "2026-12-09" } }, "\u00daltimas entradas", "Entradas"],
  ["on_sale", base, "Entradas a la venta", "Entradas"],
  ["free", { ...base, status: "free" }, "Gratis", "Entradas"],
  ["door_only", { ...base, ticketUrl: null, ticketNote: "door_only" }, "taquilla", null],
  ["unknown", { ...base, ticketUrl: null }, "Venta sin confirmar", null],
];

describe("tickets block by kind", () => {
  it.each(KINDS)("%s", (kind, concert, stateText, actionText) => {
    expect(stateOf(concert, NOW).kind).toBe(kind);
    const block = render(concert);
    expect(block.querySelector("h2").textContent).toBe("Entradas");
    expect(block.getAttribute("aria-labelledby")).toBe(block.querySelector("h2").id);
    expect(block.querySelector(".sale-state").textContent).toContain(stateText);
    const action = block.querySelector(".sale-main > *");
    if (actionText === null) expect(action).toBeNull();
    else {
      expect(action.textContent).toBe(actionText);
      expect(action.classList.contains("sale-large")).toBe(true);
      const name = action.getAttribute("aria-label");
      if (name) {
        expect(name.startsWith(actionText)).toBe(true); // WCAG 2.5.3
        for (const part of ["Grupo", "Sala, Madrid", "1 jun 2027"]) expect(name).toContain(part);
      }
    }
    expect(block.querySelector("[aria-live], [style]")).toBeNull(); // the state is not a live region; no inline style
    expect(block.querySelectorAll("[aria-current]").length).toBeLessThanOrEqual(1);
  });

  it("a cancelled or postponed concert has no action, calendar or purchase info", () => {
    for (const status of ["cancelled", "postponed"]) {
      const block = render(withSale({ channels: [{ kind: "ticketer", name: "X", url: "https://x.example/" }] }, { status }));
      expect(block.querySelectorAll("a, button")).toHaveLength(0);
    }
  });

  it("the main action keeps trackTicketClick (a.tickets with the seller link)", () => {
    const action = render(base).querySelector("a.tickets");
    expect(action.getAttribute("href")).toBe(SELLER);
    expect(action.getAttribute("rel")).toBe("noopener noreferrer");
    expect(action.getAttribute("target")).toBe("_blank");
  });

  it("price with fees note, limit, price may vary and checked date", () => {
    const priceNode = document.createElement("span");
    priceNode.textContent = "Desde 30 \u20ac \u00b7 + 3 \u20ac gastos";
    const concert = withSale({ limitPerPerson: 4, priceMayVary: true, checkedOn: "2026-12-09" });
    const block = renderTicketsBlock(concert, { now: NOW, priceNode });
    expect(block.querySelector(".sale-price").textContent).toContain("gastos");
    const meta = [...block.querySelectorAll(".sale-meta li")].map((li) => li.textContent);
    expect(meta[0]).toBe("M\u00e1x. 4 por persona");
    expect(meta[1]).toBe("El precio puede cambiar seg\u00fan la demanda");
    expect(meta[2]).toMatch(/^Comprobado el .*9 dic/);
    expect(saleMeta({ ...base, checkedOn: "2026-12-01" }, stateOf(base, NOW)).map((m) => m.cls)).toEqual(["sale-checked"]);
    expect(saleMeta(base, stateOf(base, NOW))).toEqual([]);
  });

  it("in English", async () => {
    await setLanguage("en", { storage: null });
    const block = render(withSale({ on_sale_at: "2026-12-11T10:00", channels: [{ kind: "ticketer", name: "Seller", url: "https://s.example/" }] }));
    expect(block.querySelector("h2").textContent).toBe("Tickets");
    expect(block.querySelector(".sale-main").textContent).toBe("Remind me");
    expect(block.querySelector(".sale-where h3").textContent).toBe("Where to buy (official)");
    expect(block.querySelector(".sale-official-only").textContent).toMatch(/^Official sellers only/);
  });
});

describe("sale calendar", () => {
  const sale = {
    onSaleAt: "2026-12-20T10:00",
    presales: [
      { name: "Fan club", kind: "fan_club", startsAt: "2026-12-15T10:00", registrationEndsAt: "2026-12-12T22:00", registrationUrl: "https://r.example/i", url: "https://pre.example/p" },
    ],
  };
  const concert = withSale(sale, { announcedOn: "2026-12-01" });

  it("order, a single aria-current on the next step and https links", () => {
    const list = renderSaleTimeline(concert, stateOf(concert, NOW), NOW);
    const steps = [...list.querySelectorAll("li")];
    expect(steps.map((li) => li.querySelector(".sale-step-name, .sale-step-link").textContent)).toEqual([
      "Anunciado", "Inscripci\u00f3n", "Preventa Fan club (club de fans)", "Venta general", "Concierto",
    ]);
    const current = list.querySelectorAll("[aria-current]");
    expect(current).toHaveLength(1);
    expect(current[0].getAttribute("aria-current")).toBe("step");
    expect(current[0]).toBe(steps[1]);
    expect(links(list).every((href) => href.startsWith("https://"))).toBe(true);
    expect(links(list)).toEqual(["https://r.example/i", "https://pre.example/p", SELLER]);
  });

  it("an open presale is the current step; past steps are not listed", () => {
    const now = new Date(madridToUtcMs("2026-12-16", "12:00"));
    const list = renderSaleTimeline(concert, stateOf(concert, now), now);
    const names = [...list.querySelectorAll("li")].map((li) => li.firstChild.textContent);
    expect(names).not.toContain("Inscripci\u00f3n");
    expect(list.querySelector("[aria-current]").textContent).toContain("Preventa");
    expect(list.querySelectorAll("[aria-current]")).toHaveLength(1);
    expect(list.querySelector("[aria-current] button")).toBeNull(); // already open: nothing to remind
  });

  it("steps without a url have no link; names start with the visible text and carry band, place and date", () => {
    const plain = withSale({ onSaleAt: "2026-12-20T10:00" }, { ticketUrl: null, ticketNote: "not_on_sale_yet" });
    const list = renderSaleTimeline(plain, stateOf(plain, NOW), NOW);
    expect(list.querySelectorAll("a")).toHaveLength(0);
    const all = renderSaleTimeline(concert, stateOf(concert, NOW), NOW);
    for (const a of all.querySelectorAll("a, button")) {
      const name = a.getAttribute("aria-label");
      expect(name.startsWith(a.textContent)).toBe(true);
      for (const part of ["Grupo", "Madrid", "1 jun 2027"]) expect(name).toContain(part);
    }
    expect(all.querySelectorAll("button")).toHaveLength(3); // inscription, presale and general sale
  });

  it("no calendar when there is only the concert", () => {
    expect(timelineSteps(base, stateOf(base, NOW), NOW)).toEqual([]);
    expect(renderSaleTimeline({ ...base, status: "sold_out" }, stateOf({ ...base, status: "sold_out" }, NOW), NOW)).toBeNull();
  });

  it("each reminder button opens the sheet centered on its milestone", async () => {
    // The click handler reads the real clock: pin it to NOW so no milestone expires.
    vi.useFakeTimers({ toFake: ["Date"], now: NOW });
    const list = renderSaleTimeline(concert, stateOf(concert, NOW), NOW);
    document.body.append(list);
    const buttons = list.querySelectorAll("button");
    buttons[2].click(); // general sale
    await vi.waitFor(() => expect(document.querySelector("dialog.remind-sheet")).not.toBeNull());
    const boxes = [...document.querySelectorAll("dialog.remind-sheet input[type=checkbox]")];
    expect(boxes).toHaveLength(3);
    expect(boxes.map((b) => b.checked)).toEqual([false, false, true]);
    vi.useRealTimers();
  });
});

describe("where to buy", () => {
  const channels = [
    { kind: "ticketer", name: "Ticketera", url: "https://www.ticketera.example/evento" },
    { kind: "venue_web", name: "Web de la Sala", url: "https://sala.example/entradas" },
    { kind: "box_office", name: "Taquilla de la sala", url: null, note: "L-V 17:00-20:00" },
    { kind: "promoter", name: "Promotor", url: "https://promo.example/x" },
  ];

  it("several channels: icon per type, visible type and domain, official note", () => {
    const concert = withSale({ channels });
    const section = renderWhereToBuy(concert, stateOf(concert, NOW));
    expect(section.querySelector("h3").textContent).toBe("D\u00f3nde comprar (oficial)");
    const items = [...section.querySelectorAll(".sale-channel")];
    expect(items).toHaveLength(4);
    for (const li of items) {
      expect(li.querySelector("svg[aria-hidden=true]")).not.toBeNull();
      expect(li.querySelector(".sale-channel-kind").textContent).not.toBe("");
    }
    expect(items[0].querySelector(".sale-channel-host").textContent).toBe("ticketera.example");
    expect(items[0].querySelector("a").getAttribute("aria-label").startsWith("Ticketera")).toBe(true);
    expect(section.querySelector(".sale-official-only").textContent).toBe("Solo vendedores oficiales. Desconf\u00eda de ventas por redes, Bizum o transferencia.");
    expect(section.querySelector("[style]")).toBeNull();
  });

  it("box office without a url is text with its note, not a link", () => {
    const concert = withSale({ channels });
    const li = renderWhereToBuy(concert, stateOf(concert, NOW)).querySelectorAll(".sale-channel")[2];
    expect(li.querySelector("a")).toBeNull();
    expect(li.textContent).toContain("Taquilla de la sala");
    expect(li.textContent).toContain("L-V 17:00-20:00");
  });

  it("only ticketUrl: one line with its domain", () => {
    const section = renderWhereToBuy(base, stateOf(base, NOW));
    expect(section.querySelectorAll(".sale-channel")).toHaveLength(1);
    expect(section.querySelector("a").textContent).toBe("Entradas en tickets.example");
    expect(links(section)).toEqual([SELLER]);
  });

  it("nothing to list: no section; sold out, cancelled and unsafe or broken links are not offered", () => {
    expect(renderWhereToBuy({ ...base, ticketUrl: null }, stateOf({ ...base, ticketUrl: null }, NOW))).toBeNull();
    const sold = withSale({ channels }, { status: "sold_out" });
    expect(renderWhereToBuy(sold, stateOf(sold, NOW))).toBeNull();
    const unsafe = withSale({ channels: [{ kind: "ticketer", name: "Mala", url: "http://mala.example/" }, { kind: "other", name: "JS", url: "javascript:alert(1)" }] }, { ticketUrl: null });
    expect(renderWhereToBuy(unsafe, stateOf(unsafe, NOW))).toBeNull();
    const broken = withSale({ channels: [{ kind: "ticketer", name: "Rota", url: SELLER }, { kind: "venue_web", name: "Buena", url: "https://buena.example/" }] }, { ticketCheck: { state: "broken", source: SELLER }, ticketUrl: null });
    expect(links(renderWhereToBuy(broken, stateOf(broken, NOW)))).toEqual(["https://buena.example/"]);
    const rawBroken = withSale({ channels: [{ kind: "ticketer", name: "Rota", url: SELLER }] }, { ticketCheck: { state: "mismatch" } });
    expect(renderWhereToBuy(rawBroken, stateOf(rawBroken, NOW))).toBeNull();
  });
});

describe("if it sells out", () => {
  const sold = (sale) => ({ ...base, status: "sold_out", sale });

  it("with official resale: named link, follow and fixed tips", () => {
    const concert = sold({ resale: { name: "Ticketera Resale", url: "https://resale.example/o" } });
    const section = renderIfSoldOut(concert, stateOf(concert, NOW));
    expect(section.querySelector("h3").textContent).toBe("Si se agota");
    const resale = section.querySelector("a");
    expect(resale.textContent).toBe("Reventa oficial \u00b7 Ticketera Resale");
    expect(resale.getAttribute("href")).toBe("https://resale.example/o");
    expect(resale.getAttribute("aria-label").startsWith(resale.textContent)).toBe(true);
    expect(section.querySelector("button.sale-follow").textContent).toBe("Seguir a Grupo");
    expect(section.querySelectorAll(".sale-tips li")).toHaveLength(3);
    expect(links(section)).toEqual(["https://resale.example/o"]);
  });

  it("without resale: no link, but follow and tips; limited also shows it; on_sale does not", () => {
    const concert = sold(null);
    const section = renderIfSoldOut(concert, stateOf(concert, NOW));
    expect(section.querySelectorAll("a")).toHaveLength(0);
    expect(section.querySelector(".sale-follow")).not.toBeNull();
    const limited = { ...base, ticketCheck: { state: "ok", availability: "limited", checked_on: "2026-12-09" } };
    expect(renderIfSoldOut(limited, stateOf(limited, NOW))).not.toBeNull();
    expect(renderIfSoldOut(base, stateOf(base, NOW))).toBeNull();
    expect(render(base).querySelector(".sale-soldout")).toBeNull();
  });

  it("an unofficial resale url is never linked", () => {
    const concert = sold({ resale: { url: "http://reventa.example/r" } });
    expect(renderIfSoldOut(concert, stateOf(concert, NOW)).querySelectorAll("a")).toHaveLength(0);
  });

  it("follow adds the band to favorites", () => {
    localStorage.clear();
    const section = renderIfSoldOut(sold(null), stateOf(sold(null), NOW));
    document.body.append(section);
    section.querySelector("button.sale-follow").click();
    expect(section.querySelector(".sale-follow-status").textContent).toBe("Siguiendo a Grupo.");
  });
});

describe("concert page: card, block and clock", () => {
  afterEach(() => {
    unregisterAll();
    vi.useRealTimers();
  });

  it("one tickets block, the card does not repeat the action, and the sold-out kind keeps working", () => {
    const container = document.createElement("div");
    document.body.append(container);
    renderConcertCard(container, { ...base, price: { text: "Desde 18 \u20ac" }, status: null });
    expect(container.querySelectorAll(".tickets-block")).toHaveLength(1);
    expect(container.querySelectorAll("a.tickets")).toHaveLength(1);
    expect(container.querySelectorAll("h2")).toHaveLength(1);
    expect(container.querySelector("li.concert .price-die")).toBeNull(); // the block has the price
    expect(container.querySelector(".tickets-block .price")).not.toBeNull();
    // the block goes right after the card and before the history
    expect(container.children[1].classList.contains("tickets-block")).toBe(true);
  });

  it("repaints by itself at the key time, with one timer and no leaks", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(madridToUtcMs("2026-12-10", "09:00")));
    announcer().textContent = "";
    const container = document.createElement("div");
    document.body.append(container);
    renderConcertCard(container, withSale({ on_sale_at: "2026-12-10T10:00" }));
    expect(container.querySelector(".sale-main").textContent).toBe("Av\u00edsame");
    expect(vi.getTimerCount()).toBe(1);
    vi.advanceTimersByTime(61 * 60 * 1000);
    expect(container.querySelector(".sale-main a.tickets").textContent).toBe("Entradas");
    expect(container.querySelectorAll(".tickets-block")).toHaveLength(1);
    expect(announcer().textContent).toBe("1 concierto cambia de estado de venta");
    expect(pendingRows()).toBe(1);
    renderConcertCard(container, base); // repaint: nothing is left over
    expect(pendingRows()).toBe(1);
    unregisterAll();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("review fixes (delivery B, round 2)", () => {
  afterEach(() => {
    unregisterAll();
    vi.useRealTimers();
  });
  const paint = (c) => {
    const container = document.createElement("div");
    document.body.append(container);
    renderConcertCard(container, c);
    return container;
  };

  it("sold out: says so, has no seller link, offers the fixed tips and no where-to-buy", () => {
    const block = render({ ...base, status: "sold_out" });
    expect(block.querySelector(".sale-state").textContent).toContain("Agotado");
    expect(block.querySelector(".sale-main span.sold-out").textContent).toBe("Entradas agotadas");
    expect(block.querySelector("a.tickets")).toBeNull();
    expect(block.querySelector(".sale-soldout")).not.toBeNull();
    expect(block.querySelector(".sale-where")).toBeNull();
  });

  it("the click on the main action calls trackTicketClick", () => {
    const action = render(base).querySelector("a.tickets");
    action.addEventListener("click", (e) => e.preventDefault());
    action.click();
    expect(trackTicketClick).toHaveBeenCalledTimes(1);
  });

  it("a past concert has no block, is not registered in the clock and the card keeps its sale info", () => {
    const past = { ...base, date: "2026-11-01", ticketUrl: SELLER };
    expect(isConcertPast(past, NOW)).toBe(true);
    expect(isConcertPast({ ...past, date: "2026-12-10" }, NOW)).toBe(false);
    expect(isConcertPast({ ...past, dateEnd: "2026-12-12" }, NOW)).toBe(false);
    const container = paint(past);
    expect(container.querySelector(".tickets-block")).toBeNull();
    expect(pendingRows()).toBe(0);
    expect(container.querySelector("li.concert")).not.toBeNull();
    const old = paint({ ...past, status: "sold_out" });
    expect(old.querySelector(".status-sold_out").classList.contains("visually-hidden")).toBe(false);
  });

  it("on the concert page the card status is visually hidden (kept for readers) and shown in the list", () => {
    for (const status of ["cancelled", "sold_out"]) {
      const container = paint({ ...base, status });
      const label = container.querySelector("li.concert .status");
      expect(label.classList.contains("visually-hidden")).toBe(true);
      expect(label.textContent).not.toBe("");
      expect(container.querySelector(".tickets-block .sale-state").textContent.length).toBeGreaterThan(0);
    }
    const confirmed = paint({ ...base, status: "confirmed" });
    expect(confirmed.querySelector("li.concert .status").classList.contains("visually-hidden")).toBe(false);
  });

  it("cancelled on the concert page: card without sale info, block without action", () => {
    const container = paint({ ...base, status: "cancelled" });
    expect(container.querySelector("li.concert a.tickets, li.concert .price, li.concert .sale-stamp")).toBeNull();
    expect(container.querySelectorAll(".tickets-block a, .tickets-block button")).toHaveLength(0);
    expect(container.querySelector(".tickets-block .sale-state").textContent).toContain("Cancelado");
  });

  it("changing the language with the page open repaints one block in the new language", async () => {
    const container = paint(base);
    expect(container.querySelector("h2").textContent).toBe("Entradas");
    await setLanguage("en", { storage: null });
    renderConcertCard(container, base);
    expect(container.querySelectorAll(".tickets-block")).toHaveLength(1);
    expect(container.querySelector("h2").textContent).toBe("Tickets");
    expect(pendingRows()).toBe(1);
  });

  it("a channel equal to ticketUrl is listed once, even with another slash or tracking query", () => {
    const concert = withSale({ channels: [{ kind: "ticketer", name: "Seller", url: SELLER }] });
    expect(links(renderWhereToBuy(concert, stateOf(concert, NOW)))).toEqual([SELLER]);
    expect(links(render(concert).querySelector(".sale-where"))).toEqual([SELLER]);
  });

  it("a broken link with another slash or ?utm is not offered as a channel", () => {
    for (const url of [`${SELLER}/`, `${SELLER}?utm_source=x`, `${SELLER}/?utm_source=x#top`]) {
      const concert = withSale({ channels: [{ kind: "ticketer", name: "Rota", url }, { kind: "venue_web", name: "Buena", url: "https://buena.example/" }] },
        { ticketCheck: { state: "broken", source: SELLER }, ticketUrl: null });
      expect(links(renderWhereToBuy(concert, stateOf(concert, NOW)))).toEqual(["https://buena.example/"]);
    }
  });

  it("two open presales: the first is the only current step", () => {
    const concert = withSale({ presales: [
      { name: "Uno", starts_at: "2026-12-10T09:00", ends_at: "2026-12-12T10:00" },
      { name: "Dos", starts_at: "2026-12-10T10:00", ends_at: "2026-12-13T10:00" },
    ] });
    const timeline = renderSaleTimeline(concert, stateOf(concert, NOW), NOW);
    expect(timeline.querySelectorAll("[aria-current]")).toHaveLength(1);
    expect(timeline.querySelector("[aria-current]").textContent).toContain("Uno");
  });
});
