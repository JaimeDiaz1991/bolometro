// @vitest-environment happy-dom
import { beforeAll, describe, expect, it } from "vitest";
import { initI18n, setLanguage } from "../web/src/i18n.js";
import { renderTicketStrip } from "../web/src/ticket-strip-view.js";
import { madridToUtcMs } from "../web/src/shared/dates.ts";
import es from "../web/src/locales/es.json";
import en from "../web/src/locales/en.json";

const NOW = new Date(madridToUtcMs("2026-12-08", "12:00"));
const c = (slug, sale, extra = {}) => ({
  slug, bandSlug: slug, artist: `Grupo ${slug}`, city: "Madrid", venue: "Sala", date: "2027-06-01", fullDate: "1 jun 2027", sale, ...extra,
});
const reg = c("r", { presales: [{ starts_at: "2027-01-10T10:00", registration_url: "https://r.example/", registration_ends_at: "2026-12-09T22:00" }] });
const soon = c("s", { on_sale_at: "2026-12-09T10:00" });
const opts = { now: NOW, favorites: new Set() };

beforeAll(async () => {
  await initI18n();
});

describe("renderTicketStrip", () => {
  it("sin candidatos devuelve null", () => {
    expect(renderTicketStrip([c("x")], opts)).toBeNull();
  });
  it("seccion con h2 enlazado, listas normales y sin carrusel ni estilos inline", () => {
    const node = renderTicketStrip([reg, soon], opts);
    expect(node.tagName).toBe("SECTION");
    expect(node.querySelector(`#${node.getAttribute("aria-labelledby")}`).tagName).toBe("H2");
    expect(node.querySelectorAll("ul.strip-list li.strip-card")).toHaveLength(2);
    expect(node.querySelector("[role=region],[role=group][aria-roledescription],[aria-roledescription]")).toBeNull();
    expect(node.querySelector("img,[style]")).toBeNull();
  });
  it("accion de inscripcion externa con rel y nombre accesible que empieza por el texto visible", () => {
    const a = renderTicketStrip([reg], opts).querySelector("a.strip-action");
    expect(a.getAttribute("href")).toBe("https://r.example/");
    expect(a.getAttribute("rel")).toBe("noopener noreferrer");
    expect(a.getAttribute("aria-label").startsWith(a.textContent)).toBe(true);
    expect(a.getAttribute("aria-label")).toContain("Grupo r");
  });
  it("avisame es un boton (BOLO-149) cuyo nombre accesible empieza por el texto visible", () => {
    const button = renderTicketStrip([soon], opts).querySelector("button.strip-action.remind");
    expect(button).not.toBeNull();
    expect(button.textContent).toBe("Av\u00edsame");
    expect(button.getAttribute("aria-label").startsWith("Av\u00edsame")).toBe(true);
    expect(renderTicketStrip([soon], opts).querySelector("a.strip-action")).toBeNull();
  });
  it("lleva el sello con la hora limite", () => {
    expect(renderTicketStrip([reg], opts).querySelector(".strip-stamp").textContent).toContain("22:00");
  });
  it("usa los textos del idioma activo", async () => {
    await setLanguage("en");
    expect(renderTicketStrip([reg], opts).querySelector("h2").textContent).toBe(en.stripTitle);
    await setLanguage("es");
    expect(renderTicketStrip([reg], opts).querySelector("h2").textContent).toBe(es.stripTitle);
  });
});
