// @vitest-environment happy-dom
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderConcertCard, renderError, renderList, renderLoading } from "../web/src/render.js";
import { loadAndRender } from "../web/src/app.js";
import { setLanguage } from "../web/src/i18n.js";
import en from "../web/src/locales/en.json";
import es from "../web/src/locales/es.json";

function viewModel(changes = {}) {
  return {
    updated: "2026-12-02",
    sources: [{ url: "https://example.org/agenda", text: "example.org/agenda" }],
    concerts: [
      { date: "2027-01-15", when: "Fri, 15 Jan 2027 · 21:00", fullDate: "vie, 15 ene 2027", timeInfo: "21:00",
        dateParts: { day: "15", month: "ene", weekday: "vie" }, isNext: true, daysLeft: 12, timePending: false, city: "Bilbao", venue: "Stage Live",
        ticketUrl: "https://entradas.example/x" },
      { date: "2027-01-16", when: "Sat, 16 Jan 2027 · Hora por confirmar", fullDate: "Sat, 16 Jan 2027",
        timeInfo: "Hora por confirmar", dateParts: { day: "16", month: "Jan", weekday: "Sat" }, isNext: false,
        daysLeft: null, timePending: true, city: "Madrid", venue: "Sala Mon", ticketUrl: null },
    ],
    ...changes,
  };
}

let container;
beforeEach(() => {
  setLanguage("es", { storage: null });
  document.body.innerHTML = "";
  container = document.createElement("div");
  document.body.append(container);
});

describe("link to the concert page", () => {
  it("each concert with a slug links to /conciertos/:slug", () => {
    const vm = viewModel();
    vm.concerts[0].slug = "banda-bilbao-stage-live-2027-01-15";
    renderList(container, vm, { filters: {} });
    const links = container.querySelectorAll("li.concert a.concert-link[data-link]");
    expect(links).toHaveLength(1);
    expect(links[0].getAttribute("href")).toBe("/conciertos/banda-bilbao-stage-live-2027-01-15");
    expect(links[0].getAttribute("aria-label")).toContain("Bilbao");
  });
});

