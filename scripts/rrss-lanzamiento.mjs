// Instagram launch carousel (BOLO-206).
//   node scripts/rrss-lanzamiento.mjs fondos [--dry-run] [--final]   backgrounds (Workers AI)
//   node scripts/rrss-lanzamiento.mjs [--out dir]                    6 JPEGs (needs `npm run build`)
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { compose, findBackground, rasterize } from "../plugins/rrss-autopiloto/componer.mjs";
import { DRAFT_MODEL, FINAL_MODEL, generateBackgrounds } from "../plugins/rrss-autopiloto/fondos.mjs";
import { css, slides } from "../rrss/lanzamiento/plantillas.mjs";
import { oklchToRgb, parseOklch } from "./color.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path, encoding = "utf8") => readFileSync(join(root, path), encoding);
const json = (path) => JSON.parse(read(path));
const DIR = join(root, "rrss", "lanzamiento");
const TOP = { cities: 7, bands: 5, styles: 5 };

export function palette() {
  const { color } = json("tokens/color.tokens.json");
  const find = (node, name) => node?.[name]?.$value ??
    Object.values(node ?? {}).filter((v) => typeof v === "object").map((v) => find(v, name)).find(Boolean);
  return Object.fromEntries(["paper", "ink", "red"].map((name) => [name, find(color, name)]));
}

// Image models do not read oklch(), so prompts get the same token colors as hex.
function toHex(value) {
  const channels = oklchToRgb(parseOklch(value)); // 0..1
  return `#${channels.map((c) => Math.round(c * 255).toString(16).padStart(2, "0")).join("")}`;
}

export function prompts() {
  const colors = palette();
  return json("rrss/lanzamiento/prompts.json").slides.map((slide) => ({
    ...slide,
    prompt: slide.prompt.replace(/\{(paper|ink|red)\}/g, (_, name) => toHex(colors[name])),
  }));
}

// The logo recolored with the tokens.
function logo() {
  const { paper, red } = palette();
  const svg = read("web/public/logo.svg");
  const background = svg.match(/<rect[^>]*rx="22"[^>]*fill="([^"]+)"/)?.[1];
  const foreground = svg.match(/<circle[^>]*fill="([^"]+)"/)?.[1];
  if (!background || !foreground) throw new Error("web/public/logo.svg has changed: check logo()");
  return svg.replaceAll(background, red).replaceAll(foreground, paper);
}

// Cities and bands with most upcoming concerts (ties: alphabetical).
export function carouselData(today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" })) {
  const cities = new Map();
  const bands = new Map();
  const styles = new Map();
  const add = (map, key) => map.set(key, (map.get(key) ?? 0) + 1);
  for (const file of readdirSync(join(root, "data/bands"))) {
    const band = json(`data/bands/${file}`);
    for (const concert of band.concerts) {
      if (concert.date < today || ["cancelled", "postponed"].includes(concert.status)) continue;
      add(cities, concert.area ?? concert.city);
      add(bands, band.name);
      for (const style of new Set([band.styles.primary, ...[band.styles.secondary ?? []].flat()])) add(styles, style);
    }
  }
  const ranked = (map) => [...map].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es")).map(([key]) => key);
  const styleNames = new Map(json("data/styles.json").styles.map((s) => [s.slug, s.name.es]));
  return {
    cities: ranked(cities).slice(0, TOP.cities),
    moreCities: Math.max(0, cities.size - TOP.cities),
    bands: ranked(bands).slice(0, TOP.bands),
    moreBands: Math.max(0, bands.size - TOP.bands),
    styles: ranked(styles).slice(0, TOP.styles).map((slug) => styleNames.get(slug) ?? slug),
  };
}

// Real screenshot of the built web, served by the Worker handler without opening a server.
async function webShot(browser) {
  const dist = join(root, "dist");
  if (!existsSync(join(dist, "index.html"))) throw new Error("Run `npm run build` first");
  const { runnerImport } = await import("vite");
  const { module } = await runnerImport(join(root, "worker/index.js"));
  const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css",
    ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
  const env = {
    ASSETS: {
      async fetch(request) {
        let file = join(dist, new URL(request.url).pathname);
        if (!existsSync(file) || statSync(file).isDirectory()) file = join(dist, "index.html");
        return new Response(readFileSync(file), { headers: { "content-type": types[extname(file)] ?? "application/octet-stream" } });
      },
    },
  };
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    locale: "es-ES", reducedMotion: "reduce", colorScheme: "light",
  });
  const base = "http://bolometro.test";
  await context.route("**/*", async (route) => {
    const url = route.request().url();
    if (!url.startsWith(base)) return route.abort();
    const res = await module.default.fetch(new Request(url), env, { waitUntil() {} });
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: Buffer.from(await res.arrayBuffer()) });
  });
  const page = await context.newPage();
  await page.goto(`${base}/`, { waitUntil: "networkidle" });
  // The filter sheet only holds cities: style chips and the "Dates" button live on the page.
  await page.locator("#filter-style").evaluate((node) => node.scrollIntoView({ block: "start" }));
  await page.evaluate(() => window.scrollBy(0, -160));
  await page.evaluate(() => document.fonts.ready);
  const png = await page.screenshot();
  await context.close();
  return `data:image/png;base64,${png.toString("base64")}`;
}

export async function generate(browser, { outDir = join(DIR, "salida"), data = carouselData(), shot, backgrounds = join(DIR, "fondos") } = {}) {
  const grain = `data:image/svg+xml;base64,${read("web/public/grain.svg", "base64")}`;
  const font = (family, weight) => ({
    family, weight,
    path: join(root, "web/public/fonts", `${family.toLowerCase()}-latin-${weight}-normal.woff2`),
  });
  const list = slides({ texts: json("rrss/lanzamiento/textos.json"), data, logo: logo(), shot });
  return compose(browser, {
    slides: list.map((slide) => ({ ...slide, background: findBackground(backgrounds, slide.id) })),
    outDir,
    css: `${css({ ...palette(), grain })}.logo svg{width:100%;height:100%}`,
    fonts: [font("Anton", 400), font("Archivo", 700), font("Archivo", 800)],
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { out: { type: "string" }, final: { type: "boolean" }, "dry-run": { type: "boolean" } },
  });
  const { chromium } = await import("@playwright/test");
  if (positionals[0] === "fondos") {
    const dryRun = values["dry-run"];
    let references = [];
    if (!dryRun) {
      const browser = await chromium.launch();
      const swatches = Object.values(palette()).map((c) => `<div style="background:${c};height:33.4vh"></div>`).join("");
      references = [await rasterize(browser, logo()), await rasterize(browser, swatches)];
      await browser.close();
    }
    const plan = await generateBackgrounds({
      slides: prompts(), outDir: join(DIR, "fondos"), model: values.final ? FINAL_MODEL : DRAFT_MODEL, references, dryRun,
    });
    console.log(dryRun ? JSON.stringify(plan, null, 2) : `${plan.length} backgrounds in ${join(DIR, "fondos")}`);
  } else {
    const browser = await chromium.launch();
    try {
      const files = await generate(browser, { outDir: values.out, shot: await webShot(browser) });
      console.log(files.join("\n"));
    } finally {
      await browser.close();
    }
  }
}
