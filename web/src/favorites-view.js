// /favorites page: favorite bands, their upcoming concerts, or an empty state with suggestions.
import { favorites } from "./favorites.js";
import { renderFavoriteButton } from "./favorite-button.js";
import { MAX_IMPORT_BYTES, buildShareUrl, exportJson, mergeFavorites, parseImport } from "./favorites-share.js";
import { formatDate, formatDateRange } from "./format.ts";
import { currentLanguage, localHref, t } from "./i18n.js";
import { favoritesFeedUrl, MAX_FEED_SLUGS } from "./shared/ical.js";
import { renderSubscribe } from "./subscribe.js";
import { renderDirectory, renderList } from "./render.js";
import { ticketAction, toViewModel } from "./view.js";
import { avatarHue, initials } from "./band-avatar.js";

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

// Text of the status line under the share block (role=status). Kept in `state` so it survives the repaint after a change.
const setNote = (state, key, options, error = false) => { state.shareNote = { text: t(key, options), error }; };

// Removes ?g= from the address bar without navigating
function cleanShareUrl() {
  history.replaceState(history.state, "", location.pathname + location.hash);
}

// Notice with the shared list: nothing is saved until the user confirms
function renderIncoming(state, repaint) {
  const { slugs, unknown } = state.share;
  const finish = () => { state.share = null; cleanShareUrl(); };
  const children = [];
  if (slugs.length) children.push(el("p", {}, t("favoritesShareIncoming", { count: slugs.length })));
  else children.push(el("p", {}, t("favoritesShareNone")));
  if (unknown && slugs.length) children.push(el("p", {}, t("favoritesShareUnknown", { count: unknown })));
  const discard = el("button", { type: "button", className: "share-discard" }, t("favoritesShareDiscard"));
  discard.addEventListener("click", () => {
    finish();
    setNote(state, "favoritesShareDiscarded");
    repaint();
  });
  const buttons = [discard];
  if (slugs.length) {
    const add = el("button", { type: "button", className: "share-add" }, t("favoritesShareAdd"));
    add.addEventListener("click", () => {
      const { slugs: merged, added, skipped } = mergeFavorites(favorites.list(), slugs);
      finish();
      setNote(state, "favoritesShareAdded", { count: added });
      if (skipped) state.shareNote.text += ` ${t("favoritesImportCapped")}`;
      favorites.addMany(merged);
      repaint();
    });
    buttons.unshift(add);
  }
  children.push(el("div", { className: "share-actions" }, ...buttons));
  return el("div", { className: "share-incoming", role: "status", id: "share-incoming", tabIndex: -1 }, ...children);
}

function download(slugs) {
  const url = URL.createObjectURL(new Blob([exportJson(slugs)], { type: "application/json" }));
  const a = el("a", { href: url, download: "bolometro-favorites.json" });
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// Copy link, download and import file. Copy/download need favorites; import always shows.
function renderShareBlock(state, repaint, slugs) {
  const buttons = [];
  if (slugs.length) {
    const copy = el("button", { type: "button", className: "share-copy" }, t("favoritesShareCopy"));
    copy.addEventListener("click", async () => {
      const url = buildShareUrl(slugs, { origin: location.origin, lang: currentLanguage() });
      try {
        await navigator.clipboard.writeText(url);
        state.shareFallback = null;
        setNote(state, "favoritesShareCopied");
      } catch {
        state.shareFallback = url; // no clipboard permission: show the link to copy by hand
        setNote(state, "favoritesShareCopyManual");
      }
      repaint();
      current?.querySelector("input.share-link")?.select?.();
    });
    const save = el("button", { type: "button", className: "share-download" }, t("favoritesDownload"));
    save.addEventListener("click", () => {
      download(slugs);
      setNote(state, "favoritesDownloaded");
      repaint();
    });
    buttons.push(copy, save);
  }
  const input = el("input", { type: "file", accept: "application/json,.json", hidden: true, tabIndex: -1 });
  input.setAttribute("aria-label", t("favoritesImportFile"));
  const pick = el("button", { type: "button", className: "share-import" }, t("favoritesImportFile"));
  pick.addEventListener("click", () => input.click());
  input.addEventListener("change", async () => {
    const file = input.files?.[0];
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) setNote(state, "favoritesImportTooBig", {}, true);
    else {
      const incoming = parseImport(await file.text().catch(() => ""));
      if (!incoming) setNote(state, "favoritesImportInvalid", {}, true);
      else {
        const { slugs: merged, added, skipped } = mergeFavorites(favorites.list(), incoming);
        setNote(state, "favoritesImportDone", { count: added });
        if (skipped) state.shareNote.text += ` ${t("favoritesImportCapped")}`;
        favorites.addMany(merged);
      }
    }
    repaint();
  });
  buttons.push(pick, input);

  const note = state.shareNote;
  const status = el("p", { id: "share-status", role: "status", className: note?.error ? "status error" : "share-status" }, note?.text ?? "");
  const children = [el("h2", {}, t("favoritesShareTitle")), el("p", { className: "favorites-note" }, t("favoritesShareHelp")), el("div", { className: "share-actions" }, ...buttons)];
  if (state.shareFallback) {
    const field = el("input", { type: "text", readOnly: true, className: "share-link", value: state.shareFallback });
    field.setAttribute("aria-label", t("favoritesShareLinkLabel"));
    children.push(field);
  }
  children.push(status);
  return el("section", { className: "favorites-share" }, ...children);
}

