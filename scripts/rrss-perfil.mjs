// Instagram profile kit (BOLO-203): 5 PNGs and perfil.json in rrss/perfil/ (git-ignored).
// Colors from tokens/color.tokens.json (light mode) and the logo; drawn with Playwright's Chromium.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { SITE_ORIGIN } from "../web/src/site.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (path, encoding = "utf8") => readFileSync(join(root, path), encoding);

export const OUT_DIR = join(root, "rrss", "perfil");
export const HIGHLIGHTS = ["agenda", "entradas", "rumores", "web"];
export const LIMITS = { name: 64, bio: 150 };

export function buildProfile(origin = SITE_ORIGIN) {
  // Spanish texts live in a data file: code stays English-only.
  return { ...JSON.parse(read("rrss/perfil/textos.json")), link: `${origin}/?ref=instagram` };
}

function colors() {
  const tokens = JSON.parse(read("tokens/color.tokens.json"));
  const find = (node, name) => {
    if (node === null || typeof node !== "object") return undefined;
    if (node[name]?.$value) return node[name].$value;
    for (const child of Object.values(node)) {
      const found = find(child, name);
      if (found) return found;
    }
    return undefined;
  };
  return Object.fromEntries(["paper", "ink", "red"].map((name) => [name, find(tokens, name)]));
}

// The logo without its rounded background, tinted paper, on the logo's own red.
// The viewBox centers the drawing (50,52) and keeps its corners within 80% of the crop circle.
function photoSvg({ paper }) {
  const logo = read("web/public/logo.svg");
  const background = logo.match(/<rect[^>]*rx="22"[^>]*fill="([^"]+)"[^>]*\/>/);
  const foreground = logo.match(/<circle[^>]*fill="([^"]+)"/);
  if (!background || !foreground) throw new Error("web/public/logo.svg has changed: check photoSvg");
  const drawing = logo
    .slice(logo.indexOf(">") + 1, logo.lastIndexOf("</svg>"))
    .replace(background[0], "")
    .replaceAll(foreground[1], paper);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1080" viewBox="-13.5 -11.5 127 127">
<rect x="-13.5" y="-11.5" width="127" height="127" fill="${background[1]}"/>${drawing}</svg>`;
}

// The word fits the central 800 px circle Instagram uses as the highlight cover.
function highlightSvg(word, background, { paper }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
<rect width="1080" height="1920" fill="${background}"/>
<text x="540" y="960" dy="0.36em" text-anchor="middle" font-family="Anton" font-size="170" fill="${paper}">${word.toUpperCase()}</text></svg>`;
}

export function images() {
  const palette = colors();
  return [
    { file: "foto-perfil.png", width: 1080, height: 1080, svg: photoSvg(palette) },
    ...HIGHLIGHTS.map((word, i) => ({
      file: `destacada-${word}.png`,
      width: 1080,
      height: 1920,
      svg: highlightSvg(word, i % 2 === 0 ? palette.ink : palette.red, palette),
    })),
  ];
}

export async function generate(browser, outDir = OUT_DIR) {
  mkdirSync(outDir, { recursive: true });
  const font = read("web/public/fonts/anton-latin-400-normal.woff2", "base64");
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  for (const { file, width, height, svg } of images()) {
    await page.setViewportSize({ width, height });
    await page.setContent(`<style>@font-face{font-family:Anton;src:url(data:font/woff2;base64,${font})}
body{margin:0}svg{display:block}</style>${svg}`);
    // Fail rather than silently draw with a fallback font.
    await page.evaluate(async () => {
      const loaded = await document.fonts.load("170px Anton");
      if (loaded.length === 0) throw new Error("Anton did not load");
    });
    await page.screenshot({ path: join(outDir, file) });
  }
  await page.close();
  writeFileSync(join(outDir, "perfil.json"), `${JSON.stringify(buildProfile(), null, 2)}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch();
  try {
    await generate(browser);
  } finally {
    await browser.close();
  }
  console.log(`Kit generated in ${OUT_DIR}`);
}
