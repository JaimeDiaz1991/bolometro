// Instagram profile kit (BOLO-203): 5 PNGs and perfil.json in rrss/perfil/ (git-ignored).
// Bolazo (scripts/marca/bolazo.mjs) and the brand colors; drawn with Playwright's Chromium.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { COLORS, profileSvg, SCENES, scenePose } from "./marca/bolazo.mjs";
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

// Cover word, scene of Bolazo and ink that reads on the scene background.
const COVERS = {
  agenda: ["groupie", COLORS.ink],
  entradas: ["pase", COLORS.ink],
  rumores: ["reojo", COLORS.cream],
  web: ["saludo", COLORS.ink],
};

// Scene and word fit the central 800 px circle Instagram uses as the highlight cover.
function highlightSvg(word) {
  const [scene, color] = COVERS[word];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920">
<rect width="1080" height="1920" fill="${SCENES[scene].bg}"/>${scenePose(scene, "translate(540 780) scale(.6)")}
<text x="540" y="1240" dy="0.36em" text-anchor="middle" font-family="Anton" font-size="130" fill="${color}">${word.toUpperCase()}</text></svg>`;
}

export function images() {
  return [
    { file: "foto-perfil.png", width: 1080, height: 1080, svg: profileSvg() },
    ...HIGHLIGHTS.map((word) => ({
      file: `destacada-${word}.png`,
      width: 1080,
      height: 1920,
      svg: highlightSvg(word),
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
