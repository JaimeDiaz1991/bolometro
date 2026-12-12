// View model -> DOM nodes. Data is never parsed as HTML: everything goes through createElement/textContent.
import { isSafeHttpsUrl } from "./shared/safe-url.js";
import { renderReportDialog } from "./feedback-form.js";
import { renderActionsMenu } from "./actions-menu.js";
import { renderConcertMap } from "./concert-map.js";
import { favorites } from "./favorites.js";
import { originOf } from "./nearby.js";
import { suggestBandLink } from "./search-box.js";
import { activeTags, announceCount, announcer, changeLabel, renderFilterBar, renderFilterTags, renderStyleChips, restorePanel, viewToggle } from "./filter-bar.js";
import { datesText } from "./date-picker.js";
import { renderFavoriteButton } from "./favorite-button.js";
import { filterConcerts, filterOptions, hasFilters, NO_FILTERS, sanitizeFilters } from "./filters.js";
import { buildIcs, googleCalendarUrl, icsFilename } from "./ics.js";
import { currentLanguage, localHref, t } from "./i18n.js";
import { mapsUrl } from "./map.js";
import { priceShort, rowNumber, saleInput, STATUS_KEYS, statusText } from "./view.js";
import { formatDate } from "./format.ts";
import { concertPath } from "./shared/paths.ts";
import { remindButton, renderSaleAction, renderSaleStamp, stateOf } from "./sale-view.js";
import { isConcertPast, renderTicketsBlock } from "./ticket-block.js";
import { register as registerSale, start as startSaleClock, unregisterAll as unregisterSaleRows } from "./sale-clock.js";
import { hideToast, showToast } from "./toast.js";
import { avatarHue, initials } from "./band-avatar.js";
import { canShareNatively } from "./native-ui.js";
import { bandFeedUrl } from "./shared/ical.js";
import { renderSubscribe } from "./subscribe.js";
import { pickFeatured, stampKind } from "./featured.js";
import { canShowStrip } from "./ticket-strip.js";
import { renderTicketStrip, stripProbe } from "./ticket-strip-view.js";
import { renderQuickChips } from "./quick-chips.js";
import { culprits, nearestSales, removeFilter } from "./empty-state.js";
import { shareConcert, shareUrl, uniqueAnchors } from "./share.js";

function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children); // strings are inserted as text nodes
  return node;
}

function externalLink(url, text, className) {
  const a = el("a", { href: url, rel: "noopener noreferrer", target: "_blank" }, text);
  if (className) a.className = className;
  return a;
}

