// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import {
  applyStaticTranslations, currentLanguage, detectLanguage, initI18n, languageFromPath, suggestedLanguage, setLanguage, STORAGE_KEY, SUPPORTED, t,
} from "../web/src/i18n.js";
import es from "../web/src/locales/es.json";
import en from "../web/src/locales/en.json";

function fakeStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
  };
}

const brokenStorage = {
  getItem() { throw new Error("denied"); },
  setItem() { throw new Error("denied"); },
};

const variables = (text) => [...text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]).sort();

beforeEach(() => setLanguage("es", { storage: fakeStorage() }));

describe("catalogs", () => {
  it("has the build footer keys in both languages", () => {
    expect(t("version", { version: "1.0.0" })).toBe("Versi\u00f3n 1.0.0");
    expect(t("dataUpdated", { date: "x" })).toBe("Datos revisados: x");
    setLanguage("en", { storage: null });
    expect(t("version", { version: "1.0.0" })).toBe("Version 1.0.0");
    expect(t("dataUpdated", { date: "x" })).toBe("Data checked: x");
  });

  it("es and en have exactly the same keys and the same variables per key", () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(es).sort());
    for (const key of Object.keys(es)) {
      expect(variables(en[key]), key).toEqual(variables(es[key]));
    }
  });

  it("both catalogs have the time texts, with the {{time}} variable in doors", () => {
    for (const catalog of [es, en]) {
      expect(catalog.timeTbc).toBeTruthy();
      expect(variables(catalog.doors)).toEqual(["time"]);
    }
    expect(es.timeTbc).toBe("Hora por confirmar");
    expect(en.timeTbc).toBe("Time to be confirmed");
  });

  it("both catalogs have the next-concert texts", () => {
    expect(es.next).toBe("Próximo");
    expect(en.next).toBe("Next");
    expect(es.daysLeft_other).toBe("Faltan {{count}} días");
    expect(en.daysLeft_other).toBe("{{count}} days left");
  });

  it("both catalogs have the data-age keys with distinct plurals", () => {
    for (const cat of [es, en]) {
      for (const u of ["Days", "Weeks", "Months"]) {
        expect(cat[`stale${u}_one`]).toContain("{{count}}");
        expect(cat[`stale${u}_other`]).toContain("{{count}}");
        expect(cat[`stale${u}_one`]).not.toBe(cat[`stale${u}_other`]);
      }
    }
  });

  it("SUPPORTED lists es and en", () => {
    expect(SUPPORTED).toEqual(["es", "en"]);
  });
});

describe("t()", () => {
  it("returns the Spanish texts by default", () => {
    expect(t("noConcerts")).toBe("No hay conciertos anunciados.");
    expect(t("tickets")).toBe("Entradas");
    expect(t("sources")).toBe("Fuentes:");
    expect(t("retry")).toBe("Reintentar");
    expect(t("loading")).toBe("Cargando conciertos…");
    expect(t("error")).toBe("No se pudieron cargar los conciertos.");
  });

  it("translates the time texts", () => {
    expect(t("timeTbc")).toBe("Hora por confirmar");
    expect(t("doors", { time: "20:00" })).toBe("Puertas 20:00");
  });

  it("interpolates parameters", () => {
    expect(t("updated", { date: "2026-12-02" })).toBe("Versión publicada el 2026-12-02");
  });

  it("does not escape interpolated values (the DOM gets them as text)", () => {
    expect(t("updated", { date: "<b>&</b>" })).toBe("Versión publicada el <b>&</b>");
  });

  it("an unknown key returns the key itself", () => {
    expect(t("does-not-exist")).toBe("does-not-exist");
  });

  it("pluralizes in both languages", () => {
    expect(t("concertCount", { count: 1 })).toBe("1 concierto");
    expect(t("concertCount", { count: 3 })).toBe("3 conciertos");
    setLanguage("en", { storage: fakeStorage() });
    expect(t("concertCount", { count: 1 })).toBe("1 concert");
    expect(t("concertCount", { count: 3 })).toBe("3 concerts");
  });

  it("translates to English after setLanguage", () => {
    setLanguage("en", { storage: fakeStorage() });
    expect(t("retry")).toBe("Retry");
    expect(t("updated", { date: "x" })).toBe("Site deployed: x");
  });
});

describe("detectLanguage", () => {
  it("defaults to es", () => {
    expect(detectLanguage({ storage: fakeStorage(), navigatorLanguage: null })).toBe("es");
  });

  it("the stored choice wins over the browser language", () => {
    const storage = fakeStorage({ [STORAGE_KEY]: "es" });
    expect(detectLanguage({ storage, navigatorLanguage: "en-US" })).toBe("es");
  });

  it("uses the browser language, reduced to its base (en-GB -> en)", () => {
    expect(detectLanguage({ storage: fakeStorage(), navigatorLanguage: "en-GB" })).toBe("en");
    expect(detectLanguage({ storage: fakeStorage(), navigatorLanguage: "es-MX" })).toBe("es");
  });

  it("an unsupported language falls back to es", () => {
    expect(detectLanguage({ storage: fakeStorage(), navigatorLanguage: "fr-FR" })).toBe("es");
    expect(detectLanguage({ storage: fakeStorage({ [STORAGE_KEY]: "fr" }), navigatorLanguage: "en" })).toBe("en");
  });

  it("an unavailable localStorage does not break detection", () => {
    expect(detectLanguage({ storage: brokenStorage, navigatorLanguage: "en" })).toBe("en");
  });
});

