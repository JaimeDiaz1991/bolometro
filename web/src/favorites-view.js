// /favorites page: favorite bands, their upcoming concerts, or an empty state with suggestions.
import { favorites } from "./favorites.js";
import { renderFavoriteButton } from "./favorite-button.js";
import { formatDate } from "./format.js";
import { currentLanguage, t } from "./i18n.js";
import { renderDirectory, renderList } from "./render.js";
import { ticketAction, toViewModel } from "./view.js";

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

  const bandOf = (slug) => bands?.find((b) => b.slug === slug);
  const nameOf = (slug) => bandOf(slug)?.name ?? slug;
  // Next concert: comes in the band (/api/bands?ids=); otherwise derived from the concerts (ISO dates compare as text)
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Madrid" });
  const nextOf = (slug) => {
    const band = bandOf(slug);
    if (band && "nextConcert" in band) return band.nextConcert ?? undefined;
    return (data?.concerts ?? [])
      .filter((c) => c.band?.slug === slug && c.date >= today && !/cancel|postpon|aplaz/i.test(c.status ?? ""))
      .sort((a, b) => a.date.localeCompare(b.date))[0];
  };
  const hasNextInfo = (slug) => Boolean(data?.concerts) || Boolean(bandOf(slug) && "nextConcert" in bandOf(slug));
  const nextText = (slug) => {
    if (!hasNextInfo(slug)) return null;
    const c = nextOf(slug);
    return c ? t(c.city ? "favoritesNext" : "favoritesNextNoCity", { date: formatDate(c.date, currentLanguage()), city: c.city }) : t("favoritesNoNext");
  };
  const items = slugs.map((slug) => {
    const name = nameOf(slug);
    const a = el("a", { href: `/bands/${encodeURIComponent(slug)}` }, name);
    a.dataset.link = "";
    const next = nextText(slug);
    const info = el("div", { className: "favorite-info" }, a, ...(next ? [el("span", { className: "favorite-next" }, next)] : []));
    // Tickets: https only, honoring cancelled/sold out (same rule as the listing)
    const c = nextOf(slug);
    const ticket = c ? ticketAction({ ticketUrl: c.ticketUrl ?? c.ticket_url, status: c.status }) : null;
    if (ticket) {
      const sold = ticket.kind === "soldOut";
      info.append(el("a", { className: sold ? "tickets secondary" : "tickets", href: ticket.url, target: "_blank", rel: "noopener noreferrer" }, t(sold ? "ticketsSoldOut" : "tickets")));
    }
    // Avatar with the initial: the API has no images; decorative
    const avatar = el("span", { className: "favorite-avatar", "aria-hidden": "true" }, [...name][0]?.toUpperCase() ?? "?");
    return el("li", {}, avatar, info, renderFavoriteButton({ slug, name, source: "favorites" }));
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

/** Skeleton of the list while loading; hidden from screen readers except for one status text. */
export function renderFavoritesSkeleton(container, count = 3) {
  const items = Array.from({ length: count }, () =>
    el("li", { className: "skeleton", "aria-hidden": "true" },
      el("span", { className: "skeleton-date" }),
      el("span", { className: "skeleton-lines" }, el("span", { className: "skeleton-line" }), el("span", { className: "skeleton-line short" }))));
  container.replaceChildren(
    el("p", { className: "status", role: "status" }, t("loading")),
    el("ul", { className: "favorite-skeleton", "aria-hidden": "true" }, ...items));
}