describe("renderList", () => {
  it("renders an <li class=concert data-date> with <time datetime> per concert", () => {
    renderList(container, viewModel());
    const items = container.querySelectorAll("ul#concerts.concerts li.concert");
    expect(items).toHaveLength(2);
    expect(items[0].dataset.date).toBe("2027-01-15");
    const time = items[0].querySelector("time");
    expect(time.getAttribute("datetime")).toBe("2027-01-15");
    expect(time.getAttribute("aria-label")).toBe("vie, 15 ene 2027");
    expect(items[0].querySelector(".time-info").textContent).toBe("21:00");
    expect(items[0].querySelector(".place strong").textContent).toBe("Bilbao");
    expect(items[0].querySelector(".place").textContent).toBe("Bilbao · Stage Live");
  });

  it("shows notes as plain text and omits the element without notes", () => {
    const vm = viewModel();
    vm.concerts[0].notes = "Fecha <b>reprogramada</b>";
    renderList(container, vm);
    const items = container.querySelectorAll("li.concert");
    expect(items[0].querySelector(".notes").textContent).toBe("Fecha <b>reprogramada</b>");
    expect(items[0].querySelector(".notes b")).toBeNull();
    expect(items[1].querySelector(".notes")).toBeNull();
  });

  it("the date block shows day, month and weekday", () => {
    renderList(container, viewModel());
    const block = container.querySelector("li.concert time.date-block");
    expect(block.querySelector(".date-day").textContent).toBe("15");
    expect(block.querySelector(".date-month").textContent).toBe("ene");
    expect(block.querySelector(".date-weekday").textContent).toBe("vie");
  });

  it("the date block has a role that allows its aria-label (axe: aria-prohibited-attr)", () => {
    renderList(container, viewModel());
    const block = container.querySelector("li.concert time.date-block");
    expect(block.getAttribute("role")).toBe("group");
    expect(block.getAttribute("aria-label")).toBeTruthy();
  });

  it("only the next concert has .next, the Next badge and the countdown", () => {
    renderList(container, viewModel());
    const items = container.querySelectorAll("li.concert");
    expect(items[0].classList.contains("next")).toBe(true);
    expect(items[0].querySelector(".badge").textContent).toBe(es.next);
    expect(items[0].querySelector(".countdown").textContent).toBe("Faltan 12 d\u00edas");
    expect(items[1].classList.contains("next")).toBe(false);
    expect(items[1].querySelector(".badge")).toBeNull();
    expect(container.querySelectorAll(".badge")).toHaveLength(1);
  });

  it("countdown: singular, today, and absent when daysLeft is null", () => {
    const base = viewModel().concerts[0];
    renderList(container, viewModel({ concerts: [{ ...base, daysLeft: 1 }] }));
    expect(container.querySelector(".countdown").textContent).toBe("Falta 1 d\u00eda");
    renderList(container, viewModel({ concerts: [{ ...base, daysLeft: 0 }] }));
    expect(container.querySelector(".countdown").textContent).toBe("Hoy");
    renderList(container, viewModel({ concerts: [{ ...base, daysLeft: null }] }));
    expect(container.querySelector(".badge")).not.toBeNull();
    expect(container.querySelector(".countdown")).toBeNull();
  });

  it("without time the time info has the time-pending class; with time, it does not", () => {
    renderList(container, viewModel());
    const times = container.querySelectorAll(".time-info");
    expect(times[0].classList.contains("time-pending")).toBe(false);
    expect(times[1].classList.contains("time-pending")).toBe(true);
    expect(times[1].textContent).toContain("Hora por confirmar");
  });

  it("malicious text appears as text, not as elements", () => {
    renderList(container, viewModel({
      concerts: [{ date: "2027-01-15", when: "<img src=x onerror=alert(1)>", city: "<script>x</script>",
        venue: "<b>Sala</b>", ticketUrl: null }],
    }));
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("b")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector(".place strong").textContent).toBe("<script>x</script>");
  });

  it("a single Tickets link with correct rel and target", () => {
    renderList(container, viewModel());
    const links = container.querySelectorAll("a.tickets");
    expect(links).toHaveLength(1);
    expect(links[0].textContent).toBe("Entradas");
    expect(links[0].getAttribute("href")).toBe("https://entradas.example/x");
    expect(links[0].getAttribute("rel")).toBe("noopener noreferrer");
    expect(links[0].getAttribute("target")).toBe("_blank");
  });

  it("paints the calendar above the list and keeps the list", () => {
    renderList(container, viewModel());
    expect(container.querySelector("section.calendar table.month-grid")).not.toBeNull();
    expect(container.querySelectorAll("li.concert")).toHaveLength(2);
    expect(container.querySelector(".filter-status + section.calendar")).not.toBeNull();
  });

  it("with no concerts there is no calendar, only the empty message", () => {
    renderList(container, viewModel({ concerts: [] }));
    expect(container.querySelector(".calendar")).toBeNull();
  });

  it("calendar state survives a repaint", () => {
    const state = {};
    renderList(container, viewModel(), state);
    container.querySelector("button.has-concert").click();
    renderList(container, viewModel(), state);
    expect(container.querySelector(".calendar button[aria-pressed=true]").dataset.date).toBe("2027-01-15");
  });

  it("with concerts, the empty message is hidden", () => {
    renderList(container, viewModel());
    expect(container.querySelector("#no-concerts").hidden).toBe(true);
  });

  it("empty list: #no-concerts visible and no items", () => {
    renderList(container, viewModel({ concerts: [] }));
    const empty = container.querySelector("#no-concerts.empty");
    expect(empty.hidden).toBe(false);
    expect(empty.textContent).toBe("No hay conciertos anunciados.");
    expect(container.querySelectorAll("li")).toHaveLength(0);
  });

  it("footer with Sources and safe links, and the last update", () => {
    renderList(container, viewModel({
      sources: [{ url: "https://a.org/x", text: "a.org/x" }, { url: "https://b.org", text: "b.org" }],
    }));
    const footer = container.querySelector("footer.sources");
    expect(footer.textContent).toContain("Fuentes: a.org/x, b.org");
    const links = footer.querySelectorAll("a");
    expect([...links].map((a) => a.getAttribute("href"))).toEqual(["https://a.org/x", "https://b.org"]);
    for (const a of links) {
      expect(a.getAttribute("rel")).toBe("noopener noreferrer");
      expect(a.getAttribute("target")).toBe("_blank");
    }
    expect(footer.textContent).toContain("Datos revisados: 2026-12-02");
  });

  it("without sources it skips the Sources line but keeps the update", () => {
    renderList(container, viewModel({ sources: [] }));
    const footer = container.querySelector("footer.sources");
    expect(footer.textContent).not.toContain("Fuentes:");
    expect(footer.textContent).toContain("Datos revisados: 2026-12-02");
  });

  it("without a data date it skips the label and leaves no dangling colon", () => {
    renderList(container, viewModel({ updated: "" }));
    const footer = container.querySelector("footer.sources");
    expect(footer.textContent).not.toContain("Datos revisados");
    expect(footer.textContent).not.toMatch(/:\s*$/);
  });

  it("more than 5 sources go inside a <details>; 5 or fewer stay a flat list", () => {
    const mk = (n) => Array.from({ length: n }, (_, i) => ({ url: `https://s${i}.org`, text: `s${i}.org` }));
    renderList(container, viewModel({ sources: mk(6) }));
    const details = container.querySelector("footer.sources details");
    expect(details.querySelector("summary").textContent).toBe("Fuentes (6)");
    expect(details.querySelectorAll("a")).toHaveLength(6);
    renderList(container, viewModel({ sources: mk(5) }));
    expect(container.querySelector("footer.sources details")).toBeNull();
  });

  it("replaces the previous container content", () => {
    renderLoading(container);
    renderList(container, viewModel());
    expect(container.textContent).not.toContain(es.loading);
  });
});

