// @vitest-environment happy-dom
// BOLO-152: /entradas (router, head, view, Worker and sitemap).
import { describe, expect, it } from "vitest";
import { parseRoute } from "../web/src/router.js";
import { pathOf, alternatesOf } from "../web/src/head.js";
import { paintTickets } from "../web/src/tickets-view.js";
import { madridToUtcMs } from "../web/src/shared/dates.ts";
import { pageMeta, buildSitemap } from "../worker/seo.js";
import { handle } from "../worker/index.js";

describe("route", () => {
  it("/entradas and /en/entradas are tickets", () => {
    expect(parseRoute("/entradas")).toEqual({ name: "tickets" });
    expect(parseRoute("/en/entradas/")).toEqual({ name: "tickets" });
    expect(pathOf({ name: "tickets" })).toBe("/entradas");
    expect(alternatesOf({ name: "tickets" }).map((a) => a.hreflang)).toEqual(["es", "en", "x-default"]);
  });
});

describe("view", () => {
  const NOW = new Date(madridToUtcMs("2026-12-08", "12:00"));
  it("empty message with no sales and the strip without the see-all link otherwise", () => {
    const box = document.createElement("div");
    paintTickets(box, [], { now: NOW });
    expect(box.querySelector("#tickets-empty").textContent).toBe("Sin ventas pr\u00f3ximas.");
    const c = { slug: "a", bandSlug: "a", artist: "A", date: "2027-06-01", city: "Madrid", ticketUrl: "https://t.example/e", sale: { on_sale_at: "2026-12-10T10:00" } };
    paintTickets(box, [c], { now: NOW });
    expect(box.querySelector(".ticket-strip")).not.toBeNull();
    expect(box.querySelector(".strip-all")).toBeNull();
  });
});

describe("worker", () => {
  it("meta is indexable with canonical and hreflang; English too; sitemap lists it", () => {
    const es = pageMeta({ route: "tickets", lang: "es" });
    expect(es.url).toMatch(/\/entradas$/);
    expect(es.noindex).toBeUndefined();
    expect(es.alternates).toHaveLength(3);
    const en = pageMeta({ route: "tickets", lang: "en" });
    expect(en.url).toMatch(/\/en\/entradas$/);
    expect(en.title).toContain("Tickets");
    const xml = buildSitemap({ bands: [], styles: [] });
    expect(xml).toContain("/entradas</loc>");
    expect(xml).toContain("/en/entradas</loc>");
  });

  it("serves index.html with the metas on /entradas and /en/entradas", async () => {
    const html = '<!DOCTYPE html><html lang="es"><head><title>x</title><link rel="canonical" href="https://x/"></head><body></body></html>';
    const env = { ASSETS: { fetch: async () => new Response(html, { headers: { "content-type": "text/html" } }) } };
    for (const [path, canonical] of [["/entradas", "/entradas"], ["/en/entradas", "/en/entradas"]]) {
      const res = await handle(new Request(`https://bolometro.test${path}`), env);
      expect(res.status).toBe(200);
      const body = await res.text();
      expect(body).toContain(`${canonical}"`);
      expect(body).not.toContain("noindex");
    }
  });
});
