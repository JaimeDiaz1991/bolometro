// @vitest-environment happy-dom
// BOLO-179: saved agenda (notice, past concerts removed), registration and offline page.
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { fetchConcerts } from "../web/src/api.js";
import { loadAndRender } from "../web/src/app.js";
import { initI18n, t } from "../web/src/i18n.js";
import { registerServiceWorker } from "../web/src/sw-register.js";

const concert = (date) => ({ band: "B", date, venue: "V", city: "C", source: "https://example.test" });
const answer = (offline) => async () => new Response(
  JSON.stringify({ updated_on: "2000-01-01", concerts: [concert("2000-01-01"), concert("2999-01-01")] }),
  { headers: offline ? { "x-bolo-offline": "1" } : {} });

describe("saved agenda", () => {
  it("marks the copy and removes past concerts only when offline", async () => {
    const copy = await fetchConcerts(answer(true));
    expect(copy.offline).toBe(true);
    expect(copy.concerts.map((c) => c.date)).toEqual(["2999-01-01"]);
    const live = await fetchConcerts(answer(false));
    expect(live.offline).toBeUndefined();
    expect(live.concerts).toHaveLength(2);
  });

  it("shows the notice only for the copy", async () => {
    initI18n();
    for (const offline of [true, false]) {
      const box = document.createElement("div");
      document.body.replaceChildren(box);
      await loadAndRender(box, () => fetchConcerts(answer(offline)));
      expect(box.querySelector(".stale")?.textContent.includes(t("offlineCopy")) ?? false).toBe(offline);
    }
  });
});

describe("registration and offline page", () => {
  it("registers /sw.js once the page is loaded, swallowing errors", async () => {
    const register = vi.fn(() => Promise.reject(new Error("no")));
    registerServiceWorker({ serviceWorker: { register } });
    await Promise.resolve();
    expect(register).toHaveBeenCalledWith("/sw.js");
    expect(() => registerServiceWorker({})).not.toThrow();
  });

  it("offline page is bilingual with nothing inline", () => {
    const html = readFileSync("web/public/offline.html", "utf-8");
    expect(html).toContain('lang="es"');
    expect(html).toContain('lang="en"');
    expect(html).not.toMatch(/<script|<style|\sstyle=|\son\w+=/);
  });
});
