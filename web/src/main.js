// Page start-up: styles, language, and loading the listing from the API.
import "./styles.css";
import { refreshRoute, renderRoute } from "./app.js";
import { applyStaticTranslations, initI18n } from "./i18n.js";
import { mountLanguageSwitcher } from "./language-switcher.js";
import { parseRoute, startRouter } from "./router.js";
import { renderSiteFooter } from "./site-footer.js";

const listing = document.getElementById("listing");
const extras = document.getElementById("extras");
const siteFooter = document.getElementById("site-footer");

initI18n();
applyStaticTranslations();
renderSiteFooter(siteFooter);
mountLanguageSwitcher(document.getElementById("lang-select"), { onChange: () => {
  refreshRoute({ listing, extras });
  renderSiteFooter(siteFooter);
} });

// Same pathname (hash or filter changes, popstate on an anchor): nothing to reload
let currentPath = null;
const show = (route, focus) => {
  if (location.pathname === currentPath) return;
  currentPath = location.pathname;
  renderRoute({ listing, extras }, route, undefined, { focus });
};
startRouter((route) => show(route, true));
show(parseRoute(location.pathname), false);
