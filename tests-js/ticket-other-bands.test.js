// @vitest-environment happy-dom
// BOLO-38: el enlace de compra y el precio no son cosa solo de Itaca Band.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { handle } from "../worker/index.js";
import { createRepository, defaultRepository } from "../worker/repository.js";
import { toViewModel } from "../web/src/view.js";
import { renderList } from "../web/src/render.js";
import { setLanguage } from "../web/src/i18n.js";

const BASE = "https://bolometro.example";
const NOW = new Date("2026-12-03T10:00:00Z");
const env = () => ({ ASSETS: { fetch: vi.fn(async () => new Response("asset")) } });
const api = async (repository, path) => (await handle(new Request(BASE + path), env(), { now: NOW, repository })).json();

describe("grupos reales distintos de itaca-band", () => {
  it.each(["lagwagon", "talco"])("/api/concerts?band=%s devuelve ticket_url https", async (band) => {
    const { concerts } = await api(defaultRepository, `/api/concerts?band=${band}`);
    expect(concerts.length).toBeGreaterThan(0);
    for (const c of concerts) expect(c.ticket_url).toMatch(/^https:\/\//);
  });
});

describe("fixture con precio en otro grupo", () => {
  const price = { min: 30, max: 35, currency: "EUR", fees_included: false, door_min: null,
    source: "https://tickets.example/p", checked_on: "2026-12-03" };
  const concert = (extra) => ({ date: "2027-02-01", time: null, doors: null, city: "Madrid", venue: "Sala",
    ticket_url: "https://tickets.example/x", source: "https://s.example", checked_on: "2026-12-03", ...extra });
  const repository = createRepository({
    styles: [{ slug: "punk", parent: null }],
    bands: [{ slug: "otro", name: "Otro", styles: { primary: "punk" }, updated_on: "2026-12-03", sources: [],
      concerts: [concert({ price }), concert({ date: "2027-02-02", ticket_url: null })] }],
  });

  beforeEach(() => setLanguage("es", { storage: null }));

  it("la API devuelve ticket_url y price del grupo", async () => {
    const { concerts } = await api(repository, "/api/concerts?band=otro");
    expect(concerts[0].ticket_url).toBe("https://tickets.example/x");
    expect(concerts[0].price.min).toBe(30);
    expect(concerts[1].ticket_url).toBeNull();
    expect(concerts[1].price).toBeNull();
  });

  it("render pinta enlace y precio de esa respuesta, y nada sin datos", async () => {
    const { concerts } = await api(repository, "/api/concerts?band=otro");
    const container = document.createElement("div");
    renderList(container, toViewModel({ artist: "Otro", concerts, sources: [] }, "es", "2026-12-03"), {});
    const [con, sin] = [...container.querySelectorAll(".concert")];
    const link = con.querySelector("a.tickets");
    expect(link.getAttribute("href")).toBe("https://tickets.example/x");
    expect(link.getAttribute("rel")).toContain("noopener");
    expect(con.querySelector(".price").textContent).toMatch(/30/);
    expect(sin.querySelector("a.tickets")).toBeNull();
  });
});
