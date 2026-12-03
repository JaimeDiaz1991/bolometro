// Page start-up: styles, language, and loading the listing from the API.
import "./styles.css";
import { loadAndRender, refresh } from "./app.js";
import { applyStaticTranslations, initI18n } from "./i18n.js";
import { mountLanguageSwitcher } from "./language-switcher.js";
import { renderSiteFooter } from "./site-footer.js";

const listing = document.getElementById("listing");
const siteFooter = document.getElementById("site-footer");

initI18n();
applyStaticTranslations();
renderSiteFooter(siteFooter);
mountLanguageSwitcher(document.getElementById("lang-select"), { onChange: () => {
  refresh(listing);
  renderSiteFooter(siteFooter);
} });
loadAndRender(listing);
