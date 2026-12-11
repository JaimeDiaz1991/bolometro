// URL segment of the concert page (Spanish URL, like the data). It lives outside web/src/*.js so the test
// that forbids catalog texts in the modules does not mistake the word for a UI string.
export const CONCERT_SEGMENT = "conciertos";
// URL of the accessibility statement (Spanish, like the concert segment)
export const ACCESSIBILITY_PATH = "/accesibilidad";
// URL of the privacy page (analytics notice, BOLO-70)
export const PRIVACY_PATH = "/privacidad";
// URL of the «Suggest a band» form (BOLO-79)
export const SUGGEST_PATH = "/sugerir";
// URL de la agenda de ventas (BOLO-151)
export const SALES_PATH = "/entradas";
export const DESIGN_PATH = "/design";
export const concertPath = (slug: string): string =>
  `/${CONCERT_SEGMENT}/${encodeURIComponent(slug)}`;

// Prefix of the English version (BOLO-72). Spanish has no prefix: its URLs do not change.
export const EN_PREFIX = "/en";

/** pathname -> { lang, path }: strips the /en prefix ("/en" and "/en/" => "/"). */
export function stripLangPrefix(pathname: unknown): { lang: "es" | "en"; path: string } {
  const p = String(pathname ?? "");
  if (p === EN_PREFIX || p.startsWith(`${EN_PREFIX}/`))
    return { lang: "en", path: p.slice(EN_PREFIX.length).replace(/^\/+$/, "") || "/" };
  return { lang: "es", path: p };
}

/** Unprefixed path -> path in the given language ("/" => "/en" in English). */
export function localizePath(path: string, lang: string): string {
  if (lang !== "en") return path;
  return path === "/" ? EN_PREFIX : EN_PREFIX + path;
}
