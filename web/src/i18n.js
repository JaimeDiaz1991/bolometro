// UI translations with i18next. Catalogs live in locales/<lang>.json (same keys in every language).
// To add a language: add its JSON, list it in SUPPORTED and add an <option> to the selector in index.html.
import i18next from "i18next";
import en from "./locales/en.json";
import es from "./locales/es.json";
import { localizePath, stripLangPrefix } from "./shared/paths.js";

export const SUPPORTED = ["es", "en"];
export const DEFAULT_LANGUAGE = "es";
export const STORAGE_KEY = "bolometro.lang";

// Catalogs are bundled, so initialization is synchronous and t() can be used right away
i18next.init({
  resources: { es: { translation: es }, en: { translation: en } },
  lng: DEFAULT_LANGUAGE,
  fallbackLng: DEFAULT_LANGUAGE,
  supportedLngs: SUPPORTED,
  initAsync: false,
  // No HTML escaping: the DOM is always filled with textContent
  interpolation: { escapeValue: false },
});

export const t = (key, options) => i18next.t(key, options);

/** Text in a given language without changing the active one (suggestion notice). */
export const i18nFor = (lng, key) => i18next.t(key, { lng });

export const currentLanguage = () => i18next.language;

/** Internal path (unprefixed) -> href in the current language. */
export const localHref = (path) => localizePath(path, i18next.language);

/** localStorage can be missing or throw (private mode, blocked cookies): fall back to nothing. */
function defaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function readStored(storage) {
  try {
    return storage?.getItem(STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

/** Base language ("en-GB" -> "en") if supported, otherwise null. */
function supported(tag) {
  const base = String(tag ?? "").toLowerCase().split("-")[0];
  return SUPPORTED.includes(base) ? base : null;
}

/** Stored choice, then browser language, then the default. */
export function detectLanguage({ storage = defaultStorage(), navigatorLanguage = globalThis.navigator?.language } = {}) {
  return supported(readStored(storage)) ?? supported(navigatorLanguage) ?? DEFAULT_LANGUAGE;
}

/** The URL decides the language: /en and /en/... => "en", anything else => "es" (BOLO-72). */
export function languageFromPath(pathname) {
  return stripLangPrefix(pathname).lang;
}

/** Browser language when supported and no choice is stored: used for the home suggestion. */
export function suggestedLanguage({ storage = defaultStorage(), navigatorLanguage = globalThis.navigator?.language } = {}) {
  if (supported(readStored(storage))) return null;
  return supported(navigatorLanguage);
}

/** Switches the language, remembers it and updates <html lang>. Unsupported languages are ignored. */
export function setLanguage(lang, { storage = defaultStorage() } = {}) {
  const language = supported(lang);
  if (!language) return;
  i18next.changeLanguage(language);
  document.documentElement.lang = language;
  try {
    storage?.setItem(STORAGE_KEY, language);
  } catch {
    // Not persisted: the choice only lasts for this visit
  }
}

/** The URL wins over localStorage and the browser: each URL always has the same language. */
export function initI18n(options = {}) {
  const pathname = options.pathname ?? globalThis.location?.pathname ?? "/";
  setLanguage(languageFromPath(pathname), options);
}

/** Translates the [data-i18n] elements (text only) and the document title. */
export function applyStaticTranslations(root = document) {
  for (const node of root.querySelectorAll("[data-i18n]")) {
    node.textContent = t(node.dataset.i18n);
  }
  document.title = t("pageTitle");
  document.querySelector('meta[name="description"]')?.setAttribute("content", t("metaDescription"));
}
