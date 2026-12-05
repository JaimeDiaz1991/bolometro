// Notice (no redirect) on the Spanish home when the browser is English and no language was chosen (BOLO-72).
// Each URL always returns the same language: we only offer /en. Shown once (the choice is stored).
import { i18nFor, STORAGE_KEY, suggestedLanguage } from "./i18n.js";
import { stripLangPrefix } from "./shared/paths.ts";
import { navigate } from "./router.js";
import { showToast } from "./toast.js";

export function suggestLanguage({ pathname = location.pathname, storage, navigatorLanguage } = {}) {
  const { lang, path } = stripLangPrefix(pathname);
  if (lang !== "es" || path !== "/") return false;
  const options = {};
  if (storage !== undefined) options.storage = storage;
  if (navigatorLanguage !== undefined) options.navigatorLanguage = navigatorLanguage;
  if (suggestedLanguage(options) !== "en") return false;
  try {
    (storage ?? globalThis.localStorage)?.setItem(STORAGE_KEY, "es");
  } catch {
    // No storage: the notice may repeat
  }
  showToast({
    message: i18nFor("en", "suggestEnglish"),
    actionLabel: i18nFor("en", "suggestEnglishAction"),
    onAction: () => navigate("/en"),
    ms: 10000,
  });
  return true;
}
