// Language selector: keeps <select> and the active language in sync.
import { applyStaticTranslations, currentLanguage, languageFromPath, setLanguage } from "./i18n.js";
import { localizePath, stripLangPrefix } from "./shared/paths.js";
import { navigate } from "./router.js";

/** `onChange` runs after the static texts are translated (e.g. to repaint the listing). */
export function mountLanguageSwitcher(select, { storage, onChange = () => {} } = {}) {
  select.value = currentLanguage();
  select.addEventListener("change", () => {
    setLanguage(select.value, storage ? { storage } : {});
    applyStaticTranslations(document);
    // The language lives in the URL (BOLO-72): same page with or without /en, keeping search and hash
    const { path } = stripLangPrefix(location.pathname);
    navigate(localizePath(path, currentLanguage()) + location.search + location.hash);
    onChange(currentLanguage());
  });
  // Back/forward between /x and /en/x: the selector follows the URL
  window.addEventListener("popstate", () => {
    const lang = languageFromPath(location.pathname);
    select.value = lang;
    if (lang === currentLanguage()) return;
    setLanguage(lang, storage ? { storage } : {});
    applyStaticTranslations(document);
    onChange(lang);
  });
}
