// Language selector: keeps <select> and the active language in sync.
import { applyStaticTranslations, currentLanguage, languageFromPath, setLanguage, t } from "./i18n.js";
import { localizePath, stripLangPrefix } from "./shared/paths.ts";
import { navigate } from "./router.js";

/** `onChange` runs after the static texts are translated (e.g. to repaint the listing). */
export function mountLanguageSwitcher(select, { storage, onChange = () => {} } = {}) {
  // Segmented ES | EN (BOLO-107): a group of buttons with aria-pressed; also works with a <select>
  const buttons = [...select.querySelectorAll("button[data-lang]")];
  const sync = (lang) => {
    if (!buttons.length) { select.value = lang; return; }
    select.setAttribute("aria-label", t("languageGroup"));
    for (const b of buttons) b.setAttribute("aria-pressed", String(b.dataset.lang === lang));
  };
  sync(currentLanguage());
  const change = (lang) => {
    if (!buttons.length) select.value = lang;
    setLanguage(lang, storage ? { storage } : {});
    sync(lang);
    applyStaticTranslations(document);
    // The language lives in the URL (BOLO-72): same page with or without /en, keeping search and hash
    const { path } = stripLangPrefix(location.pathname);
    navigate(localizePath(path, currentLanguage()) + location.search + location.hash);
    onChange(currentLanguage());
  };
  if (buttons.length) for (const b of buttons) b.addEventListener("click", () => change(b.dataset.lang));
  else select.addEventListener("change", () => change(select.value));
  // Back/forward between /x and /en/x: the selector follows the URL
  window.addEventListener("popstate", () => {
    const lang = languageFromPath(location.pathname);
    sync(lang);
    if (lang === currentLanguage()) return;
    setLanguage(lang, storage ? { storage } : {});
    applyStaticTranslations(document);
    onChange(lang);
  });
}
