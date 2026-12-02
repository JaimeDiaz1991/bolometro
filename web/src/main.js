// Page start-up: styles, language, and loading the listing from the API.
import "./styles.css";
import { loadAndRender, refresh } from "./app.js";
import { applyStaticTranslations, initI18n } from "./i18n.js";
import { mountLanguageSwitcher } from "./language-switcher.js";

const listing = document.getElementById("listing");

initI18n();
applyStaticTranslations();
mountLanguageSwitcher(document.getElementById("lang-select"), { onChange: () => refresh(listing) });
loadAndRender(listing);
