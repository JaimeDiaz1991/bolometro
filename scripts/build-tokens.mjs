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

const OKLCH = /oklch\([^()]*\)/g;

/** Valor CSS de un token: literal si no cambia; si no, `light-dark()` alrededor del único color que cambia. */
function themedValue(tokens, token) {
  const light = String(resolveValue(tokens, token, "light"));
  const dark = String(resolveValue(tokens, token, "dark"));
  if (light === dark) return light;
  const [from, to] = [light, dark].map((v) => v.match(OKLCH) ?? []);
  // light-dark() solo admite colores: el resto del valor (geometría) tiene que ser idéntico
  if (from.length !== 1 || to.length !== 1 || light.replace(OKLCH, "?") !== dark.replace(OKLCH, "?")) {
    throw new Error(`El modo oscuro de ${token.path} solo puede cambiar un color: ${light} / ${dark}`);
  }
  return light.replace(from[0], `light-dark(${from[0]}, ${to[0]})`);
}

/** Tokens -> texto CSS con `@layer tokens`; el tema lo resuelve `color-scheme` + `light-dark()`. */
export function buildTokensCss(tokens) {
  const names = new Set();
  for (const t of tokens) {
    if (names.has(t.name)) throw new Error(`Nombre de variable duplicado: --${t.name}`);
    names.add(t.name);
  }
  return [
    "/* GENERADO por scripts/build-tokens.mjs desde tokens/*.tokens.json. No editar a mano. */",
    "@layer tokens {",
    ":root {",
    "  color-scheme: light dark;",
    ...tokens.map((t) => `  --${t.name}: ${themedValue(tokens, t)};`),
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