describe("loading and error states", () => {
  it("renderLoading shows the catalog text", () => {
    renderLoading(container);
    expect(container.querySelector(".status").textContent).toBe(es.loading);
  });

  it("renderLoading paints a skeleton hidden from assistive tech plus one status text", () => {
    renderLoading(container);
    const items = container.querySelectorAll("ul.concerts > li.concert.skeleton");
    expect(items.length).toBeGreaterThanOrEqual(3);
    items.forEach((li) => expect(li.getAttribute("aria-hidden")).toBe("true"));
    expect(container.querySelector("[role=status]").textContent).toBe(es.loading);
  });

  it("renderError picks a different message for offline and server, in es and en", () => {
    renderError(container, vi.fn(), "offline");
    expect(container.textContent).toContain(es.errorOffline);
    expect(container.querySelector("[role=alert]")).not.toBeNull();
    renderError(container, vi.fn(), "server");
    expect(container.textContent).toContain(es.errorServer);
    expect(es.errorOffline).not.toBe(es.errorServer);
    setLanguage("en", { storage: null });
    renderError(container, vi.fn(), "offline");
    expect(container.textContent).toContain(en.errorOffline);
    expect(container.querySelector("button.retry").textContent).toBe("Retry");
  });

  it("renderError without kind falls back to the generic message", () => {
    renderError(container, vi.fn());
    expect(container.textContent).toContain(es.error);
  });

  it("renderError shows the message and a Retry button that calls the callback", () => {
    const onRetry = vi.fn();
    renderError(container, onRetry);
    expect(container.textContent).toContain(es.error);
    const button = container.querySelector("button.retry");
    expect(button.textContent).toBe("Reintentar");
    expect(button.getAttribute("type")).toBe("button");
    button.click();
    expect(onRetry).toHaveBeenCalledOnce();
  });
});