/** Downloads `text` as a file through a temporary <a download>. Exported so tests can replace it. */
export const fileDownloader = {
  download(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: "text/calendar;charset=utf-8" }));
    const a = el("a", { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};

/** Shares a concert (Web Share API or copy link). Exported so tests can replace it. */
export const sharer = {
  share: (payload) => shareConcert(payload),
};

const STATUS_CLEAR_MS = 4000;

// Accessible-name parameters: each concert action names its band, venue (if any), city and date
function labelParams(c) {
  return { band: c.artist ?? "", place: [c.venue, c.city].filter(Boolean).join(", "), date: c.fullDate ?? c.date };
}

// Share: the result is announced in the list's live region (`status`).
// With navigator.share the button calls it; without it the button opens (declaratively, command="show-modal")
// a <dialog> of the card with the link and a "Copy link" button.
function shareButton(c, anchor, status) {
  const date = c.fullDate ?? c.date;
  const dialogId = `${anchor}-compartir`;
  const native = canShareNatively();
  const attrs = { type: "button", class: "share", "aria-label": t("shareFor", labelParams(c)) };
  if (!native) Object.assign(attrs, { command: "show-modal", commandfor: dialogId });
  const button = el("button", attrs, t("share"));
  let timer;
  let dialogStatus = null;
  const payload = () => {
    const artist = c.artist ?? "";
    return {
      title: [artist, c.city].filter(Boolean).join(" - "),
      text: t("shareText", { artist, city: c.city, venue: c.venue, date }),
      url: shareUrl(anchor),
    };
  };
  const run = async () => {
    const result = await sharer.share(payload());
    const message = result === "copied" ? t("linkCopied") : result === "failed" ? t("shareFailed") : "";
    if (!message) return;
    // Also inside the dialog: while it is modal the page behind (and its live region) is inert
    for (const region of [status, dialogStatus]) if (region) region.textContent = message;
    clearTimeout(timer);
    timer = setTimeout(() => { for (const region of [status, dialogStatus]) if (region) region.textContent = ""; }, STATUS_CLEAR_MS);
  };
  if (native) {
    button.addEventListener("click", run);
    return { button, dialog: null };
  }
  const input = el("input", { type: "text", readonly: "", value: shareUrl(anchor), "aria-labelledby": `${dialogId}-titulo` });
  const copy = el("button", { type: "button", class: "share-copy" }, t("copyLink"));
  copy.addEventListener("click", run);
  dialogStatus = el("p", { class: "share-dialog-status", role: "status", "aria-live": "polite" });
  button.addEventListener("click", hideToast); // a toast would sit under the modal backdrop
  const close = el("button", { type: "button", class: "share-close", command: "close", commandfor: dialogId }, t("close"));
  const dialog = el("dialog", { id: dialogId, class: "share-dialog", "aria-labelledby": `${dialogId}-titulo` },
    el("p", { id: `${dialogId}-titulo`, class: "share-dialog-title" }, t("shareDialogTitle", { artist: c.artist ?? "", city: c.city ?? "" })),
    input, dialogStatus, el("div", { class: "share-dialog-actions" }, copy, close));
  return { button, dialog };
}

// "Remind me" (BOLO-149) lives in sale-view.js (it is also the main action of a row)
export { remindButton };

// "Add to calendar" button (.ics) + Google link; null if the concert date/time is not valid
function calendarActions(c) {
  const options = { artist: c.artist ?? "", doorsLabel: t("doorsLabel"), tbcLabel: t("dateTbcCalendar") };
  const concert = { date: c.date, dateEnd: c.dateEnd ?? null, dateConfirmed: c.dateConfirmed, time: c.time, doors: c.doors, city: c.city, venue: c.venue, ticketUrl: c.ticketUrl };
  let googleUrl;
  try {
    googleUrl = googleCalendarUrl(concert, options);
  } catch {
    return null;
  }
  const label = t("calendarIcsFor", labelParams(c));
  const button = el("button", { type: "button", class: "add-to-calendar", "aria-label": label }, t("calendarIcs"));
  button.addEventListener("click", () => {
    fileDownloader.download(icsFilename(concert, options.artist), buildIcs(concert, options));
  });
  const google = externalLink(googleUrl, t("googleCalendar"), "google-calendar");
  google.setAttribute("aria-label", t("googleCalendarFor", labelParams(c)));
  // Labelled group with both options (no nested submenu)
  return el("div", { class: "calendar-actions", role: "group", "aria-label": t("calendarOptions") }, button, google);
}

// Price as plain text (amount, fees, box office); "price to be confirmed" if unknown (not for free/off events)
function priceElement(c, off) {
  if (c.price) {
    // Cada parte en su span; el " · " va como texto entre ellas (textContent = join anterior)
    const parts = [["price-amount", c.price.text], ["price-fees", c.price.feesText], ["price-door", c.price.doorText]]
      .filter(([, value]) => value);
    const node = el("span", { class: "price" });
    parts.forEach(([cls, value], i) => node.append(...(i ? [" \u00b7 "] : []), el("span", { class: cls }, value)));
    return node;
  }
  if (off || c.status === "free") return null;
  return el("span", { class: "price price-pending" }, t("pricePending"));
}

// "Checked on 3 Dec · Checked 5 weeks ago · Source: laganzua.net (aggregator)"; null if there is nothing to say
function provenanceLine(c) {
  const parts = [];
  if (c.checkedOn) parts.push(t("checkedOn", { date: c.checkedOnText ?? formatDate(c.checkedOn, currentLanguage()) }));
  if (c.staleness) {
    const { unit, count } = c.staleness;
    const key = `stale${unit[0].toUpperCase()}${unit.slice(1)}s`; // staleDays / staleWeeks / staleMonths
    parts.push(el("span", { class: "data-age" }, t(key, { count })));
  }
  if (c.source && c.sourceHost) {
    const label = t("sourceLinkFor", { host: c.sourceHost, band: c.artist ?? "", city: c.city, date: c.fullDate ?? c.date });
    const link = externalLink(c.source, c.sourceHost);
    link.setAttribute("aria-label", label);
    parts.push(el("span", { class: "source" }, `${t("sourceLabel")} `, link,
      c.sourceKind ? ` (${t(c.sourceKind === "aggregator" ? "sourceAggregator" : "sourceDirect")})` : ""));
  }
  if (!parts.length) return null;
  const line = el("span", { class: c.staleness ? "provenance stale" : "provenance" });
  parts.forEach((part, i) => line.append(...(i ? [" \u00b7 ", part] : [part])));
  return line;
}

// `sale`: { now, siblings } for saleState (siblings in saleInput shape, computed once per list)
function concertItem(c, anchor, status, linkBands, pageLink = true, rowNo = 0, sale = {}) {
  const now = sale.now ?? new Date();
  const saleSt = stateOf(c, now, sale.siblings ?? []);
  const parts = c.dateParts ?? { day: "", month: "", weekday: "" };
  // The visual block is split in three; aria-label gives screen readers the full date (role=group: aria-label is not allowed on a bare <time>)
  const dateBlock = el("time", { class: "date-block", datetime: c.date, role: "group", "aria-label": c.fullDate ?? c.date },
    el("span", { class: "date-day", "aria-hidden": "true" }, parts.day),
    el("span", { class: "date-month", "aria-hidden": "true" }, parts.month),
    el("span", { class: "date-weekday", "aria-hidden": "true" }, parts.weekday),
  );
  // Row number within the month (decorative: the list already gives the order)
  if (rowNo) dateBlock.prepend(el("span", { class: "row-no", "aria-hidden": "true" }, t("rowNumber", { n: rowNumber(rowNo) })));
  const timeInfo = el("span", { class: c.timePending ? "time-info time-pending" : "time-info" }, c.timeInfo ?? c.when);
  const details = el("div", { class: "details" });
  let heart = null;
  if (linkBands && c.bandSlug && c.artist) {
    const a = el("a", { href: localHref(`/bands/${encodeURIComponent(c.bandSlug)}`), "data-link": "" }, c.artist);
    details.append(el("h3", { class: "band" }, a));
    heart = renderFavoriteButton({ slug: c.bandSlug, name: c.artist, source: "concert" });
  }
  details.append(
    el("span", { class: "place" }, el("strong", {}, c.city), ` · ${c.venue}`),
    timeInfo);
  // Editorial note (text only, never HTML)
  if (c.notes) details.append(el("span", { class: "notes" }, c.notes));
  // BOLO-78: when it was checked, how old, and where the data comes from
  const provenance = provenanceLine(c);
  if (provenance) details.append(provenance);
  // Last change of the history ("Updated on"); only when there is a history
  if (c.updatedOn && c.history?.length) details.append(el("span", { class: "updated-on" }, t("updatedOn", { date: c.updatedOnText ?? formatDate(c.updatedOn, currentLanguage()) })));
  const off = c.status === "cancelled" || c.status === "postponed";
  // Concert page (BOLO-148 B): the tickets block says state, action and price; the row does not repeat them
  const stamp = sale.hideSale ? null : renderSaleStamp(saleSt, now, { statusShown: Object.hasOwn(STATUS_KEYS, c.status) });
  if (c.isNext || Object.hasOwn(STATUS_KEYS, c.status) || stamp) {
    const labels = el("span", { class: "labels" });
    if (c.isNext) labels.append(el("span", { class: "badge" }, t("next")));
    if (Object.hasOwn(STATUS_KEYS, c.status)) {
      // Concert page: the tickets block already says it; the label stays for screen readers only
      const dup = sale.hideSale && STATUS_IN_BLOCK.has(c.status) ? " visually-hidden" : "";
      labels.append(el("span", { class: `status status-${c.status}${dup}` }, statusText(c)));
    }
    if (c.isNext && c.daysLeft !== null && c.daysLeft !== undefined) {
      const text = c.daysLeft === 0 ? t("today") : t("daysLeft", { count: c.daysLeft });
      labels.append(el("span", { class: "countdown" }, text));
    }
    if (stamp) labels.append(stamp);
    details.prepend(labels);
  }
  const li = el("li", { id: anchor, tabindex: "-1", class: `concert${c.isNext ? " next" : ""}${off ? " concert--off" : ""}`, "data-date": c.date }, dateBlock, details);
  if (c.festival) {
    details.append(el("p", { class: "festival-tag" }, el("a", { href: localHref(`/festivals/${encodeURIComponent(c.festival)}`), "data-link": "", "aria-label": t("festivalPageFor", { city: c.city, date: c.fullDate ?? c.date }) }, t("festivalPage"))));
  }
  const priceNode = sale.hideSale ? null : priceElement(c, off);
  if (priceNode) priceNode.classList.add("price-die");
  // Mobile: short price in the metadata (the die-cut price shows on wide rows)
  const short = priceShort(c);
  if (short && !off && !sale.hideSale) details.append(el("span", { class: c.price ? "price-short" : "price-short price-pending" }, short));
  // Visible primary action: tickets, else concert page, else directions. The rest goes in the "more actions" menu
  const primary = [];
  const menu = [];
  // BOLO-148: the main action comes from saleState (tickets, register, presale, remind me, official resale, sold out)
  const ticket = off || sale.hideSale ? null : renderSaleAction(c, saleSt, { anchor, now, pageLink: false });
  if (ticket) primary.push(ticket);
  let page = null;
  if (pageLink && c.slug) {
    page = el("a", { href: localHref(concertPath(c.slug)), "data-link": "", class: "concert-link", "aria-label": t("concertPageFor", { city: c.city, date: c.fullDate ?? c.date }) }, t("concertPage"));
  }
  let directions = null;
  const mapLink = off ? null : mapsUrl(c); // no directions for an event that does not happen
  if (mapLink) {
    directions = externalLink(mapLink, t("directions"), "directions");
    directions.setAttribute("aria-label", t("directionsFor", { venue: c.venue ?? "", city: c.city ?? "" }));
  }
  // Mobile hides .row-actions: the primary action also lives in the menu (hidden on wide rows)
  let narrowCopy = null;
  const narrowOf = (node, cls) => { const copy = node.cloneNode(true); copy.className = `${cls} menu-only-narrow`; return copy; };
  if (!ticket) {
    if (page) { primary.push(page); narrowCopy = narrowOf(page, "menu-page"); page = null; }
    else if (directions) { primary.push(directions); narrowCopy = narrowOf(directions, "menu-directions"); directions = null; }
  }
  // When "Remind me" is already the main action, the menu copy only shows on narrow rows (the main one is hidden there)
  const remind = off || sale.hideSale ? null : remindButton(c, anchor, { now, className: ticket?.tagName === "BUTTON" ? "remind menu-only-narrow" : "remind" });
  const calendar = off ? null : calendarActions(c); // an event that does not happen is not saved to the calendar
  const share = shareButton(c, anchor, status);
  const report = c.slug ? renderReportDialog({ id: `${anchor}-reportar`, slug: c.slug, buttonLabel: t("reportErrorFor", labelParams(c)) }) : null;
  // Mobile: "Tickets" moves into the menu (the class hides it on wide rows via container query)
  const ticketCopy = ticket?.tagName === "A" ? renderSaleAction(c, saleSt, { anchor, now, pageLink: false, className: "menu-tickets menu-only-narrow" }) : null;
  menu.push(...[remind, ticketCopy, narrowCopy, page, directions, calendar, share.button, report?.button].filter(Boolean));
  const menuLabel = t("moreActionsFor", labelParams(c));
  const actions = el("div", { class: "row-actions concert-actions" }, ...(priceNode ? [priceNode] : []), ...primary);
  const fixed = el("div", { class: "row-fixed" }, ...(heart ? [heart] : []),
    renderActionsMenu({ id: `${anchor}-acciones`, label: menuLabel, items: menu, extras: [share.dialog, report?.dialog].filter(Boolean) }));
  li.append(actions, fixed);
  return li;
}


// BOLO-109: featured next-concert block in poster format (negative on the left, band and actions on the right)
function renderFeatured(c, anchor, sale = {}) {
  const now = sale.now ?? new Date();
  const lang = currentLanguage();
  const label = labelParams(c);
  const [y, m, d] = c.date.split("-").map(Number);
  const when = new Date(Date.UTC(y, m - 1, d));
  const fmt = (opts) => new Intl.DateTimeFormat(lang, { ...opts, timeZone: "UTC" }).format(when);
  const kind = stampKind(c.daysTo);
  const stampText = kind === "days" ? t("daysLeft", { count: c.daysTo }) : kind ? t(kind) : null;
  const left = el("div", { class: "featured-date" },
    ...(stampText ? [el("span", { class: "featured-stamp" }, stampText)] : []),
    el("span", { class: "featured-day", "aria-hidden": "true" }, String(d)),
    el("span", { class: "featured-month", "aria-hidden": "true" }, `${fmt({ month: "long" })}, ${fmt({ weekday: "long" })}`));
  const name = c.bandSlug && c.artist
    ? el("a", { href: localHref(`/bands/${encodeURIComponent(c.bandSlug)}`), "data-link": "" }, c.artist) : (c.artist ?? "");
  const kicker = el("p", { class: "featured-kicker" }, t("featuredKicker"));
  if (c.styleName) kicker.append(" ", el("span", { class: "featured-style" }, c.styleName));
  const off = c.status === "cancelled" || c.status === "postponed";
  const actions = el("div", { class: "featured-actions" });
  const named = (text) => t("featuredTicketsFor", { label: text, band: label.band, place: label.place, date: label.date });
  // BOLO-148: same action as the rows (amount only when there is one, never a dangling separator)
  const ticket = off ? null : renderSaleAction(c, stateOf(c, now, sale.siblings ?? []), { anchor, now, withPrice: true, labelKey: "featuredTicketsFor", pageLink: false });
  if (ticket) {
    actions.append(ticket);
  } else if (c.slug) {
    const text = t("concertPage");
    const page = el("a", { href: localHref(concertPath(c.slug)), "data-link": "", class: "concert-link", "aria-label": named(text) }, text);
    actions.append(page);
  }
  const options = { artist: c.artist ?? "", doorsLabel: t("doorsLabel"), tbcLabel: t("dateTbcCalendar") };
  const concert = { date: c.date, dateEnd: c.dateEnd ?? null, dateConfirmed: c.dateConfirmed, time: c.time, doors: c.doors, city: c.city, venue: c.venue, ticketUrl: c.ticketUrl };
  if (!off) {
    const calText = t("featuredCalendar");
    const cal = el("button", { type: "button", class: "add-to-calendar", "aria-label": t("featuredCalendarFor", label) }, calText);
    cal.addEventListener("click", () => fileDownloader.download(icsFilename(concert, options.artist), buildIcs(concert, options)));
    actions.append(cal);
  }
  if (!c.price && !off && c.status !== "free") actions.append(el("span", { class: "featured-pending" }, t("pricePending")));
  const right = el("div", { class: "featured-body" }, kicker, el("h2", { class: "featured-band" }, name),
    el("p", { class: "featured-place" }, el("strong", {}, String(c.city ?? "").toUpperCase()), ` \u2014 ${c.venue ?? ""} \u00b7 ${c.timeInfo ?? c.when ?? ""}`),
    actions);
  return el("section", { id: anchor, tabindex: "-1", class: "featured", "aria-label": t("featuredLabel"), "data-date": c.date }, left, right);
}

const MAX_INLINE_SOURCES = 5;

function sourcesFooter(view) {
  const footer = el("footer", { class: "sources" });
  const links = (parent) => {
    view.sources.forEach((s, i) => {
      if (i > 0) parent.append(", ");
      parent.append(externalLink(s.url, s.text));
    });
    return parent;
  };
  if (view.sources.length > MAX_INLINE_SOURCES) {
    // Vista agregada: muchas fuentes, plegadas para no saturar la agenda
    footer.append(el("details", {}, el("summary", {}, t("sourcesCount", { n: view.sources.length })), links(el("p"))));
  } else if (view.sources.length > 0) {
    footer.append(links(el("p", {}, `${t("sources")} `)));
  }
  if (view.updated) footer.append(el("p", {}, t("dataUpdated", { date: view.updated })));
  return footer;
}

// `disabledOf(value)` returns the accessible text when the option is disabled (the selected option never is)
// Always groups by month: sticky h2 (name, outlined year, count) and rows numbered within the month
function groupByMonth(concerts, build) {
  const groups = new Map();
  concerts.forEach((c, i) => {
    const key = c.date.slice(0, 7);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(i);
  });
  return [...groups].map(([key, indexes]) => {
    const year = Number(key.slice(0, 4));
    const month = Number(key.slice(5, 7));
    const name = month >= 1 && month <= 12
      ? new Intl.DateTimeFormat(currentLanguage(), { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, 1))) : key;
    const heading = el("h2", { class: "month-heading" },
      el("span", { class: "month-name" }, name), " ", el("span", { class: "month-year" }, String(year)), " ",
      el("span", { class: "month-count" }, t("monthCount", { count: indexes.length, n: rowNumber(indexes.length) })));
    return el("li", { class: "month-group" }, heading, el("ul", { class: "month-concerts" }, ...indexes.map((i, n) => build(i, n + 1))));
  });
}

