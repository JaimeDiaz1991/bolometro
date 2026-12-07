// WCAG 2.5.8 (áreas táctiles de al menos 24x24 px), 2.4.11 (foco no oculto) y 1.4.10 (reflow a 320 px).
// Axe ya lleva `target-size`; estos tests lo hacen explícito y cubren el reflow y el foco.
import { test, expect } from "@playwright/test";
import { open, realTargets, seedStorage } from "./helpers/page.js";

const MIN = 24;

// Exención de WCAG 2.5.8 «en línea»: los enlaces dentro de texto corrido (p, li o span con más texto que el enlace, p. ej. «Fuente: <enlace> (directo)») se excluyen.
// Los botones y los enlaces que son un control propio (nav, acciones de tarjeta, pie) sí se miden.
async function smallTargets(page) {
  return page.evaluate((min) => {
    const inline = (el) => {
      if (el.tagName !== "A") return false;
      const parent = el.parentElement;
      if (!parent || !["P", "LI", "SPAN"].includes(parent.tagName)) return false;
      const own = [...parent.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent.trim()).join("");
      return own.length > 0;
    };
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && style.visibility !== "hidden";
    };
    return [...document.querySelectorAll("button, a[href], [role=button], input:not([type=hidden]), select")]
      .filter((el) => visible(el) && !inline(el) && !el.closest(".skip-link"))
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ r }) => r.width < min || r.height < min)
      .map(({ el, r }) => `${el.tagName.toLowerCase()}.${el.className} "${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 40)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
  }, MIN);
}

test("áreas táctiles de 24x24 px o más", async ({ page, request }) => {
  const targets = await realTargets(request);
  await seedStorage(page, { favorites: [targets.band] });
  for (const path of ["/", `/bands/${targets.band}`, `/conciertos/${targets.concert}`, "/favorites", "/accesibilidad"]) {
    await open(page, path);
    expect(await smallTargets(page), path).toEqual([]);
  }
});

test("reflow a 320 px sin scroll horizontal", async ({ page, request }) => {
  const targets = await realTargets(request);
  await seedStorage(page);
  await page.setViewportSize({ width: 320, height: 640 });
  for (const path of ["/", `/conciertos/${targets.concert}`, "/accesibilidad"]) {
    await open(page, path);
    const { scroll, client } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
    expect(scroll, path).toBeLessThanOrEqual(client);
  }
});

test("con el aviso de analítica visible, el foco por teclado no queda tapado", async ({ page }) => {
  await seedStorage(page, { consent: null });
  await open(page, "/");
  await expect(page.locator(".consent-banner")).toHaveCount(0); // no sale al cargar
  await page.locator("button.fav").first().click(); // primer favorito
  await expect(page.locator(".consent-banner")).toBeVisible();
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Tab");
    const covered = await page.evaluate(() => {
      const active = document.activeElement;
      if (!active || active === document.body) return null;
      active.scrollIntoView({ block: "nearest" }); // el navegador ya lo hace al enfocar; se repite para medir tras el scroll
      const r = active.getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return top && (active === top || active.contains(top) || top.contains(active)) ? false : `${top?.className ?? "fuera"} cubre a ${active.outerHTML.slice(0, 140)}`;
    });
    expect(covered, `Tab ${i + 1}`).not.toBeTruthy();
  }
});
