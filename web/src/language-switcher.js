// Language selector: keeps <select> and the active language in sync.
import { applyStaticTranslations, currentLanguage, setLanguage } from "./i18n.js";

/** `onChange` runs after the static texts are translated (e.g. to repaint the listing). */
export function mountLanguageSwitcher(select, { storage, onChange = () => {} } = {}) {
  select.value = currentLanguage();
  select.addEventListener("change", () => {
    setLanguage(select.value, storage ? { storage } : {});
    applyStaticTranslations(document);
    onChange(currentLanguage());
  });
}