describe("loadAndRender", () => {
  const DATA = {
    updated_on: "2026-12-02", sources: [],
    concerts: [{ date: "2027-01-15", time: null, city: "Bilbao", venue: "R", ticket_url: null,
      source: "https://example.org" }],
  };

  it("sets aria-busy while loading and paints the listing when done", async () => {
    let resolve;
    const fetcher = vi.fn(() => new Promise((r) => { resolve = r; }));
    const pending = loadAndRender(container, fetcher);
    expect(container.getAttribute("aria-busy")).toBe("true");
    expect(container.textContent).toContain(es.loading);
    resolve(DATA);
    await pending;
    expect(container.getAttribute("aria-busy")).toBe("false");
    expect(container.querySelectorAll("li.concert")).toHaveLength(1);
  });

  it("on failure it shows the error and Retry calls the API again", async () => {
    const fetcher = vi.fn()
      .mockRejectedValueOnce(new Error("500"))
      .mockResolvedValueOnce(DATA);
    await loadAndRender(container, fetcher);
    expect(container.getAttribute("aria-busy")).toBe("false");
    expect(container.textContent).toContain(es.error);
    container.querySelector("button.retry").click();
    await vi.waitFor(() => expect(container.querySelectorAll("li.concert")).toHaveLength(1));
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("after a successful Retry, focus stays on the container (tabindex=-1)", async () => {
    const fetcher = vi.fn()
      .mockRejectedValueOnce(new Error("500"))
      .mockResolvedValueOnce(DATA);
    await loadAndRender(container, fetcher);
    const button = container.querySelector("button.retry");
    button.focus();
    button.click();
    await vi.waitFor(() => expect(container.querySelectorAll("li.concert")).toHaveLength(1));
    expect(container.getAttribute("tabindex")).toBe("-1");
    expect(document.activeElement).toBe(container);
  });

  it("if the retry fails again, focus also stays on the container", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetcher = vi.fn()
      .mockRejectedValueOnce(new Error("500"))
      .mockRejectedValueOnce(new Error("503"));
    await loadAndRender(container, fetcher);
    container.querySelector("button.retry").click();
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    await vi.waitFor(() => expect(container.getAttribute("aria-busy")).toBe("false"));
    expect(container.querySelector("button.retry")).not.toBeNull();
    expect(document.activeElement).toBe(container);
    expect(document.activeElement).not.toBe(document.body);
    quiet.mockRestore();
  });

  it("shows the skeleton while loading and removes it afterwards", async () => {
    let resolve;
    const pending = loadAndRender(container, vi.fn(() => new Promise((r) => { resolve = r; })));
    expect(container.querySelectorAll(".skeleton").length).toBeGreaterThanOrEqual(3);
    resolve(DATA);
    await pending;
    expect(container.querySelector(".skeleton")).toBeNull();
  });

  it("shows the message of the error kind", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const offline = Object.assign(new Error("x"), { kind: "offline" });
    await loadAndRender(container, vi.fn().mockRejectedValue(offline));
    expect(container.textContent).toContain(es.errorOffline);
    const server = Object.assign(new Error("x"), { kind: "server" });
    await loadAndRender(container, vi.fn().mockRejectedValue(server));
    expect(container.textContent).toContain(es.errorServer);
    quiet.mockRestore();
  });

  it("a failed reload keeps the previous listing with a stale notice; a good retry removes it", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetcher = vi.fn()
      .mockResolvedValueOnce(DATA)
      .mockRejectedValueOnce(new Error("503"))
      .mockResolvedValueOnce(DATA);
    await loadAndRender(container, fetcher);
    await loadAndRender(container, fetcher, { focus: true });
    expect(container.querySelectorAll("li.concert")).toHaveLength(1);
    expect(container.querySelector(".skeleton")).toBeNull();
    expect(container.textContent).toContain(es.errorStale);
    expect(container.getAttribute("aria-busy")).toBe("false");
    expect(document.activeElement).toBe(container);
    container.querySelector("button.retry").click();
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(3));
    await vi.waitFor(() => expect(container.textContent).not.toContain(es.errorStale));
    expect(container.querySelectorAll("li.concert")).toHaveLength(1);
    quiet.mockRestore();
  });

  it("keeps the listing (no skeleton) and aria-busy while reloading with previous data", async () => {
    await loadAndRender(container, vi.fn().mockResolvedValue(DATA));
    let resolve;
    const pending = loadAndRender(container, vi.fn(() => new Promise((r) => { resolve = r; })));
    expect(container.getAttribute("aria-busy")).toBe("true");
    expect(container.querySelectorAll("li.concert:not(.skeleton)")).toHaveLength(1);
    expect(container.querySelector(".skeleton")).toBeNull();
    resolve(DATA);
    await pending;
    expect(container.getAttribute("aria-busy")).toBe("false");
  });

  it("registers popstate only once per container, however many reloads", async () => {
    const spy = vi.spyOn(window, "addEventListener");
    for (let i = 0; i < 3; i++) await loadAndRender(container, vi.fn().mockResolvedValue(DATA));
    expect(spy.mock.calls.filter(([type]) => type === "popstate")).toHaveLength(1);
    spy.mockRestore();
  });

  it("popstate after a reload re-reads the filters of the latest load", async () => {
    await loadAndRender(container, vi.fn().mockResolvedValue(DATA));
    await loadAndRender(container, vi.fn().mockResolvedValue(DATA));
    history.replaceState(null, "", "/?city=Bilbao");
    window.dispatchEvent(new Event("popstate"));
    expect(container.querySelector("select")?.value ?? "Bilbao").toBe("Bilbao");
    history.replaceState(null, "", "/");
  });

  it("with several loads in flight only the last launched one paints", async () => {
    const resolvers = [];
    const slow = () => new Promise((r) => resolvers.push(r));
    const first = loadAndRender(container, vi.fn(slow));
    const second = loadAndRender(container, vi.fn(slow));
    const other = { ...DATA, concerts: [{ ...DATA.concerts[0], city: "Madrid", venue: "Segunda" }] };
    resolvers[1](other);
    await second;
    resolvers[0](DATA);
    await first;
    expect(container.textContent).toContain("Segunda");
    expect(container.textContent).not.toContain("Bilbao");
    expect(container.getAttribute("aria-busy")).toBe("false");
  });

  it("an old failing load does not overwrite a newer successful one", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    let rejectOld;
    const first = loadAndRender(container, vi.fn(() => new Promise((_, rej) => { rejectOld = rej; })));
    await loadAndRender(container, vi.fn().mockResolvedValue(DATA));
    rejectOld(new Error("x"));
    await first;
    expect(container.querySelectorAll("li.concert")).toHaveLength(1);
    expect(container.querySelector("button.retry")).toBeNull();
    quiet.mockRestore();
  });

  it("the stale notice is not a role=alert inside the aria-live container (no double announcement)", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetcher = vi.fn().mockResolvedValueOnce(DATA).mockRejectedValueOnce(new Error("503"));
    container.setAttribute("aria-live", "polite");
    await loadAndRender(container, fetcher);
    await loadAndRender(container, fetcher);
    const notice = container.querySelector(".stale");
    expect(notice).not.toBeNull();
    expect(container.querySelector("[role=alert]")).toBeNull();
    quiet.mockRestore();
  });

  it("when the retry of a stale notice fails again, focus stays on the container", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const fetcher = vi.fn().mockResolvedValueOnce(DATA)
      .mockRejectedValueOnce(new Error("503")).mockRejectedValueOnce(new Error("503"));
    await loadAndRender(container, fetcher);
    await loadAndRender(container, fetcher);
    container.querySelector(".stale button.retry").focus();
    container.querySelector(".stale button.retry").click();
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(3));
    await vi.waitFor(() => expect(container.getAttribute("aria-busy")).toBe("false"));
    expect(container.querySelector(".stale button.retry")).not.toBeNull();
    expect(document.activeElement).toBe(container);
    quiet.mockRestore();
  });

  it("the initial load does not move focus", async () => {
    const other = document.createElement("button");
    document.body.append(other);
    other.focus();
    await loadAndRender(container, vi.fn().mockResolvedValue(DATA));
    expect(document.activeElement).toBe(other);
  });
});

