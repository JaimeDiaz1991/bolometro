// Page start-up: styles, language, and loading the listing from the API.
import "./styles.css";
import { favorites } from "./favorites.js";
import { whenActivated } from "./prerender.js";
import { refreshRoute, renderRoute } from "./app.js";
import { applyStaticTranslations, initI18n, t } from "./i18n.js";
import { mountLanguageSwitcher } from "./language-switcher.js";
import { parseRoute, startRouter } from "./router.js";
import { initConsent, refreshConsent } from "./consent-banner.js";
import { trackVisit } from "./analytics.js";
import { startVitals } from "./vitals.js";
import { renderSiteFooter } from "./site-footer.js";
import { mountToast } from "./toast.js";
import { localizeLinks, markCurrentNav } from "./site-nav.js";
import { updateFavoriteButtons } from "./favorite-button.js";
import { suggestLanguage } from "./language-suggestion.js";

const listing = document.getElementById("listing");
const extras = document.getElementById("extras");
const siteFooter = document.getElementById("site-footer");

initI18n();
applyStaticTranslations();
mountToast();

// Header nav: aria-current per route and a text counter (not only colour) for favorites
const favCount = document.getElementById("fav-count");
const siteNav = document.querySelector(".site-nav");
const paintFavCount = () => {
  const count = favorites.list().length;
  if (favCount) favCount.textContent = count ? t("favoritesCount", { count }) : "";
};
paintFavCount();
favorites.subscribe(paintFavCount);
renderSiteFooter(siteFooter);
const consentBox = document.getElementById("consent");
whenActivated(() => { initConsent(consentBox); trackVisit(); startVitals(); });
mountLanguageSwitcher(document.getElementById("lang-select"), { onChange: () => {
  refreshRoute({ listing, extras });
  renderSiteFooter(siteFooter);
  refreshConsent();
  paintFavCount();
  updateFavoriteButtons();
} });

// Same pathname (hash or filter changes, popstate on an anchor): nothing to reload
let currentPath = null;
const show = (route, focus) => {
  if (location.pathname === currentPath) return undefined;
  currentPath = location.pathname;
  localizeLinks(siteNav?.parentElement); // brand and nav in the URL language
  markCurrentNav(siteNav, route);
  markCurrentNav(siteFooter, route);
  return renderRoute({ listing, extras }, route, undefined, { focus });
};
startRouter((route) => show(route, true));
show(parseRoute(location.pathname), false);
whenActivated(suggestLanguage);
