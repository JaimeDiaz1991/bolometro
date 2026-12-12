// BOLO-172: compares the current home (SPA) with the SSR spike. Usage: node scripts/measure-ssr.mjs [N]
// Builds both, starts `wrangler dev --local` (two ports) and prints a Markdown table.
import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { Agent, get } from "node:http";
import { cpus, tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { initialAssets, measureAssets } from "./bundle-size.mjs";

const N = Math.max(50, Number(process.argv[2]) || 100);
const WARMUP = 10;
const run = (cmd, args) => execFileSync(cmd, args, { stdio: ["ignore", "ignore", "inherit"] });
const gz = (bytes) => gzipSync(bytes, { level: 9 }).length;

/** Files of a Vite manifest entry plus its static imports. */
function closure(manifest, key, seen = new Set()) {
  if (seen.has(manifest[key].file)) return seen;
  seen.add(manifest[key].file);
  for (const dep of manifest[key].imports ?? []) closure(manifest, dep, seen);
  return seen;
}

function spikeJs() {
  const dist = "spikes/ssr/dist";
  const manifest = JSON.parse(readFileSync(join(dist, ".vite/manifest.json"), "utf8"));
  const find = (suffix) => Object.keys(manifest).find((k) => k.endsWith(suffix));
  const files = (...suffixes) => new Set(suffixes.flatMap((s) => [...closure(manifest, find(s))]));
  const size = (set) => [...set].reduce((sum, f) => sum + gz(readFileSync(join(dist, f))), 0);
  const entry = files("islands/main.js");
  const load = files("islands/main.js", "islands/favorites.js", "islands/filters.js");
  const all = files("islands/main.js", "islands/favorites.js", "islands/filters.js", "islands/calendar.js");
  return { entry: size(entry), load: size(load), calendar: size(all) - size(load) };
}

const agent = new Agent({ keepAlive: true, maxSockets: 1 });

/** TTFB in ms (up to the headers) and the body as received. */
function request(url, encoding = "gzip") {
  return new Promise((resolve, reject) => {
    const start = performance.now();
    get(url, { agent, headers: { "accept-encoding": encoding } }, (res) => {
      const ttfb = performance.now() - start;
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => resolve({ ttfb, status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    }).on("error", reject);
  });
}

const children = [];
const persist = mkdtempSync(join(tmpdir(), "measure-ssr-"));
const stop = () => {
  agent.destroy();
  // Only the process groups created by this script
  for (const child of children.splice(0)) {
    try {
      process.kill(-child.pid, "SIGTERM");
    } catch {
      // already gone
    }
  }
  rmSync(persist, { recursive: true, force: true });
};

async function serve(config, port, name) {
  const base = `http://127.0.0.1:${port}`;
  if (await request(base).catch(() => null)) throw new Error(`port ${port} is already in use`);
  const args = ["node_modules/wrangler/bin/wrangler.js", "dev", "--local", "-c", config, "--ip", "127.0.0.1", "--port", String(port), "--inspector-port", String(port + 1000), "--persist-to", join(persist, name)];
  const child = spawn(process.execPath, args, { detached: true, stdio: "ignore" });
  children.push(child);
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) break;
    const res = await request(base).catch(() => null);
    if (res?.status === 200) return base;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`wrangler dev (${config}) is not responding`);
}

async function ttfb(url, expected) {
  const times = [];
  for (let i = 0; i < WARMUP + N; i++) {
    const res = await request(url);
    if (res.status !== 200) throw new Error(`${url}: status ${res.status}`);
    if (expected && res.headers["x-ssr-cache"] !== expected) throw new Error(`${url}: expected ${expected}, got ${res.headers["x-ssr-cache"]}`);
    if (i >= WARMUP) times.push(res.ttfb);
  }
  times.sort((a, b) => a - b);
  const at = (p) => times[Math.ceil(p * times.length) - 1].toFixed(1);
  return `${at(0.5)} / ${at(0.95)}`;
}

async function main() {
  run("npm", ["run", "build:data"]);
  run("npm", ["run", "build:tokens"]);
  run("npm", ["run", "build"]);
  run("npx", ["vite", "build", "-c", "spikes/ssr/vite.config.js"]);

  const spa = await serve("wrangler.jsonc", 8791, "spa");
  const ssr = await serve("spikes/ssr/wrangler.jsonc", 8792, "ssr");

  const spaHtml = (await request(`${spa}/`, "identity")).body;
  const ssrHtml = (await request(`${ssr}/`, "identity")).body;
  const api = (await request(`${spa}/api/concerts`, "identity")).body;
  const noscript = spaHtml.toString().match(/<noscript>[\s\S]*?<\/noscript>/g)?.join("") ?? "";
  const js = measureAssets("dist", { only: initialAssets("dist") }).js;
  const spaTotal = measureAssets("dist").js;
  const spike = spikeJs();

  const rows = [
    ["JS inicial estático (gzip, B)", js.gzip, spike.entry],
    ["JS descargado en la primera visita (gzip, B)", `>= ${js.gzip}`, spike.load],
    ["JS bajo demanda (gzip, B)", `hasta ${spaTotal.gzip - js.gzip} (todos los chunks perezosos)`, `${spike.calendar} (calendario)`],
    ["HTML de / (gzip -9, B)", gz(spaHtml), gz(ssrHtml)],
    ["JSON de /api/concerts (gzip -9, B)", gz(api), "no se pide"],
    ["Conciertos en el HTML sin JS", noscript.match(/<li><time /g)?.length ?? 0, ssrHtml.toString().match(/class="concert"/g)?.length ?? 0],
    ["TTFB / sin caché (mediana / p95, ms)", await ttfb(`${spa}/`), await ttfb(`${ssr}/?nocache=1`, "BYPASS")],
    ["TTFB / con HIT (mediana / p95, ms)", "no aplica (la portada no usa caches.default)", await ttfb(`${ssr}/`, "HIT")],
    ["TTFB /api/concerts (mediana / p95, ms)", await ttfb(`${spa}/api/concerts`), "no se pide"],
  ];
  console.log(`Fecha: ${new Date().toISOString()} · Node ${process.version} · ${process.platform} ${process.arch}, ${cpus()[0].model} · N=${N} (calentamiento ${WARMUP})\n`);
  console.log("| Medida | Actual (SPA) | Spike SSR |\n|---|---|---|");
  for (const row of rows) console.log(`| ${row.join(" | ")} |`);
}

process.on("SIGINT", () => {
  stop();
  process.exit(130);
});

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  stop();
}
