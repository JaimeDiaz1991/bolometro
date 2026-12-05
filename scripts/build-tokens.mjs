// Genera web/src/tokens.generated.css desde tokens/*.tokens.json (DTCG, modos claro/oscuro en $extensions.mode.dark).
// El nombre de la custom property es "--" + la clave del token (color.bg -> --bg), así los componentes no cambian.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { flattenTokens } from "../web/src/shared/tokens.js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

export { flattenTokens };

/** Lee todos los *.tokens.json de `dir` y devuelve la lista plana de tokens (rutas únicas). */
export function loadTokens(dir = join(ROOT, "tokens")) {
  const all = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".tokens.json")).sort()) {
    all.push(...flattenTokens(JSON.parse(readFileSync(join(dir, file), "utf8"))));
  }
  return all;
}

const ALIAS = /^\{([\w.-]+)\}$/;

/** Resuelve `{grupo.token}` en el modo dado; lanza si el alias no existe o es circular. */
export function resolveValue(tokens, token, mode, seen = []) {
  const raw = mode === "dark" && token.dark !== undefined ? token.dark : token.light;
  const m = typeof raw === "string" ? ALIAS.exec(raw) : null;
  if (!m) return raw;
  const chain = [...seen, token.path];
  if (chain.includes(m[1])) throw new Error(`Alias circular: ${[...chain, m[1]].join(" -> ")}`);
  const target = tokens.find((t) => t.path === m[1]);
  if (!target) throw new Error(`Alias roto en ${token.path}: ${raw}`);
  return resolveValue(tokens, target, mode, chain);
}

/** Tokens -> texto CSS con `@layer tokens`. Solo el bloque oscuro lleva lo que cambia. */
export function buildTokensCss(tokens) {
  const names = new Set();
  for (const t of tokens) {
    if (names.has(t.name)) throw new Error(`Nombre de variable duplicado: --${t.name}`);
    names.add(t.name);
  }
  const light = tokens.map((t) => `  --${t.name}: ${resolveValue(tokens, t, "light")};`);
  const dark = tokens
    .filter((t) => resolveValue(tokens, t, "dark") !== resolveValue(tokens, t, "light"))
    .map((t) => `    --${t.name}: ${resolveValue(tokens, t, "dark")};`);
  return [
    "/* GENERADO por scripts/build-tokens.mjs desde tokens/*.tokens.json. No editar a mano. */",
    "@layer tokens {",
    ":root {",
    "  color-scheme: light dark;",
    ...light,
    "}",
    "@media (prefers-color-scheme: dark) {",
    "  :root {",
    ...dark,
    "  }",
    "}",
    "}",
    "",
  ].join("\n");
}

export function writeTokensCss(out = join(ROOT, "web/src/tokens.generated.css")) {
  writeFileSync(out, buildTokensCss(loadTokens()));
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(`Escrito ${writeTokensCss()}`);
