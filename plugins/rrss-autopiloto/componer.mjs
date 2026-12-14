// Composes slides (background + HTML template) into JPEGs and fails if any text does not fit. See CONTRATOS.md.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const dataUrl = (path, type) => `data:${type};base64,${readFileSync(path).toString("base64")}`;

export function findBackground(dir, id) {
  return ["jpg", "png"].map((ext) => join(dir, `${id}.${ext}`)).find((path) => existsSync(path));
}

export async function rasterize(browser, html, size = 500) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0}svg,div{display:block;width:100vw;height:100vh}</style>${html}`);
  const png = await page.screenshot();
  await page.close();
  return png;
}

export async function compose(browser, { slides, outDir, css, fonts, width = 1080, height = 1350, margin = 64 }) {
  mkdirSync(outDir, { recursive: true });
  const faces = fonts
    .map((f) => `@font-face{font-family:"${f.family}";font-weight:${f.weight};src:url(${dataUrl(f.path, "font/woff2")})}`)
    .join("");
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const files = [];
  try {
    for (const { id, html, background } of slides) {
      const bg = background
        ? `<img class="bg" alt="" src="${dataUrl(background, background.endsWith("png") ? "image/png" : "image/jpeg")}">`
        : "";
      await page.setContent(`<style>${faces}*{box-sizing:border-box;margin:0;padding:0}
.frame{position:relative;width:${width}px;height:${height}px;overflow:hidden}
.bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}${css}</style>
<div class="frame">${bg}${html}</div>`);
      const problems = await page.evaluate(async ({ families, width, height, margin }) => {
        for (const font of families) {
          if ((await document.fonts.load(font)).length === 0) return [`font not loaded: ${font}`];
        }
        await document.fonts.ready;
        // [data-fit] shrinks its type until it fits on the line.
        for (const node of document.querySelectorAll("[data-fit]")) {
          let size = parseFloat(getComputedStyle(node).fontSize);
          while (node.scrollWidth > node.clientWidth && size > 28) node.style.fontSize = `${(size -= 2)}px`;
        }
        return [...document.querySelectorAll("[data-text]")]
          .filter((node) => {
            const box = node.getBoundingClientRect();
            return node.scrollWidth > node.clientWidth || box.left < margin || box.top < margin ||
              box.right > width - margin || box.bottom > height - margin;
          })
          .map((node) => node.textContent.trim());
      }, { families: fonts.map((f) => `${f.weight} 40px "${f.family}"`), width, height, margin });
      if (problems.length) throw new Error(`${id}: text does not fit: ${problems.join(" | ")}`);
      const path = join(outDir, `${id}.jpg`);
      await page.screenshot({ path, type: "jpeg", quality: 90 });
      files.push(path);
    }
  } finally {
    await page.close();
  }
  return files;
}