// The page container of the current paint (for focus after a repaint)
let current = null;

/**
 * Paints the page in `container`. `bands`: /api/bands list or null if it failed (names fall back to slugs).
 * `data`: /api/concerts response. `state`: filter/calendar state owned by the caller so it survives repaints.
 */
export function paintFavorites(container, { bands, data, loaded, state }) {
  current = container;
  const repaint = () => paintFavorites(container, { bands, data, loaded, state });
  const slugs = favorites.list();
  const nodes = [];
  if (state.share) nodes.push(renderIncoming(state, repaint));
  if (favorites.status() === "error") nodes.push(el("p", { className: "status error", role: "alert" }, t("favoritesSaveError")));
  nodes.push(el("p", { className: "favorites-note" }, t("favoritesStorageNote")));

  if (slugs.length === 0) {
    nodes.push(el("p", { className: "empty", id: "favorites-empty" }, t("favoritesEmpty")));
    if (bands?.length) nodes.push(renderDirectory(bands.slice(0, SUGGESTIONS), [], t("favoritesSuggestions"), "favorites"));
    nodes.push(renderShareBlock(state, repaint, slugs));
    container.replaceChildren(...nodes);
    return;
  }

  const nameOf = (slug) => bands?.find((b) => b.slug === slug)?.name ?? slug;
  // Next upcoming concert per band (dates are ISO, so string comparison works); no data: just the name
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Madrid" });
  const nextOf = (slug) => (data?.concerts ?? [])
    .filter((c) => c.band?.slug === slug && (c.date_end ?? c.date) >= today && c.status !== "cancelled" && c.status !== "postponed")
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const nextText = (slug, c) => {
    if (!data?.concerts || (loaded && !loaded.has(slug))) return null;
    return c ? t(c.city ? "favoritesNext" : "favoritesNextNoCity", { date: c.date_end ? formatDateRange(c.date, c.date_end, currentLanguage()) : formatDate(c.date, currentLanguage()), city: c.city }) : t("favoritesNoNext");
  };
  const items = slugs.map((slug) => {
    const a = el("a", { href: localHref(`/bands/${encodeURIComponent(slug)}`) }, nameOf(slug));
    a.dataset.link = "";
    const concert = nextOf(slug);
    const next = nextText(slug, concert);
    const action = concert && ticketAction({ ticketUrl: concert.ticket_url, status: concert.status, ticketCheck: concert.ticket_check?.state });
    const avatar = el("span", { className: `band-avatar hue-${avatarHue(slug)}`, "aria-hidden": "true" }, initials(nameOf(slug)));
    const info = el("div", { className: "favorite-info" }, a, ...(next ? [el("span", { className: "favorite-next" }, next)] : []));
    if (action?.kind === "buy") {
      const tickets = el("a", { className: "favorite-tickets", href: action.url, target: "_blank", rel: "noopener noreferrer" }, t("tickets"));
      // Accessible name starts with the visible text and tells the concerts apart (WCAG 2.5.3)
      tickets.setAttribute("aria-label", `${t("tickets")}: ${nameOf(slug)}, ${[concert.venue, concert.city, formatDate(concert.date, currentLanguage())].filter(Boolean).join(", ")}`);
      info.append(tickets);
    }
    return el("li", {}, avatar, info, renderFavoriteButton({ slug, name: nameOf(slug), source: "favorites" }));
  });
  nodes.push(el("section", { className: "favorite-bands" },
    el("h2", { id: "favorites-heading", tabIndex: -1 }, t("favoritesBands")),
    el("ul", {}, ...items)));

  const mine = (data?.concerts ?? []).filter((c) => slugs.includes(c.band?.slug));
  const listing = el("div", { id: "favorites-concerts" });
  const view = toViewModel({ ...data, concerts: mine }, currentLanguage());
  renderList(listing, view, state, { linkBands: true, emptyKey: "noConcertsFavorites", hideFavoritesFilter: true });
  nodes.push(el("h2", { className: "favorites-concerts-heading" }, t("favoritesConcerts")), listing);
  // The feed is recomputed on every paint, so it follows favorites changes
  const subscribe = renderSubscribe({ webcal: favoritesFeedUrl(slugs), https: favoritesFeedUrl(slugs, { https: true }), note: true });
  if (slugs.length > MAX_FEED_SLUGS) subscribe.append(el("p", { className: "subscribe-note" }, t("subscribeCapped")));
  nodes.push(subscribe);
  nodes.push(renderShareBlock(state, repaint, slugs));
  container.replaceChildren(...nodes);
}