describe("web/src modules", () => {
  // Path built with node:path: in happy-dom the global URL is the DOM one
  const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "web", "src");
  const sources = readdirSync(dir)
    .filter((name) => name.endsWith(".js"))
    .map((name) => [name, readFileSync(join(dir, name), "utf-8")]);

  it("there are modules to check", () => {
    expect(sources.map(([name]) => name)).toContain("render.js");
  });

  it.each(sources)("%s contains no literal UI string from the catalog", (name, source) => {
    for (const text of Object.values(es)) {
      const fixed = text.replace(/\{\{.*?\}\}/g, "").trim();
      expect(source, `"${fixed}" should come from t()`).not.toContain(fixed);
    }
  });

  it.each(sources)("%s does not use innerHTML", (name, source) => {
    expect(source).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML/);
  });

  describe("data age notice", () => {
    const aged = (staleness) => viewModel({ concerts: [{ ...viewModel().concerts[1], staleness }] });
    const notice = () => container.querySelector(".data-age")?.textContent;

    it("shows the text in es and en, with plural", async () => {
      renderList(container, aged({ unit: "week", count: 3 }));
      expect(notice()).toBe("Comprobado hace 3 semanas");
      renderList(container, aged({ unit: "week", count: 1 }));
      expect(notice()).toBe("Comprobado hace 1 semana");
      await setLanguage("en", { storage: null });
      renderList(container, aged({ unit: "month", count: 2 }));
      expect(notice()).toBe("Checked 2 months ago");
      renderList(container, aged({ unit: "day", count: 1 }));
      expect(notice()).toBe("Checked 1 day ago");
    });

    it("the notice lives inside the provenance line, marked stale", () => {
      renderList(container, aged({ unit: "week", count: 3 }));
      expect(container.querySelector(".provenance.stale .data-age")).not.toBeNull();
    });

    it("no notice without staleness", () => {
      renderList(container, aged(null));
      expect(container.querySelector(".data-age")).toBeNull();
      renderList(container, viewModel());
      expect(container.querySelector(".data-age")).toBeNull();
    });
  });
});

