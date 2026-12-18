// Instantáneas ARIA de los componentes con nombres accesibles. Solo escritorio claro: la estructura no cambia con el tema.
// No existen ni el menú «⋯» ni un diálogo de compartir: compartir es un botón (Web Share API o copia del enlace con aviso en una región role=status).
import { test, expect } from "./helpers/test.js";
import { open, fixtureTargets, seedStorage } from "./helpers/page.js";

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop-light", "estructura ARIA solo en desktop-light");
  await seedStorage(page);
});

test("tarjeta de concierto: fecha, grupo, fuente, favorito y menú «Más acciones» con nombre", async ({ page }) => {
  await open(page, "/");
  await expect(page.locator(".concert").first()).toMatchAriaSnapshot(`
    - listitem:
      - group /.+/
      - heading /.+/ [level=3]:
        - link /.+/:
          - /url: /^\\/bands\\/.+/
      - link /.+, fuente del concierto de .+ en .+/:
        - /url: /^https:.+/
      - button /Añadir .+ a favoritos/
      - 'button /Más acciones: concierto de .+ en .+, .+/'
  `);
});

test("fechas: botón, días con nombre y flechas con el mes destino", async ({ page }) => {
  await open(page, "/");
  await page.locator("#dates-toggle").click();
  await expect(page.getByRole("dialog", { name: "Fechas" })).toBeVisible();
  await expect(page.locator("#dates-next")).toHaveAccessibleName(/Mes siguiente: .+ de .+/);
  const day = page.locator("#dates-panel .picker-day.has-concert").first();
  await expect(day).toHaveAccessibleName(/\d+ de .+, hay conciertos/);
  await day.click();
  await expect(day).toHaveAttribute("aria-pressed", "true");
  await expect(day).toBeFocused();
});

test("filtros: barra de búsqueda, chips y panel con controles etiquetados", async ({ page }) => {
  await open(page, "/");
  await expect(page.getByRole("search", { name: "Filtrar conciertos" })).toMatchAriaSnapshot(`
    - search "Filtrar conciertos":
      - combobox "Buscar grupo, sala o ciudad"
      - 'button /Fechas: .+/'
      - button "Filtros"
  `);
  await expect(page.getByRole("group", { name: "Estilo" }).getByRole("button", { name: "Todos los estilos" })).toHaveAttribute("aria-pressed", "true");
  await page.locator("#filters-toggle").click();
  await expect(page.locator("#filters-panel")).toMatchAriaSnapshot(`
    - dialog "Filtros":
      - heading "Filtros"
      - button "Cerrar"
      - group "Ciudad":
        - button "Todas las ciudades" [pressed]
      - button /Solo favoritos/ [disabled]
      - button "Quitar filtros" [disabled]
      - button /Ver \\d+ conciertos/
  `);
});

test("cabecera y pie: marca, navegación y enlace de accesibilidad", async ({ page }) => {
  // El contador de Entradas sale del fixture: una venta abre el 11/12, dentro de la semana de FIXED_NOW
  await open(page, "/");
  await expect(page.locator("header")).toMatchAriaSnapshot(`
    - paragraph: /Agenda de conciertos.+/
    - navigation "Bolómetro":
      - link "Agenda":
        - /url: /
      - link "Entradas 1 venta esta semana":
        - /url: /entradas
      - link "Favoritos":
        - /url: /favorites
      - button "Buscar"
    - group "Idioma":
      - button "ES" [pressed]
      - button "EN (English)": EN
    - heading "Bolómetro — Próximos conciertos" [level=1]
  `);
  await expect(page.locator("#site-footer")).toMatchAriaSnapshot(`
    - paragraph:
      - link "Accesibilidad":
        - /url: /accesibilidad
  `);
  await expect(page.locator(".site-nav a[href='/']")).toHaveAttribute("aria-current", "page");
});

test("compartir: sin navigator.share abre un diálogo; el resultado se anuncia en una región de estado", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page, "/");
  await page.evaluate(() => Object.defineProperty(navigator, "share", { value: undefined, configurable: true }));
  await expect(page.locator("dialog[open], [role=menu]")).toHaveCount(0);
  await page.locator("button.more-actions").first().click();
  await page.locator("button.share").first().click();
  await page.locator("dialog[open] .share-copy").click();
  await expect(page.locator("dialog[open] [role=status]")).toHaveText("Enlace copiado");
});

test("un solo h1 por ruta y el foco va al h1 al navegar por enlace", async ({ page }) => {
  const targets = fixtureTargets();
  for (const path of ["/", `/bands/${targets.band}`, `/styles/${targets.style}`, "/favorites", `/conciertos/${targets.concert}`, "/accesibilidad"]) {
    await open(page, path);
    await expect(page.locator("h1"), path).toHaveCount(1);
    await expect(page.locator("h1"), path).not.toBeEmpty();
  }
  await open(page, "/");
  await page.getByRole("link", { name: "Accesibilidad", exact: true }).click();
  await expect(page).toHaveURL(/\/accesibilidad$/);
  await expect(page.locator("h1")).toBeFocused();
  await expect(page.locator("h1")).toContainText("Declaración de accesibilidad");
  await expect(page.getByRole("link", { name: "Accesibilidad", exact: true })).toHaveAttribute("aria-current", "page");
});
