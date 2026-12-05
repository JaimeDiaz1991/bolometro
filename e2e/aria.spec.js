// Instantáneas ARIA de los componentes con nombres accesibles. Solo escritorio claro: la estructura no cambia con el tema.
// No existen ni el menú «⋯» ni un diálogo de compartir: compartir es un botón (Web Share API o copia del enlace con aviso en una región role=status).
import { test, expect } from "@playwright/test";
import { open, realTargets, seedStorage } from "./helpers/page.js";

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "estructura ARIA solo en desktop-light");
  await seedStorage(page);
});

test("tarjeta de concierto: acciones con grupo, sala, ciudad y fecha en el nombre", async ({ page }) => {
  await open(page, "/");
  // Escritorio (contenedor ancho, BOLO-91): las acciones salen en línea y el botón «⋯» no existe en el árbol de accesibilidad
  const card = page.locator(".concert").first();
  await expect(card).toMatchAriaSnapshot(`
    - listitem:
      - group
      - link /.+/:
        - /url: /^\\/bands\\/.+/
      - button /Añadir .+ a favoritos/
      - list:
        - listitem:
          - group "Añadir al calendario":
            - 'button /.+: añadir al calendario el concierto de .+ en .+, .+/'
            - 'link /Añadir a Google Calendar: concierto de .+ en .+, .+/'
        - listitem:
          - button /Compartir concierto de .+ en .+, .+/: Compartir
  `);
  await expect(card.locator("button.more-actions")).toBeHidden();
});

test("calendario: navegación con el mes destino, días con botón y tabla con nombre", async ({ page }) => {
  await open(page, "/");
  await expect(page.locator("section.calendar").first()).toMatchAriaSnapshot(`
    - 'button /Mes anterior: .+ de .+/': ‹
    - heading /.+ de .+/ [level=2]
    - 'button /Mes siguiente: .+ de .+/': ›
    - table "Calendario de conciertos":
      - rowgroup:
        - row "lun mar mié jue vie sáb dom":
          - columnheader "lun"
          - columnheader "dom"
  `);
  const day = page.locator("section.calendar button.has-concert").first();
  await expect(day).toHaveAttribute("aria-pressed", "false");
  await day.click();
  await expect(day).toHaveAttribute("aria-pressed", "true");
  await expect(day).toBeFocused();
});

test("filtros: formulario de búsqueda con selects etiquetados y botones", async ({ page }) => {
  await open(page, "/");
  await expect(page.getByRole("search", { name: "Filtrar conciertos" })).toMatchAriaSnapshot(`
    - search "Filtrar conciertos":
      - combobox "Estilo"
      - combobox "Ciudad"
      - combobox "Mes"
      - button "Solo favoritos"
      - button "Quitar filtros"
  `);
});

test("cabecera y pie: marca, navegación y enlace de accesibilidad", async ({ page }) => {
  await open(page, "/");
  await expect(page.locator("header")).toMatchAriaSnapshot(`
    - link "Bolómetro":
      - /url: /
    - navigation "Bolómetro":
      - link "Conciertos"
      - link "Mis favoritos"
  `);
  await expect(page.locator("#site-footer")).toMatchAriaSnapshot(`
    - paragraph:
      - link "Accesibilidad":
        - /url: /accesibilidad
  `);
  await expect(page.locator(".site-nav a[href='/']")).toHaveAttribute("aria-current", "page");
});

test("compartir: botón sin diálogo; el resultado se anuncia en una región de estado", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page, "/");
  await page.evaluate(() => Object.defineProperty(navigator, "share", { value: undefined, configurable: true }));
  await expect(page.locator("dialog, [role=dialog], [role=menu]")).toHaveCount(0);
  await page.locator("button.share").first().click();
  await expect(page.locator(".share-status").first()).toHaveText("Enlace copiado");
});

test("un solo h1 por ruta y el foco va al h1 al navegar por enlace", async ({ page, request }) => {
  const targets = await realTargets(request);
  for (const path of ["/", `/bands/${targets.band}`, `/styles/${targets.style}`, "/favorites", `/conciertos/${targets.concert}`, "/accesibilidad"]) {
    await open(page, path);
    await expect(page.locator("h1"), path).toHaveCount(1);
    await expect(page.locator("h1"), path).not.toBeEmpty();
  }
  await open(page, "/");
  await page.getByRole("link", { name: "Accesibilidad", exact: true }).click();
  await expect(page).toHaveURL(/\/accesibilidad$/);
  await expect(page.locator("h1")).toBeFocused();
  await expect(page.locator("h1")).toHaveText("Declaración de accesibilidad");
  await expect(page.getByRole("link", { name: "Accesibilidad", exact: true })).toHaveAttribute("aria-current", "page");
});