describe("setLanguage / initI18n", () => {
  it("persists the choice and updates <html lang>", () => {
    const storage = fakeStorage();
    setLanguage("en", { storage });
    expect(storage.data[STORAGE_KEY]).toBe("en");
    expect(currentLanguage()).toBe("en");
    expect(document.documentElement.lang).toBe("en");
  });

  it("ignores unsupported languages", () => {
    setLanguage("fr", { storage: fakeStorage() });
    expect(currentLanguage()).toBe("es");
  });

  it("does not fail if localStorage throws", () => {
    expect(() => setLanguage("en", { storage: brokenStorage })).not.toThrow();
    expect(currentLanguage()).toBe("en");
  });

  it("initI18n: the URL wins over storage and the browser language (BOLO-72)", () => {
    initI18n({ pathname: "/en/bands/x", storage: fakeStorage({ [STORAGE_KEY]: "es" }), navigatorLanguage: "es-ES" });
    expect(currentLanguage()).toBe("en");
    expect(document.documentElement.lang).toBe("en");
    initI18n({ pathname: "/bands/x", storage: fakeStorage({ [STORAGE_KEY]: "en" }), navigatorLanguage: "en-US" });
    expect(currentLanguage()).toBe("es");
    initI18n({ pathname: "/en", storage: fakeStorage() });
    expect(currentLanguage()).toBe("en");
  });

  it("languageFromPath and suggestedLanguage", () => {
    expect(languageFromPath("/en/styles/punk")).toBe("en");
    expect(languageFromPath("/english")).toBe("es");
    expect(suggestedLanguage({ storage: fakeStorage(), navigatorLanguage: "en-GB" })).toBe("en");
    expect(suggestedLanguage({ storage: fakeStorage({ [STORAGE_KEY]: "es" }), navigatorLanguage: "en-GB" })).toBeNull();
    expect(suggestedLanguage({ storage: fakeStorage(), navigatorLanguage: "fr" })).toBeNull();
  });
});

describe("applyStaticTranslations", () => {
  it("sets the text of [data-i18n] elements, the page title and never parses HTML", () => {
    document.body.innerHTML = '<h1 data-i18n="heading">x</h1><button data-i18n="retry">x</button>';
    setLanguage("en", { storage: fakeStorage() });
    applyStaticTranslations(document);
    expect(document.querySelector("h1").textContent).toBe("Upcoming concerts");
    expect(document.querySelector("button").textContent).toBe("Retry");
    expect(document.title).toBe("Bolómetro · Upcoming concerts");
  });
});

describe("skip link and meta description", () => {
  it("has both keys in both languages", () => {
    for (const cat of [es, en]) {
      expect(cat.skipToContent).toBeTruthy();
      expect(cat.metaDescription).toBeTruthy();
    }
  });

  it("applyStaticTranslations updates meta[name=description]", () => {
    document.head.innerHTML = '<meta name="description" content="x">';
    applyStaticTranslations();
    const content = () => document.head.querySelector('meta[name="description"]').getAttribute("content");
    expect(content()).toBe(es.metaDescription);
    setLanguage("en", { storage: null });
    applyStaticTranslations();
    expect(content()).toBe(en.metaDescription);
  });
});

describe("status keys", () => {
  it("exist in es and en", () => {
    const expected = {
      statusSoldOut: ["Agotado", "Sold out"], statusCancelled: ["Cancelado", "Cancelled"],
      statusPostponed: ["Aplazado", "Postponed"], statusFree: ["Gratis", "Free"],
      ticketsSoldOut: ["Entradas agotadas", "Tickets sold out"],
    };
    for (const [key, [esText, enText]] of Object.entries(expected)) {
      expect(es[key]).toBe(esText);
      expect(en[key]).toBe(enText);
    }
  });
});

describe("price keys", () => {
  it("exist in es and en", () => {
    const expected = {
      priceFrom: ["Desde {{amount}}", "From {{amount}}"],
      priceRange: ["{{min}} \u2013 {{max}}", "{{min}} \u2013 {{max}}"],
      priceFeesIncluded: ["gastos de gesti\u00f3n incluidos", "booking fees included"],
      priceFeesExtra: ["+ gastos de gesti\u00f3n", "+ booking fees"],
      priceDoor: ["{{amount}} en taquilla", "{{amount}} at the door"],
      pricePending: ["Precio por confirmar", "Price to be confirmed"],
    };
    for (const [key, [esText, enText]] of Object.entries(expected)) {
      expect(es[key]).toBe(esText);
      expect(en[key]).toBe(enText);
    }
  });
});