describe("provenance line (BOLO-78)", () => {
  const one = (changes) => {
    renderList(container, viewModel({ concerts: [{ ...viewModel().concerts[0], isNext: false, daysLeft: null, artist: "Banda", ...changes }] }));
    return container.querySelector(".provenance");
  };
  const src = { source: "https://laganzua.net/a", sourceHost: "laganzua.net", sourceKind: "aggregator", checkedOn: "2026-12-03", checkedOnText: "3 dic" };

  it("date + source link + aggregator label", () => {
    const p = one(src);
    expect(p.textContent).toBe("Comprobado el 3 dic \u00b7 Fuente: laganzua.net (agregador)");
    const a = p.querySelector("a");
    expect(a.getAttribute("href")).toBe("https://laganzua.net/a");
    expect(a.getAttribute("rel")).toBe("noopener noreferrer");
    expect(a.getAttribute("target")).toBe("_blank");
    expect(a.getAttribute("aria-label").startsWith(a.textContent)).toBe(true);
  });
  it("direct source label", () => {
    expect(one({ ...src, sourceKind: "official" }).textContent).toContain("(fuente directa)");
  });
  it("without source only the date; without date only the source; neither: no line", () => {
    expect(one({ checkedOn: "2026-12-03", checkedOnText: "3 dic" }).textContent).toBe("Comprobado el 3 dic");
    expect(one({ source: src.source, sourceHost: src.sourceHost, sourceKind: "aggregator" }).textContent).toBe("Fuente: laganzua.net (agregador)");
    expect(one({})).toBeNull();
  });
  it("stale: notice and class; fresh: none", () => {
    const p = one({ ...src, staleness: { unit: "week", count: 3 } });
    expect(p.classList.contains("stale")).toBe(true);
    expect(p.textContent).toContain("Comprobado hace 3 semanas");
    expect(one(src).classList.contains("stale")).toBe(false);
  });
  it("english", async () => {
    await setLanguage("en", { storage: null });
    expect(one({ ...src, sourceKind: "official" }).textContent).toBe("Checked on 3 dic \u00b7 Source: laganzua.net (direct source)");
  });
  it("hostile text is never parsed as HTML", () => {
    const p = one({ ...src, sourceHost: '"><img src=x onerror=alert(1)>', artist: "<b>x</b>" });
    expect(p.querySelector("img")).toBeNull();
    expect(p.querySelector("b")).toBeNull();
  });
  it("the concert page shows it too", () => {
    renderConcertCard(container, { ...viewModel().concerts[0], isNext: false, ...src });
    expect(container.querySelector(".provenance a").textContent).toBe("laganzua.net");
  });
});

