// BOLO-97: size of the JS and CSS in dist/assets (raw and gzip). Usage: node scripts/bundle-size.mjs [--max-js N] [--max-css N]
// Limits are gzip bytes (what is transferred), not raw bytes.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

/** Assets that index.html loads up front (script, modulepreload, stylesheet); lazy chunks are not part of it (BOLO-170). */
export function initialAssets(distDir = "dist") {
  const file = join(distDir, "index.html");
  if (!existsSync(file)) return null;
  const html = readFileSync(file, "utf8");
  return new Set([...html.matchAll(/(?:src|href)="\/assets\/([^"]+\.(?:js|css))"/g)].map((m) => m[1]));
}

export function measureAssets(distDir = "dist", { only = null } = {}) {
  const out = { js: { raw: 0, gzip: 0, files: 0 }, css: { raw: 0, gzip: 0, files: 0 } };
  const dir = join(distDir, "assets");
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const kind = name.endsWith(".js") ? "js" : name.endsWith(".css") ? "css" : null;
    if (!kind || (only && !only.has(name))) continue;
    const bytes = readFileSync(join(dir, name));
    out[kind].raw += bytes.length;
    out[kind].gzip += gzipSync(bytes, { level: 9 }).length;
    out[kind].files++;
  }
  return out;
}

/** Budget errors (empty if everything fits). */
export function checkBudget(m, { maxJs, maxCss }) {
  const errors = [];
  if (maxJs !== undefined && m.js.gzip > maxJs) errors.push(`JS gzip ${m.js.gzip} B exceeds the maximum of ${maxJs} B`);
  if (maxCss !== undefined && m.css.gzip > maxCss) errors.push(`CSS gzip ${m.css.gzip} B exceeds the maximum of ${maxCss} B`);
  return errors;
}

function main(argv) {
  const arg = (name) => {
    const i = argv.indexOf(name);
    return i >= 0 ? Number(argv[i + 1]) : undefined;
  };
  // The budget is the initial load (what the first visit downloads); the total with lazy chunks is informative.
  const m = measureAssets("dist", { only: initialAssets("dist") });
  console.log(JSON.stringify({ initial: m, total: measureAssets("dist") }, null, 2));
  const errors = checkBudget(m, { maxJs: arg("--max-js"), maxCss: arg("--max-css") });
  for (const e of errors) console.error(e);
  process.exitCode = errors.length ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
