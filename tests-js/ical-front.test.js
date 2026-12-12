// @vitest-environment happy-dom
// Calendar subscription links (BOLO-77).
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { bandFeedUrl, favoritesFeedUrl, MAX_FEED_SLUGS, salesFeedUrl } from "../web/src/shared/ical.js";
import { setLanguage } from "../web/src/i18n.js";
import { renderBandCard } from "../web/src/render.js";
import { renderSalesSubscribe, renderSubscribe } from "../web/src/subscribe.js";

const es = JSON.parse(readFileSync("web/src/locales/es.json", "utf-8"));
const en = JSON.parse(readFileSync("web/src/locales/en.json", "utf-8"));
const ORIGIN = "https://bolometro.agentes-lab.workers.dev";

describe("URLs", () => {
  it("grupo y favoritos", () => {
    expect(bandFeedUrl("los-uno")).toBe(`webcal://bolometro.agentes-lab.workers.dev/ical/bands/los-uno.ics`);
    expect(bandFeedUrl("los-uno", { https: true })).toBe(`${ORIGIN}/ical/bands/los-uno.ics`);
    expect(favoritesFeedUrl(["a", "b"], { https: true })).toBe(`${ORIGIN}/ical/favorites.ics?g=a,b`);
    expect(favoritesFeedUrl([])).toBeNull();
  });
  it("recorta a 100", () => {
    const slugs = Array.from({ length: 150 }, (_, i) => `b${i}`);
    expect(favoritesFeedUrl(slugs, { https: true }).split("=")[1].split(",")).toHaveLength(MAX_FEED_SLUGS);
  });
});

describe("renderSubscribe", () => {
  beforeEach(() => setLanguage("es"));
  it("webcal link with accessible name and copy button", () => {
    const node = renderSubscribe({ webcal: "webcal://x/ical/bands/a.ics", https: "https://x/ical/bands/a.ics", name: "Los Uno" });
    const a = node.querySelector("a.subscribe-link");
    expect(a.getAttribute("href")).toBe("webcal://x/ical/bands/a.ics");
    expect(a.textContent).toBe(es.subscribeLabel);
    expect(a.getAttribute("aria-label").startsWith(es.subscribeLabel)).toBe(true);
    expect(a.getAttribute("aria-label")).toContain("Los Uno");
    expect(node.querySelector("button.subscribe-copy")).not.toBeNull();
  });
  it("EN", () => {
    setLanguage("en");
    const node = renderSubscribe({ webcal: "webcal://x/a.ics", https: "https://x/a.ics", name: "N" });
    expect(node.querySelector("a").textContent).toBe(en.subscribeLabel);
  });
  it("la ficha del grupo lo incluye", () => {
    const card = renderBandCard({ slug: "los-uno", name: "Los Uno", styles: { primary: "rock" } }, []);
    expect(card.querySelector("a.subscribe-link").getAttribute("href")).toBe("webcal://bolometro.agentes-lab.workers.dev/ical/bands/los-uno.ics");
  });
});

describe("sales calendar (BOLO-186)", () => {
  beforeEach(() => setLanguage("es"));
  it("salesFeedUrl", () => {
    expect(salesFeedUrl()).toBe("webcal://bolometro.agentes-lab.workers.dev/ical/entradas.ics");
    expect(salesFeedUrl({ city: "Orense", https: true })).toBe(`${ORIGIN}/ical/entradas.ics?city=Orense`);
    const slugs = Array.from({ length: 150 }, (_, i) => `b${i}`);
    expect(salesFeedUrl({ slugs, https: true }).split("g=")[1].split(",")).toHaveLength(MAX_FEED_SLUGS);
  });
  it("renderSalesSubscribe: webcal and Google links follow the city", () => {
    const node = renderSalesSubscribe({ cities: ["Vigo", "Madrid", "Vigo"] });
    const link = node.querySelector("a.subscribe-link");
    expect(link.getAttribute("href")).toBe("webcal://bolometro.agentes-lab.workers.dev/ical/entradas.ics");
    const google = () => node.querySelector("a.subscribe-copy").getAttribute("href");
    expect(google()).toContain("https://calendar.google.com/calendar/r?cid=");
    const select = node.querySelector("select");
    expect(select.getAttribute("aria-label")).toBe(es.salesSubscribeCity);
    expect([...select.options].map((o) => o.value)).toEqual(["", "Madrid", "Vigo"]);
    select.value = "Vigo";
    select.dispatchEvent(new Event("change"));
    expect(link.getAttribute("href")).toContain("?city=Vigo");
    expect(decodeURIComponent(google())).toContain("entradas.ics?city=Vigo");
  });
});
