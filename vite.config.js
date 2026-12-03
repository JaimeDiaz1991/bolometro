// Front build: web/ -> dist/ (served by the Worker as assets).
import { readFileSync } from "node:fs";
import { defineConfig } from "vite";

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function isValidDate(text) {
  const m = ISO_DATE.exec(text);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.toISOString().slice(0, 10) === text;
}

/** Constants injected into the front: version (VERSION file) and build date (Europe/Madrid, YYYY-MM-DD). */
export function buildDefines({ versionFile = "VERSION", env = process.env, now = new Date() } = {}) {
  const version = readFileSync(versionFile, "utf-8").trim();
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`Invalid VERSION: "${version}"`);
  // BUILD_DATE allows reproducible builds; en-CA formats as YYYY-MM-DD
  const date = env.BUILD_DATE
    ?? new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(now);
  if (!isValidDate(date)) throw new Error(`Invalid BUILD_DATE: "${date}"`);
  return { __APP_VERSION__: JSON.stringify(version), __BUILD_DATE__: JSON.stringify(date) };
}

export default defineConfig({
  root: "web",
  define: buildDefines(),
  build: {
    outDir: "../dist",
    emptyOutDir: true,
  },
});