const pinFor = (container, city) => [...container.querySelectorAll(".map-pin")].find((p) => p.getAttribute("data-city") === city);

// BOLO-153: what to remove (one button per active filter, culprits named), widen dates and what goes on sale soon
function emptyHelp(concerts, filters, styleName, options, update) {
  const now = new Date();
  const tags = activeTags(filters, styleName, options).filter(([key]) => key !== "view");
  const blocking = new Set(culprits(concerts, filters, favorites.list(), now));
  const nodes = [];
  const names = tags.filter(([key]) => blocking.has(key)).map(([, label]) => label);
  if (names.length) nodes.push(el("p", { class: "empty-culprits" }, t("emptyCulprits", { filters: names.join(", ") })));
  const items = tags.map(([key, label]) => {
    const b = el("button", { type: "button", class: "empty-tag", "data-remove": key, "aria-label": t("removeFilter", { filter: label }) }, `${label} ✕`);
    b.addEventListener("click", () => update(removeFilter(filters, key), "filters-toggle"));
    return el("li", {}, b);
  });
  if (filters.from) {
    const widen = el("button", { type: "button", class: "empty-tag empty-widen" }, t("widenDates"));
    widen.addEventListener("click", () => update(removeFilter(filters, "dates"), "filters-toggle"));
    items.push(el("li", {}, widen));
  }
  if (items.length) nodes.push(el("ul", { class: "empty-filters" }, ...items));
  const soon = nearestSales(concerts, now, 3);
  if (soon.length) {
    const when = new Intl.DateTimeFormat(currentLanguage(), { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Madrid" });
    nodes.push(el("h3", { class: "empty-soon-title" }, t("emptySoonSales")),
      el("ul", { class: "empty-filters empty-soon" }, ...soon.map(({ concert, at }) => el("li", {},
        el("a", { href: localHref(concertPath(concert.slug)), "data-link": "", class: "concert-link" }, `${concert.artist} · ${concert.city} · ${when.format(at)}`)))));
  }
  return nodes;
}

function emptyText(filters, styleLabel, emptyKey = "noConcerts") {
  if (filters.near && !filters.q && !filters.onlyFavorites) {
    return t("noConcertsNear", { km: filters.near.radius, place: filters.near.geo ? t("nearGeo") : filters.near.city });
  }
  if (filters.q && !filters.onlyFavorites) return t("noConcertsSearch", { q: filters.q });
  if (filters.onlyFavorites) return t(favorites.list().length ? "noConcertsFavorites" : "noFavoritesFilter");
  if (filters.style) {
    const more = filters.city || filters.from;
    return t(more ? "noConcertsStyleMore" : "noConcertsStyle", { style: styleLabel });
  }
  const params = { city: filters.city, dates: filters.from && datesText(filters) };
  if (filters.city && filters.from) return t("noConcertsCityDates", params);
  if (filters.city) return t("noConcertsCity", params);
  if (filters.from) return t("noConcertsDates", params);
  return t(emptyKey);
}

// Style name in the given language; falls back to Spanish and then to the slug
function styleNameIn(styles, slug, lang) {
  const s = styles?.find((x) => x.slug === slug);
  return s?.name?.[lang] ?? s?.name?.es ?? slug;
}

// URL params (param, getter, label key) whose value is not valid are removed from the URL (BOLO-57)
const FILTER_PARAMS = [["estilo", (f) => f.style, "filterStyle"], ["ciudad", (f) => f.city, "filterCity"]];

// Only validates what can be validated: without a styles list or without concerts the values are kept
function cleanInvalidParams(filters, onFilters, { checkStyle, checkRest }) {
  if (!onFilters || typeof location === "undefined") return;
  const params = new URLSearchParams(location.search);
  const invalid = FILTER_PARAMS.filter(([param, get]) => (param === "estilo" ? checkStyle : checkRest) && params.get(param) && !get(filters))
    .map(([, , key]) => key);
  // Dates do not depend on the data (BOLO-111). The old ?mes= / ?month= and a clipped start are rewritten silently
  const old = params.has("mes") || params.has("month");
  if ((old || params.has("from") || params.has("to")) && !filters.from) invalid.push("datesTitle");
  const rewrite = old || (params.has("from") && params.get("from") !== filters.from);
  if (!invalid.length && !rewrite) return;
  onFilters(filters); // the caller rewrites the URL (replaceState) without the invalid values
  if (invalid.length) showToast({ message: t("invalidFilters", { filters: invalid.map((key) => t(key)).join(", ") }) });
}

// Change made by the user still to be announced (it survives the reload of a style change)
let pending = null;

function focusAfterRepaint(container, focus) {
  if (!focus) return;
  // Inside the dates sheet the scroll has just been restored: focusing must not move it
  if (/^(day|preset|month|date|dates)-/.test(focus)) return container.querySelector(`#${focus}`)?.focus({ preventScroll: true });
  if (focus.startsWith("city:")) {
    [...container.querySelectorAll("#filter-city button")].find((b) => b.dataset.city === focus.slice(5))?.focus();
  } else if (focus === "style-chip") container.querySelector('#filter-style [aria-pressed="true"]')?.focus();
  else container.querySelector(`#${focus}`)?.focus();
}

/**
 * Filters + list + sources in the same container. `state` ({ filters, mapCity, panelOpen, dates* }) belongs
 * to the caller so it survives repaints (for example a language change). `onFilters(filters)` is called when
 * the user changes the filters (the caller syncs the URL).
 */
export function renderList(container, view, state = {}, opts = {}) {
  const { onFilters, styles: styleList, onStyleChange, linkBands, header, emptyKey, hideFavoritesFilter, onVisible, featured: wantFeatured } = opts;
  const styles = styleList?.length ? styleList : undefined;
  // With a style filter the city options come from the unfiltered list, so they do not disappear
  const optionSource = view.optionConcerts ?? view.concerts;
  const options = { ...filterOptions(optionSource), styles: styles?.map((s) => s.slug) };
  state.filters = sanitizeFilters(state.filters ?? NO_FILTERS, options);
  cleanInvalidParams(state.filters, onFilters, { checkStyle: Boolean(styles), checkRest: optionSource.length > 0 });
  const lang = currentLanguage();
  const styleName = (slug) => styleNameIn(styles, slug, lang);
  const filtered = filterConcerts(view.concerts, state.filters, favorites.list());
  const hasConcerts = filtered.length > 0;
  const filtering = hasFilters(state.filters);
  const emptyDetail = emptyText(state.filters, styleName(state.filters.style), emptyKey);
  const empty = el(filtering ? "div" : "p", { id: "no-concerts", class: "empty" });
  if (filtering) {
    const clearAll = el("button", { type: "button", class: "empty-clear" }, t("clearFilters"));
    clearAll.addEventListener("click", () => update({ ...NO_FILTERS }, "filters-toggle"));
    empty.append(el("h2", { class: "empty-title" }, t("emptyTitle")), el("p", {}, emptyDetail),
      ...emptyHelp(view.concerts, state.filters, styleName, options, (f, focus) => update(f, focus)), clearAll);
  } else empty.append(emptyDetail);
  if (state.filters.q && !state.filters.onlyFavorites) empty.append(" ", suggestBandLink(state.filters.q));
  empty.hidden = hasConcerts;
  announcer(); // the live region must exist before its text changes
  const count = el("p", { class: "count" });
  count.hidden = view.concerts.length === 0;
  let listedCount = 0;
  const heading = el("h2", { class: "list-heading" }, t("listHeading"));
  heading.hidden = !hasConcerts;
  const cityNote = el("p", { class: "day-filter-note map-city-note" });
  const list = el("ul", { id: "concerts", class: "concerts", tabindex: "-1" });
  const featuredSlot = el("div", { class: "featured-slot" });
  const stripSlot = el("div", { class: "strip-slot" });
  // Anchors are computed over all the concerts so they do not change with the filters
  const anchors = new Map(view.concerts.map((c, i) => [c, uniqueAnchors(view.concerts)[i]]));
  // Live region: it must exist before its text changes
  const shareStatus = el("p", { class: "share-status", role: "status", "aria-live": "polite" });
  const siblingInputs = view.concerts.map(saleInput); // for "new date" (computed once per list)
  const paintList = () => {
    unregisterSaleRows(); // one clock for the page: forget the previous rows (and their timer) before repainting
    // A city chosen on the map filters the list (not in the URL)
    const listed = state.mapCity ? filtered.filter((c) => c.city === state.mapCity) : filtered;
    listedCount = listed.length;
    count.textContent = t("concertCount", { count: listed.length });
    // BOLO-109: without filters the first upcoming concert is featured and the list starts at the second
    const top = wantFeatured ? pickFeatured(listed, state) : null;
    const rest = top ? listed.filter((c) => c !== top) : listed;
    if (top) {
      // BOLO-148: the featured card is also on the clock (own build; the clock replaces it when its sale state changes)
      const buildFeatured = (now) => renderFeatured(top, anchors.get(top), { siblings: siblingInputs, now });
      const card = buildFeatured(new Date());
      registerSale(card, { concert: top, siblings: siblingInputs, build: buildFeatured });
      featuredSlot.replaceChildren(card);
    } else featuredSlot.replaceChildren();
    // BOLO-150: franja de venta (reloj real en el cliente, sin peticiones nuevas)
    if (wantFeatured && canShowStrip(state)) {
      // BOLO-148: the strip is on the clock too (a hidden placeholder keeps its place while it has no candidates)
      const buildStripNode = (now) => renderTicketStrip(listed, { now, favorites: new Set(favorites.list()) }) ?? el("div", { class: "strip-empty", hidden: "" });
      const strip = buildStripNode(new Date());
      registerSale(strip, { build: buildStripNode, probe: (now) => stripProbe(listed, now, new Set(favorites.list())) });
      stripSlot.replaceChildren(strip);
    } else stripSlot.replaceChildren();
    list.replaceChildren(...groupByMonth(rest, (i, n) => {
      const c = rest[i];
      const build = (now) => concertItem(c, anchors.get(c), shareStatus, linkBands, true, n, { now, siblings: siblingInputs });
      const li = build(new Date());
      registerSale(li, { concert: c, siblings: siblingInputs, build });
      return li;
    }));
    startSaleClock();
    cityNote.hidden = !state.mapCity;
    if (state.mapCity) {
      const clearCity = el("button", { type: "button", class: "clear-day" }, t("mapClearCity"));
      clearCity.addEventListener("click", () => {
        const city = state.mapCity;
        state.mapCity = null;
        pending = { label: "" };
        renderList(container, view, state, opts);
        pinFor(container, city)?.focus();
      });
      cityNote.replaceChildren(t("mapShowingCity", { city: state.mapCity }), " ", clearCity);
    } else cityNote.replaceChildren();
    // The caller learns which concerts are visible (filters + map city), e.g. to filter the directory of bands
    onVisible?.(listed, state);
  };
  const update = (filters, focus) => {
    const styleChanged = filters.style !== state.filters.style;
    const label = changeLabel(state.filters, filters, styleName, options);
    if (label !== null) pending = { label };
    state.filters = filters;
    onFilters?.(filters);
    // The server resolves the style: the caller reloads and repaints
    if (styleChanged && onStyleChange) return onStyleChange(filters);
    state.mapCity = null;
    renderList(container, view, state, opts);
    focusAfterRepaint(container, focus); // the repaint replaced the DOM
  };
  // `header` is a function so each repaint builds a fresh node (and picks up the active language)
  const nodes = header ? [header()] : [];
  const withFavorites = Boolean(linkBands) && !hideFavoritesFilter;
  const withViewToggle = Boolean(options.places?.length && linkBands);
  if (styles || optionSource.length >= 2) {
    nodes.push(renderFilterBar({ options, filters: state.filters, update, withFavorites, concerts: optionSource, listed: view.concerts, state, total: filtered.length, withViewToggle }));
    if (withFavorites) nodes.push(renderQuickChips({ filters: state.filters, concerts: view.concerts, update }));
  } else if (withViewToggle) nodes.push(viewToggle(state.filters, update));
  if (styles) nodes.push(renderStyleChips({ styles, styleName, filters: state.filters, update }));
  const checked = el("span", { class: "checked-on" }, view.updated ? `· ${t("filtersCheckedOn", { date: formatDate(view.updated, lang) })}` : "");
  checked.hidden = count.hidden || !view.updated;
  nodes.push(el("div", { class: "filter-status" }, count, " ", checked, " ", ...renderFilterTags({ filters: state.filters, styleName, update, options })));
  // Map view (BOLO-74): above the list, which stays as the accessible alternative
  if (state.filters.view === "map" && linkBands) {
    const near = state.filters.near;
    nodes.push(renderConcertMap(filtered, { origin: originOf(near, view.concerts), radius: near?.radius, selected: state.mapCity,
      onSelect: (city) => {
        state.mapCity = city;
        pending = { label: city ?? "" };
        renderList(container, view, state, opts);
        (city ? pinFor(container, city) : container.querySelector("#view-map"))?.focus();
      } }));
  }
  paintList();
  nodes.push(featuredSlot, stripSlot, cityNote, heading, list,
    shareStatus,
    empty,
    sourcesFooter(view));
  container.replaceChildren(...nodes);
  restorePanel(container, state);
  if (pending) announceCount(pending.label, listedCount);
  pending = null;
}

// #listing is not a live region (it would read the whole list): loading and stale data go to the persistent one
let loadMessage = "";

function announceLoad(text) {
  announcer().textContent = loadMessage = text;
}

export function clearLoadAnnouncement() {
  if (loadMessage && announcer().textContent === loadMessage) announcer().textContent = "";
  loadMessage = "";
}

/** Skeleton with the shape of the list; hidden from assistive tech, with a single status text. */
export function renderLoading(container) {
  const items = [0, 1, 2].map(() =>
    el("li", { class: "concert skeleton", "aria-hidden": "true" },
      el("span", { class: "skeleton-date" }),
      el("span", { class: "skeleton-lines" }, el("span", { class: "skeleton-line" }), el("span", { class: "skeleton-line short" }))));
  container.replaceChildren(
    el("p", { class: "status" }, t("loading")),
    el("ul", { class: "concerts", "aria-hidden": "true" }, ...items));
  announceLoad(t("loading"));
}

function errorText(kind) {
  if (kind === "offline") return t("errorOffline");
  if (kind === "server") return t("errorServer");
  return t("error");
}

function retryButton(onRetry) {
  const button = el("button", { type: "button", class: "retry" }, t("retry"));
  button.addEventListener("click", onRetry);
  return button;
}

export function renderError(container, onRetry, kind) {
  container.replaceChildren(
    el("div", { role: "alert" }, el("p", { class: "status error" }, errorText(kind)), retryButton(onRetry)));
}

/** Notice placed before the previous listing when a reload fails. No role="alert": it is not urgent. */
export function renderStaleNotice(container, onRetry) {
  container.prepend(el("div", { class: "stale" }, el("p", { class: "status error" }, t("errorStale")), retryButton(onRetry)));
  announceLoad(t("errorStale"));
}

/** Directory of bands: a list of links with their styles as text. */
export function renderDirectory(bands, styles, heading = t("bandsHeading"), source = "directory") {
  const lang = currentLanguage();
  const nameOf = (slug) => styleNameIn(styles, slug, lang);
  const items = bands.map((b) => {
    const slugs = [b.styles?.primary, ...(b.styles?.secondary ?? [])].filter(Boolean);
    const a = el("a", { href: localHref(`/bands/${encodeURIComponent(b.slug)}`), "data-link": "" }, b.name);
    const li = el("li", {}, a, renderFavoriteButton({ slug: b.slug, name: b.name, source }));
    if (slugs.length) li.append(el("span", { class: "band-styles" }, t("bandStyles", { styles: slugs.map(nameOf).join(", ") })));
    return li;
  });
  return el("section", { class: "directory", "aria-labelledby": "directory-heading" },
    el("h2", { id: "directory-heading" }, heading),
    el("p", { class: "count", "aria-live": "polite" }, t("directoryCount", { count: bands.length })),
    bands.length ? el("ul", {}, ...items) : null);
}

/** Band card: name and links to its styles (primary first). `styles` is the /api/styles list (may be null). */
const SOCIAL_KEYS = ["spotify", "youtube", "instagram", "bandcamp", "x", "facebook"];
// i18n key of a network: "bandLink" + the capitalised name
const linkKey = (name) => `bandLink${name[0].toUpperCase()}${name.slice(1)}`;

// Band links (the API already filters them; here only https and known keys are required)
function bandLinks(band) {
  const entries = [];
  if (isSafeHttpsUrl(band.website)) entries.push(["bandLinkWebsite", band.website]);
  for (const [key, url] of Object.entries(band.social ?? {})) {
    if (SOCIAL_KEYS.includes(key) && isSafeHttpsUrl(url)) entries.push([linkKey(key), url]);
  }
  if (entries.length === 0) return null;
  const items = entries.map(([key, url]) => {
    const label = t(key);
    const a = externalLink(url, label);
    a.setAttribute("aria-label", t("bandLinkNewTab", { label, name: band.name }));
    return el("li", {}, a);
  });
  return el("ul", { class: "band-links", "aria-label": t("bandLinksLabel", { name: band.name }) }, ...items);
}

export function renderBandCard(band, styles) {
  const lang = currentLanguage();
  const slugs = [band.styles?.primary, ...(band.styles?.secondary ?? [])].filter(Boolean);
  const avatar = el("span", { class: `band-avatar hue-${avatarHue(band.slug)}`, "aria-hidden": "true" }, initials(band.name));
  const card = el("section", { class: "band-card", "aria-labelledby": "band-card-heading" },
    el("div", { class: "band-card-head" }, avatar, el("h2", { id: "band-card-heading" }, band.name),
      renderFavoriteButton({ slug: band.slug, name: band.name, source: "band" })));
  const bio = band.bio?.[lang];
  if (typeof bio === "string" && bio.trim()) card.append(el("p", { class: "band-bio" }, bio));
  const links = bandLinks(band);
  if (links) card.append(links);
  if (slugs.length) {
    const items = slugs.map((slug) =>
      el("li", {}, el("a", { href: localHref(`/styles/${encodeURIComponent(slug)}`), "data-link": "" }, styleNameIn(styles, slug, lang))));
    card.append(el("p", { class: "band-card-label" }, t("bandCardStyles")), el("ul", { class: "band-card-styles" }, ...items));
  }
  card.append(renderSubscribe({ webcal: bandFeedUrl(band.slug), https: bandFeedUrl(band.slug, { https: true }), name: band.name }));
  return card;
}

// Statuses the tickets block of the concert page repeats in its state line
const STATUS_IN_BLOCK = new Set(["cancelled", "postponed", "sold_out", "free"]);

/** Concert page: the same card as the listing, without the link to itself. `status` is the live region. */
export function renderConcertCard(container, c) {
  const status = el("p", { class: "list-status", role: "status", "aria-live": "polite" });
  unregisterSaleRows();
  const now = new Date();
  // A concert that already happened has no tickets block (it would say "unconfirmed" with no action): the card keeps its sale info
  const showBlock = !isConcertPast(c, now);
  const row = concertItem(c, "concert", status, false, false, 0, { now, hideSale: showBlock });
  const list = el("ul", { class: "concerts", id: "concerts" }, row);
  // Tickets block right under the card (the concert page has no map): the clock rebuilds it when its state changes
  const build = (now) => renderTicketsBlock(c, { now, priceNode: priceElement(c, c.status === "cancelled" || c.status === "postponed") });
  if (showBlock) {
    const block = build(now);
    registerSale(block, { concert: c, build });
    startSaleClock();
    container.replaceChildren(list, block, status);
  } else container.replaceChildren(list, status);
  const history = historySection(c.history ?? []);
  if (history) container.append(history);
}

// Text of a value of the history: states are translated, the rest is shown as is (always as text)
function historyValue(change, value) {
  if (value === null || value === undefined) return t("historyNone");
  return change === "status" && Object.hasOwn(STATUS_KEYS, value) ? t(STATUS_KEYS[value]) : value;
}

const HISTORY_KEYS = { status: "historyChangeStatus", date: "historyChangeDate", venue: "historyChangeVenue", time: "historyChangeTime", ticket_url: "historyChangeTicketUrl" };

function historySection(history) {
  if (history.length === 0) return null;
  const items = history.filter((h) => Object.hasOwn(HISTORY_KEYS, h.change)).map((h) =>
    el("li", {}, `${formatDate(h.on, currentLanguage())}: ${t(HISTORY_KEYS[h.change])}: ${historyValue(h.change, h.from)} \u2192 ${historyValue(h.change, h.to)}`));
  if (items.length === 0) return null;
  return el("details", { class: "history" }, el("summary", {}, t("historyHeading")), el("ul", {}, ...items));
}