describe("concert states", () => {
  const one = (changes) => {
    renderList(container, viewModel({ concerts: [{ ...viewModel().concerts[0], isNext: false, daysLeft: null, ...changes }] }));
    return container.querySelector("li.concert");
  };

  it("without status: no label, normal tickets button (regression)", () => {
    const li = one({});
    expect(li.querySelector(".status")).toBeNull();
    expect(li.querySelector("a.tickets:not(.secondary)").textContent).toBe("Entradas");
    expect(li.classList.contains("concert--off")).toBe(false);
  });

  it.each([["sold_out", "Agotado"], ["cancelled", "Cancelado"], ["postponed", "Aplazado"], ["free", "Gratis"]])(
    "%s shows a visible text label", (status, text) => {
      const li = one({ status });
      const label = li.querySelector(`.status.status-${status}`);
      expect(label.textContent).toBe(text);
    });

  it.each(["cancelled", "postponed"])("%s: no tickets link, dimmed, no add-to-calendar, share stays", (status) => {
    const li = one({ status });
    expect(li.querySelector("a.tickets")).toBeNull();
    expect(li.classList.contains("concert--off")).toBe(true);
    expect(li.querySelector(".add-to-calendar, .google-calendar")).toBeNull();
    expect(li.querySelector("button.share")).not.toBeNull();
  });

  it("sold_out: secondary link with sold-out text, still pointing to the url; no link without url", () => {
    const a = one({ status: "sold_out" }).querySelector("a.tickets.secondary");
    expect(a.textContent).toBe("Entradas agotadas");
    expect(a.getAttribute("href")).toBe("https://entradas.example/x");
    expect(one({ status: "sold_out", ticketUrl: null }).querySelector("a.tickets")).toBeNull();
  });

  it("free keeps the tickets button and the calendar actions", () => {
    const li = one({ status: "free" });
    expect(li.querySelector("a.tickets:not(.secondary)")).not.toBeNull();
    expect(li.querySelector(".add-to-calendar")).not.toBeNull();
  });

  it("an unknown status renders no label", () => {
    expect(one({ status: "raro" }).querySelector(".status")).toBeNull();
  });

  it("labels are English in en", () => {
    setLanguage("en", { storage: null });
    expect(one({ status: "sold_out" }).querySelector(".status").textContent).toBe("Sold out");
  });
});

