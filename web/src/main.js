// Page start-up: styles, language, and loading the listing from the API.
import "./styles.css";
import { favorites } from "./favorites.js";
import { refreshRoute, renderRoute } from "./app.js";
import { applyStaticTranslations, initI18n, t } from "./i18n.js";
import { mountLanguageSwitcher } from "./language-switcher.js";
import { parseRoute, startRouter } from "./router.js";
import { renderConsent } from "./consent-banner.js";
import { trackVisit } from "./analytics.js";
import { renderSiteFooter } from "./site-footer.js";
import { mountToast } from "./toast.js";
import { updateFavoriteButtons } from "./favorite-button.js";

const listing = document.getElementById("listing");
const extras = document.getElementById("extras");
const siteFooter = document.getElementById("site-footer");

initI18n();
applyStaticTranslations();
mountToast();

// "My favorites" link in the header: text counter (not only colour) and aria-current on its page
const favCount = document.getElementById("fav-count");
const favLink = document.querySelector('.site-nav a[href="/favorites"]');
const paintFavCount = () => {
  const count = favorites.list().length;
  if (favCount) favCount.textContent = count ? t("favoritesCount", { count }) : "";
};
paintFavCount();
favorites.subscribe(paintFavCount);
renderSiteFooter(siteFooter);
const consentBox = document.getElementById("consent");
renderConsent(consentBox);
trackVisit();
mountLanguageSwitcher(document.getElementById("lang-select"), { onChange: () => {
  refreshRoute({ listing, extras });
  renderSiteFooter(siteFooter);
  renderConsent(consentBox);
  paintFavCount();
  updateFavoriteButtons();
} });

// Same pathname (hash or filter changes, popstate on an anchor): nothing to reload
let currentPath = null;
const show = (route, focus) => {
  if (location.pathname === currentPath) return;
  currentPath = location.pathname;
  if (route.name === "favorites") favLink?.setAttribute("aria-current", "page");
  else favLink?.removeAttribute("aria-current");
  renderRoute({ listing, extras }, route, undefined, { focus });
};
startRouter((route) => show(route, true));
show(parseRoute(location.pathname), false);
