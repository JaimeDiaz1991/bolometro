// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { currentLanguage, setLanguage, applyStaticTranslations, STORAGE_KEY } from "../web/src/i18n.js";
import { mountLanguageSwitcher } from "../web/src/language-switcher.js";
import { loadAndRender, refresh } from "../web/src/app.js";
import { renderSiteFooter } from "../web/src/site-footer.js";

const DATA = {
  updated_on: "2026-12-02", sources: ["https://example.org/agenda"],
  concerts: [{ date: "2027-01-15", time: "21:00", city: "Bilbao", venue: "<b>Live</b>",
    ticket_url: "https://tickets.example/x", source: "https://example.org/agenda" }],
};

let select;
let listing;
let storage;

beforeEach(() => {
  storage = { data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = v; } };
  setLanguage("es", { storage });
  document.body.innerHTML = `
    <h1 data-i18n="heading">Próximos conciertos de Itaca Band</h1>
    <label for="lang-select" data-i18n="language">Idioma</label>
    <select id="lang-select">
      <option value="es" lang="es">Español</option>
      <option value="en" lang="en">English</option>
    </select>
    <div id="listing"></div>
    <footer id="site-footer"></footer>`;
  select = document.getElementById("lang-select");
  listing = document.getElementById("listing");
});

function change(lang) {
  select.value = lang;
  select.dispatchEvent(new Event("change"));
}

describe("language switcher", () => {
  it("has a <label> associated with the select and an option per language", () => {
    expect(document.querySelector('label[for="lang-select"]')).not.toBeNull();
    expect([...select.options].map((o) => o.value)).toEqual(["es", "en"]);
    expect([...select.options].map((o) => o.lang)).toEqual(["es", "en"]);
  });

  it("reflects the current language when mounted", () => {
    setLanguage("en", { storage });
    mountLanguageSwitcher(select, { storage });
    expect(select.value).toBe("en");
  });

  it("changing to en translates static texts, label, <html lang> and title", () => {
    mountLanguageSwitcher(select, { storage });
    change("en");
    expect(currentLanguage()).toBe("en");
    expect(document.querySelector("h1").textContent).toBe("Upcoming Itaca Band concerts");
    expect(document.querySelector("label").textContent).toBe("Language");
    expect(document.documentElement.lang).toBe("en");
    expect(document.title).toBe("Upcoming Itaca Band concerts · Bolómetro");
    expect(storage.data[STORAGE_KEY]).toBe("en");
  });

  it("re-renders the listing in the new language without calling the API again", async () => {
    const fetcher = vi.fn().mockResolvedValue(DATA);
    await loadAndRender(listing, fetcher);
    expect(listing.querySelector("a.tickets").textContent).toBe("Entradas");
    expect(listing.querySelector(".count").textContent).toBe("1 concierto");
    const esDate = listing.querySelector("time").getAttribute("aria-label");

    mountLanguageSwitcher(select, { storage, onChange: () => refresh(listing) });
    change("en");

    expect(fetcher).toHaveBeenCalledOnce();
    expect(listing.querySelector("a.tickets").textContent).toBe("Tickets");
    expect(listing.querySelector(".count").textContent).toBe("1 concert");
    expect(listing.textContent).toContain("Data updated: 2026-12-02");
    const enDate = listing.querySelector("time").getAttribute("aria-label");
    expect(enDate).not.toBe(esDate);
    expect(enDate).toContain("Jan");
    expect(enDate).toContain("2027");
  });

  it("translates the Next badge and the countdown when switching language", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-05T12:00:00Z"));
    try {
      await loadAndRender(listing, vi.fn().mockResolvedValue(DATA));
      expect(listing.querySelector(".badge").textContent).toBe("Próximo");
      expect(listing.querySelector(".countdown").textContent).toBe("Faltan 10 días");
      mountLanguageSwitcher(select, { storage, onChange: () => refresh(listing) });
      change("en");
      expect(listing.querySelector(".badge").textContent).toBe("Next");
      expect(listing.querySelector(".countdown").textContent).toBe("10 days left");
    } finally {
      vi.useRealTimers();
    }
  });

  it("repaints the site footer in the new language", () => {
    const info = { version: "1.2.3", date: "2026-12-03" };
    const footer = document.getElementById("site-footer");
    renderSiteFooter(footer, info);
    expect(footer.textContent).toContain("Versi\u00f3n 1.2.3");
    mountLanguageSwitcher(select, { storage, onChange: () => renderSiteFooter(footer, info) });
    change("en");
    expect(footer.textContent).toBe("Last updated: 2026-12-03Version 1.2.3");
    expect(footer.querySelectorAll("p")).toHaveLength(2);
  });

  it("re-renders the error state with a working retry button", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetcher = vi.fn().mockRejectedValueOnce(new Error("500")).mockResolvedValueOnce(DATA);
    await loadAndRender(listing, fetcher);
    mountLanguageSwitcher(select, { storage, onChange: () => refresh(listing) });
    change("en");
    expect(listing.querySelector("button.retry").textContent).toBe("Retry");
    expect(listing.textContent).toContain("The concerts could not be loaded.");
    listing.querySelector("button.retry").click();
    await vi.waitFor(() => expect(listing.querySelectorAll("li.concert")).toHaveLength(1));
    quiet.mockRestore();
  });

  it("re-renders the offline error in the new language", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const offline = Object.assign(new Error("x"), { kind: "offline" });
    await loadAndRender(listing, vi.fn().mockRejectedValue(offline));
    mountLanguageSwitcher(select, { storage, onChange: () => refresh(listing) });
    change("en");
    expect(listing.textContent).toContain("You are offline");
    quiet.mockRestore();
  });

  it("data text stays text after switching language", async () => {
    await loadAndRender(listing, vi.fn().mockResolvedValue(DATA));
    mountLanguageSwitcher(select, { storage, onChange: () => refresh(listing) });
    change("en");
    expect(listing.querySelector("b")).toBeNull();
    expect(listing.querySelector(".place").textContent).toBe("Bilbao · <b>Live</b>");
  });

  it("applyStaticTranslations stays idempotent", () => {
    applyStaticTranslations(document);
    applyStaticTranslations(document);
    expect(document.querySelector("h1").textContent).toBe("Próximos conciertos de Itaca Band");
  });
});