describe("renderList: price", () => {
  const price = { text: "18 \u20ac \u2013 25 \u20ac", feesText: "+ gastos de gestion", doorText: "22 \u20ac en taquilla" };
  const render = (concerts) => {
    renderList(container, viewModel({ concerts }), {});
    return [...container.querySelectorAll(".concert")];
  };
  const make = (extra) => ({ ...viewModel().concerts[0], ...extra });

  it("shows the amount, fees and box office as text before the tickets link", () => {
    const [li] = render([make({ price })]);
    const node = li.querySelector(".price");
    expect(node.textContent).toContain(price.text);
    expect(node.textContent).toContain(price.feesText);
    expect(node.textContent).toContain(price.doorText);
    expect(node.compareDocumentPosition(li.querySelector("a.tickets")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("splits the price into spans joined by a middle dot (same textContent)", () => {
    const [li] = render([make({ price })]);
    const node = li.querySelector(".price");
    expect(node.querySelector(".price-amount").textContent).toBe(price.text);
    expect(node.querySelector(".price-fees").textContent).toBe(price.feesText);
    expect(node.querySelector(".price-door").textContent).toBe(price.doorText);
    expect(node.textContent).toBe(`${price.text} \u00b7 ${price.feesText} \u00b7 ${price.doorText}`);
  });

  it("omits the spans of missing parts", () => {
    const [li] = render([make({ price: { text: "Desde 19,80 \u20ac", feesText: null, doorText: null } })]);
    const node = li.querySelector(".price");
    expect(node.textContent).toBe("Desde 19,80 \u20ac");
    expect(node.querySelector(".price-fees")).toBeNull();
    expect(node.querySelector(".price-door")).toBeNull();
  });

  it("does not parse the price as HTML", () => {
    const [li] = render([make({ price: { text: "<img src=x onerror=alert(1)>", feesText: null, doorText: null } })]);
    expect(li.querySelector(".price img")).toBeNull();
    expect(li.querySelector(".price").textContent).toBe("<img src=x onerror=alert(1)>");
  });

  it("without price shows the pending text", () => {
    const [li] = render([make({ price: null })]);
    const node = li.querySelector(".price.price-pending");
    expect(node.textContent).toBe(es.pricePending);
  });

  it("free and cancelled concerts show neither price nor pending text", () => {
    const items = render([make({ price: null, status: "free" }), make({ price: null, status: "cancelled" })]);
    for (const li of items) expect(li.querySelector(".price")).toBeNull();
  });
});

describe("search without results", () => {
  it("empty list with ?q offers the suggest-a-band link", () => {
    renderList(container, viewModel(), { filters: { q: "zzz" } });
    const empty = container.querySelector("#no-concerts");
    expect(empty.hidden).toBe(false);
    const a = empty.querySelector("a.suggest-band");
    expect(a.getAttribute("href")).toContain("/sugerir?name=zzz");
    expect(a.hasAttribute("data-link")).toBe(true);
  });
});

describe("BOLO-75: venue_changed, confirmed, updated line and history", () => {
  const one = (changes) => {
    renderList(container, viewModel({ concerts: [{ ...viewModel().concerts[0], isNext: false, daysLeft: null, ...changes }] }));
    return container.querySelector("li.concert");
  };

  it("venue_changed: visible badge with the previous venue as text and the tickets link stays", () => {
    const li = one({ status: "venue_changed", statusLabel: "Cambio de sala", previousVenue: "Sala Vieja" });
    const badge = li.querySelector(".status-venue_changed");
    expect(badge.textContent).toContain("Cambio de sala");
    expect(badge.textContent).toContain("Antes: Sala Vieja");
    expect(li.querySelector("a.tickets:not(.secondary)")).not.toBeNull();
    expect(li.classList.contains("concert--off")).toBe(false);
  });

  it("venue_changed without previous venue: only the label; confirmed has its label", () => {
    expect(one({ status: "venue_changed" }).querySelector(".status-venue_changed").textContent).not.toContain("Antes");
    expect(one({ status: "confirmed" }).querySelector(".status-confirmed").textContent).toBe("Confirmado");
  });

  it("previous venue is plain text, never HTML", () => {
    const badge = one({ status: "venue_changed", previousVenue: "<img src=x onerror=alert(1)>" }).querySelector(".status-venue_changed");
    expect(badge.querySelector("img")).toBeNull();
  });

  it("'Actualizado el' needs a history", () => {
    const history = [{ on: "2026-12-01", change: "venue", from: "A", to: "B" }];
    expect(one({ updatedOn: "2026-12-01", history }).querySelector(".updated-on").textContent).toMatch(/^Actualizado el .*2026/);
    expect(one({ updatedOn: "2026-12-01" }).querySelector(".updated-on")).toBeNull();
  });

  it("the card in the listing has no history list", () => {
    expect(one({ updatedOn: "2026-12-01", history: [{ on: "2026-12-01", change: "venue", from: "A", to: "B" }] }).querySelector("details.history")).toBeNull();
  });

  it("concert page: full history inside <details>, as text", () => {
    const history = [
      { on: "2026-12-01", change: "status", from: null, to: "venue_changed" },
      { on: "2026-11-20", change: "venue", from: "Sala <b>Vieja</b>", to: "Sala Nueva" },
    ];
    renderConcertCard(container, { ...viewModel().concerts[0], isNext: false, updatedOn: "2026-12-01", history });
    const details = container.querySelector("details.history");
    expect(details.querySelector("summary").textContent).toBe(es.historyHeading);
    const items = [...details.querySelectorAll("li")];
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toContain("Cambio de sala");
    expect(items[1].textContent).toContain("Sala <b>Vieja</b>");
    expect(details.querySelector("b")).toBeNull();
    renderConcertCard(container, { ...viewModel().concerts[0], isNext: false, history: [] });
    expect(container.querySelector("details.history")).toBeNull();
  });
});
