// /favorites page: favorite bands, their upcoming concerts, or an empty state with suggestions.
import { favorites } from "./favorites.js";
import { renderFavoriteButton } from "./favorite-button.js";
import { formatDate, formatDateRange } from "./format.ts";
import { currentLanguage, localHref, t } from "./i18n.js";
import { renderDirectory, renderList } from "./render.js";
import { toViewModel } from "./view.js";

const SUGGESTIONS = 5;

// Plain props (className, id, href...) are assigned; role and aria-* go through setAttribute
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (name === "role" || name.startsWith("aria-")) node.setAttribute(name, value);
    else node[name] = value;
  }
  node.append(...children);
  return node;
}

/**
 * Paints the page in `container`. `bands`: /api/bands list or null if it failed (names fall back to slugs).
 * `data`: /api/concerts response. `state`: filter/calendar state owned by the caller so it survives repaints.
 */
export function paintFavorites(container, { bands, data, state }) {
  const slugs = favorites.list();
  const nodes = [];
  if (favorites.status() === "error") nodes.push(el("p", { className: "status error", role: "alert" }, t("favoritesSaveError")));
  nodes.push(el("p", { className: "favorites-note" }, t("favoritesStorageNote")));

  if (slugs.length === 0) {
    nodes.push(el("p", { className: "empty", id: "favorites-empty" }, t("favoritesEmpty")));
    if (bands?.length) nodes.push(renderDirectory(bands.slice(0, SUGGESTIONS), [], t("favoritesSuggestions"), "favorites"));
    container.replaceChildren(...nodes);
    return;
  }

  const nameOf = (slug) => bands?.find((b) => b.slug === slug)?.name ?? slug;
  // Next upcoming concert per band (dates are ISO, so string comparison works); no data: just the name
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Madrid" });
  const nextOf = (slug) => (data?.concerts ?? [])
    .filter((c) => c.band?.slug === slug && (c.date_end ?? c.date) >= today && c.status !== "cancelled" && c.status !== "postponed")
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const nextText = (slug) => {
    if (!data?.concerts) return null;
    const c = nextOf(slug);
    return c ? t(c.city ? "favoritesNext" : "favoritesNextNoCity", { date: c.date_end ? formatDateRange(c.date, c.date_end, currentLanguage()) : formatDate(c.date, currentLanguage()), city: c.city }) : t("favoritesNoNext");
  };
  const items = slugs.map((slug) => {
    const a = el("a", { href: localHref(`/bands/${encodeURIComponent(slug)}`) }, nameOf(slug));
    a.dataset.link = "";
    const next = nextText(slug);
    const info = el("div", { className: "favorite-info" }, a, ...(next ? [el("span", { className: "favorite-next" }, next)] : []));
    return el("li", {}, info, renderFavoriteButton({ slug, name: nameOf(slug), source: "favorites" }));
  });
  nodes.push(el("section", { className: "favorite-bands" },
    el("h2", { id: "favorites-heading", tabIndex: -1 }, t("favoritesBands")),
    el("p", { className: "count", "aria-live": "polite" }, t("favoritesCount", { count: slugs.length })),
    el("ul", {}, ...items)));

  const mine = (data?.concerts ?? []).filter((c) => slugs.includes(c.band?.slug));
  const listing = el("div", { id: "favorites-concerts" });
  const view = toViewModel({ ...data, concerts: mine }, currentLanguage());
  renderList(listing, view, state, { linkBands: true, emptyKey: "noConcertsFavorites", hideFavoritesFilter: true });
  nodes.push(el("h2", { className: "favorites-concerts-heading" }, t("favoritesConcerts")), listing);
  container.replaceChildren(...nodes);
}
