// View model -> DOM nodes. Data is never parsed as HTML: everything goes through createElement/textContent.
import { isSafeHttpsUrl } from "./shared/safe-url.js";
import { renderReportDialog } from "./feedback-form.js";
import { renderActionsMenu } from "./actions-menu.js";
import { renderCalendar } from "./calendar-render.js";
import { monthLabel } from "./calendar.js";
import { renderConcertMap } from "./concert-map.js";
import { favorites } from "./favorites.js";
import { DEFAULT_RADIUS, originOf, RADIUS_OPTIONS, requestPosition, setUserPosition } from "./nearby.js";
import { renderSearchBox, suggestBandLink } from "./search-box.js";
import { navigate } from "./router.js";
import { renderFavoriteButton } from "./favorite-button.js";
import { filterConcerts, filterOptions, hasFestivals, hasFilters, NO_FILTERS, sanitizeFilters } from "./filters.js";
import { buildIcs, googleCalendarUrl, icsFilename } from "./ics.js";
import { track, trackTicketClick } from "./analytics.js";
import { currentLanguage, localHref, t } from "./i18n.js";
import { mapsUrl } from "./map.js";
import { priceShort, rowNumber, STATUS_KEYS, statusText, ticketAction } from "./view.js";
import { formatDate } from "./format.ts";
import { concertPath } from "./shared/paths.ts";
import { hideToast, showToast } from "./toast.js";
import { avatarHue, initials } from "./band-avatar.js";
import { canShareNatively } from "./native-ui.js";
import { bandFeedUrl } from "./shared/ical.js";
import { renderSubscribe } from "./subscribe.js";
import { pickFeatured, stampKind } from "./featured.js";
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

function concertItem(c, anchor, status, linkBands, pageLink = true, rowNo = 0) {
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
  if (c.isNext || Object.hasOwn(STATUS_KEYS, c.status)) {
    const labels = el("span", { class: "labels" });
    if (c.isNext) labels.append(el("span", { class: "badge" }, t("next")));
    if (Object.hasOwn(STATUS_KEYS, c.status)) {
      labels.append(el("span", { class: `status status-${c.status}` }, statusText(c)));
    }
    if (c.isNext && c.daysLeft !== null && c.daysLeft !== undefined) {
      const text = c.daysLeft === 0 ? t("today") : t("daysLeft", { count: c.daysLeft });
      labels.append(el("span", { class: "countdown" }, text));
    }
    details.prepend(labels);
  }
  const li = el("li", { id: anchor, tabindex: "-1", class: `concert${c.isNext ? " next" : ""}${off ? " concert--off" : ""}`, "data-date": c.date }, dateBlock, details);
  if (c.festival) {
    details.append(el("p", { class: "festival-tag" }, el("a", { href: localHref(`/festivals/${encodeURIComponent(c.festival)}`), "data-link": "", "aria-label": t("festivalPageFor", { city: c.city, date: c.fullDate ?? c.date }) }, t("festivalPage"))));
  }
  const priceNode = priceElement(c, off);
  if (priceNode) priceNode.classList.add("price-die");
  // Mobile: short price in the metadata (the die-cut price shows on wide rows)
  const short = priceShort(c);
  if (short && !off) details.append(el("span", { class: c.price ? "price-short" : "price-short price-pending" }, short));
  // Visible primary action: tickets, else concert page, else directions. The rest goes in the "more actions" menu
  const primary = [];
  const menu = [];
  const ticket = ticketAction(c);
  if (ticket) {
    const sold = ticket.kind === "soldOut";
    const link = externalLink(ticket.url, t(sold ? "ticketsSoldOut" : "tickets"), sold ? "tickets secondary" : "tickets");
    link.addEventListener("click", trackTicketClick);
    primary.push(link);
  }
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
  const calendar = off ? null : calendarActions(c); // an event that does not happen is not saved to the calendar
  const share = shareButton(c, anchor, status);
  const report = c.slug ? renderReportDialog({ id: `${anchor}-reportar`, slug: c.slug, buttonLabel: t("reportErrorFor", labelParams(c)) }) : null;
  // Mobile: "Tickets" moves into the menu (the class hides it on wide rows via container query)
  const ticketCopy = ticket ? externalLink(ticket.url, t(ticket.kind === "soldOut" ? "ticketsSoldOut" : "tickets"), "menu-tickets menu-only-narrow") : null;
  if (ticketCopy) ticketCopy.addEventListener("click", trackTicketClick);
  menu.push(...[ticketCopy, narrowCopy, page, directions, calendar, share.button, report?.button].filter(Boolean));
  const menuLabel = t("moreActionsFor", labelParams(c));
  const actions = el("div", { class: "row-actions concert-actions" }, ...(priceNode ? [priceNode] : []), ...primary);
  const fixed = el("div", { class: "row-fixed" }, ...(heart ? [heart] : []),
    renderActionsMenu({ id: `${anchor}-acciones`, label: menuLabel, items: menu, extras: [share.dialog, report?.dialog].filter(Boolean) }));
  li.append(actions, fixed);
  return li;
}


// BOLO-109: featured next-concert block in poster format (negative on the left, band and actions on the right)
function renderFeatured(c, anchor) {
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
  const ticket = ticketAction(c);
  const named = (text) => t("featuredTicketsFor", { label: text, band: label.band, place: label.place, date: label.date });
  if (ticket) {
    const sold = ticket.kind === "soldOut";
    // Never a dangling separator with an empty price: the amount is only appended when there is one
    const text = !sold && c.price?.text ? t("featuredTickets", { price: c.price.text }) : t(sold ? "ticketsSoldOut" : "tickets");
    const link = externalLink(ticket.url, text, sold ? "tickets secondary" : "tickets");
    link.setAttribute("aria-label", named(text));
    link.addEventListener("click", trackTicketClick);
    actions.append(link);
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
function selectField(id, labelText, allText, values, selected, labelOf, onChange, disabledOf = () => "") {
  const select = el("select", { id, name: id });
  select.append(el("option", { value: "" }, allText));
  for (const value of values) {
    const option = el("option", { value }, labelOf(value));
    const why = value === selected ? "" : disabledOf(value);
    if (why) {
      option.disabled = true;
      option.setAttribute("aria-label", `${labelOf(value).replace(/ \(\d+\)$/, "")}, ${why}`);
    }
    if (value === selected) option.selected = true;
    select.append(option);
  }
  select.value = selected;
  select.addEventListener("change", () => onChange(select.value));
  return el("div", { class: "filter" }, el("label", { for: id }, labelText), select);
}

const monthText = (value) => monthLabel({ year: Number(value.slice(0, 4)), month: Number(value.slice(5, 7)) }, currentLanguage());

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

// "Include festivals" checkbox (BOLO-80): unchecked = ?festivals=0
function festivalsToggle(filters, update) {
  const input = el("input", { type: "checkbox", id: "filter-festivals", name: "filter-festivals" });
  input.checked = !filters.hideFestivals;
  input.addEventListener("change", () => {
    const next = { ...filters, hideFestivals: !input.checked };
    if (!next.hideFestivals) delete next.hideFestivals;
    update(next, "filter-festivals");
  });
  return el("label", { class: "filter filter-festivals", for: "filter-festivals" }, input, " ", t("filterFestivals"));
}

// "Only favorites" toggle; disabled (but still usable to switch off) when there are no favorites.
// The explanation lives in a hidden element referenced by aria-describedby, so the accessible name stays "Only favorites".
const FAV_HINT_ID = "filter-fav-hint";

function paintFavoritesFilter(button) {
  const none = favorites.list().length === 0;
  const active = button.getAttribute("aria-pressed") === "true";
  button.disabled = none && !active;
  if (none) button.setAttribute("aria-describedby", FAV_HINT_ID);
  else button.removeAttribute("aria-describedby");
}

// One global listener (as in favorite-button.js): repaints the toggle when favorites change, no cleanup needed
favorites.subscribe(() => document.querySelectorAll("#filter-fav").forEach(paintFavoritesFilter));

function favoritesFilterButton(filters, update) {
  const active = Boolean(filters.onlyFavorites);
  const button = el("button", { type: "button", id: "filter-fav", class: "filter-fav", "aria-pressed": String(active) }, t("onlyFavorites"));
  const hint = el("span", { id: FAV_HINT_ID, hidden: "" }, t("noFavoritesFilter"));
  button.addEventListener("click", () => {
    const next = { ...filters, onlyFavorites: !active };
    if (!next.onlyFavorites) delete next.onlyFavorites;
    track("favorites_filter_toggle");
    update(next, "filter-fav");
  });
  paintFavoritesFilter(button);
  return [button, hint]; // the hint stays hidden: aria-describedby still reads it
}

// "Near me" (BOLO-74): origin city or geolocation (on click only), and radius. `state.nearStatus` keeps the last error across repaints
const NEAR_GEO = "__geo";
const kilometers = (km) => new Intl.NumberFormat(currentLanguage(), { style: "unit", unit: "kilometer" }).format(km);
const NEAR_ERRORS = { denied: "nearDenied", unsupported: "nearUnsupported", timeout: "nearTimeout", unavailable: "nearUnavailable" };

function nearControls(options, filters, update, state) {
  const near = filters.near;
  const radius = near?.radius ?? DEFAULT_RADIUS;
  const origin = selectField("filter-near", t("nearLabel"), t("nearNone"), [...(near?.geo ? [NEAR_GEO] : []), ...(options.places ?? [])],
    near?.geo ? NEAR_GEO : near?.city ?? "", (v) => (v === NEAR_GEO ? t("nearGeo") : v),
    (value) => {
      state.nearStatus = null;
      const { near: _old, ...rest } = filters;
      update(value ? { ...rest, near: value === NEAR_GEO ? near : { city: value, radius } } : rest, "filter-near");
    });
  const radiusSelect = el("select", { id: "filter-radius", name: "filter-radius" });
  for (const km of RADIUS_OPTIONS) radiusSelect.append(el("option", { value: String(km) }, kilometers(km)));
  radiusSelect.value = String(radius);
  radiusSelect.disabled = !near;
  radiusSelect.addEventListener("change", () => update({ ...filters, near: { ...near, radius: Number(radiusSelect.value) } }, "filter-radius"));
  const locate = el("button", { type: "button", id: "near-me", class: "near-me" }, t("nearUseLocation"));
  locate.addEventListener("click", () => {
    // The position stays in memory (nearby.js): it is not stored, written to the URL or sent anywhere
    requestPosition(globalThis.navigator?.geolocation, (point) => {
      setUserPosition(point);
      state.nearStatus = null;
      update({ ...filters, near: { geo: true, radius } }, "near-me");
    }, (kind) => {
      state.nearStatus = NEAR_ERRORS[kind];
      update(filters, "near-me");
    });
  });
  const message = state.nearStatus ? t(state.nearStatus) : near?.geo ? t("nearUsing") : "";
  const status = el("p", { class: "near-status", role: "status" }, message);
  return [origin, el("div", { class: "filter" }, el("label", { for: "filter-radius" }, t("nearRadius")), radiusSelect), locate, status];
}

const pinFor = (container, city) => [...container.querySelectorAll(".map-pin")].find((p) => p.getAttribute("data-city") === city);

// "List | Map" switch: two buttons with aria-pressed (the list always stays as the accessible alternative)
function viewToggle(filters, update) {
  const button = (view, key) => {
    const b = el("button", { type: "button", class: "view-option", "aria-pressed": String((filters.view === "map") === (view === "map")) }, t(key));
    b.addEventListener("click", () => {
      const { view: _old, ...rest } = filters;
      update(view === "map" ? { ...rest, view } : rest, `view-${view}`);
    });
    b.id = `view-${view}`;
    return b;
  };
  return el("div", { class: "view-toggle", role: "group", "aria-label": t("viewLabel") }, button("list", "viewList"), button("map", "viewMap"));
}

// Search form with the city and month selects and the "clear filters" button
function renderFilters(options, filters, update, styles, styleName, withFavorites, concerts = [], state = {}) {
  const clear = el("button", { type: "button", class: "clear-filters" }, t("clearFilters"));
  clear.disabled = !hasFilters(filters);
  clear.addEventListener("click", () => update({ ...NO_FILTERS }, styles ? "filter-style" : "filter-city"));
  // Sin `concerts` en la API no se deshabilita nada
  const countOf = (slug) => {
    const n = styles?.find((s) => s.slug === slug)?.concerts;
    return Number.isInteger(n) ? n : undefined;
  };
  const styleField = styles
    ? [selectField("filter-style", t("filterStyle"), t("allStyles"), styles.map((s) => s.slug), filters.style,
      (slug) => {
        const n = countOf(slug);
        return n === undefined ? styleName(slug) : `${styleName(slug)} (${n})`;
      },
      (style) => update({ ...filters, style }, "filter-style"),
      (slug) => (countOf(slug) === 0 ? t("styleNoConcerts") : ""))]
    : [];
  const favoritesToggle = withFavorites ? favoritesFilterButton(filters, update) : [];
  const searchBox = withFavorites ? [renderSearchBox({ concerts, query: filters.q ?? "",
    onQuery: (q) => update({ ...filters, q }, "search-box-input"), onCity: (city) => update({ ...filters, city, q: "" }, "filter-city"),
    onNavigate: navigate })] : [];
  const form = el("form", { class: "filters", role: "search", "aria-label": t("filtersLabel") },
    ...searchBox,
    ...styleField,
    selectField("filter-city", t("filterCity"), t("allCities"), options.cities, filters.city,
      (v) => (options.metro?.includes(v) ? t("metroArea", { area: v }) : v),
      (city) => update({ ...filters, city }, "filter-city")),
    selectField("filter-month", t("filterMonth"), t("allMonths"), options.months, filters.month, monthText,
      (month) => update({ ...filters, month }, "filter-month")),
    ...favoritesToggle,
    ...(withFavorites && hasFestivals(concerts) ? [festivalsToggle(filters, update)] : []),
    ...(withFavorites && options.places?.length ? nearControls(options, filters, update, state) : []),
    clear);
  form.addEventListener("submit", (event) => event.preventDefault());
  return form;
}

function emptyText(filters, styleLabel, emptyKey = "noConcerts") {
  if (filters.near && !filters.q && !filters.onlyFavorites) {
    return t("noConcertsNear", { km: filters.near.radius, place: filters.near.geo ? t("nearGeo") : filters.near.city });
  }
  if (filters.q && !filters.onlyFavorites) return t("noConcertsSearch", { q: filters.q });
  if (filters.onlyFavorites) return t(favorites.list().length ? "noConcertsFavorites" : "noFavoritesFilter");
  if (filters.style) {
    const more = filters.city || filters.month;
    return t(more ? "noConcertsStyleMore" : "noConcertsStyle", { style: styleLabel });
  }
  const params = { city: filters.city, month: filters.month && monthText(filters.month) };
  if (filters.city && filters.month) return t("noConcertsCityMonth", params);
  if (filters.city) return t("noConcertsCity", params);
  if (filters.month) return t("noConcertsMonth", params);
  return t(emptyKey);
}

// Style name in the given language; falls back to Spanish and then to the slug
function styleNameIn(styles, slug, lang) {
  const s = styles?.find((x) => x.slug === slug);
  return s?.name?.[lang] ?? s?.name?.es ?? slug;
}

// URL params (param, getter, label key) whose value is not valid are removed from the URL (BOLO-57)
const FILTER_PARAMS = [["estilo", (f) => f.style, "filterStyle"], ["ciudad", (f) => f.city, "filterCity"], ["mes", (f) => f.month, "filterMonth"]];

// Only validates what can be validated: without a styles list or without concerts the values are kept
function cleanInvalidParams(filters, onFilters, { checkStyle, checkRest }) {
  if (!onFilters || typeof location === "undefined") return;
  const params = new URLSearchParams(location.search);
  const invalid = FILTER_PARAMS.filter(([param, get]) => (param === "estilo" ? checkStyle : checkRest) && params.get(param) && !get(filters));
  if (!invalid.length) return;
  onFilters(filters); // the caller rewrites the URL (replaceState) without the invalid values
  showToast({ message: t("invalidFilters", { filters: invalid.map(([, , key]) => t(key)).join(", ") }) });
}

/**
 * Filters + calendar + list + sources in the same container. `state` ({ month, selectedDate, filters }) belongs
 * to the caller so it survives repaints (for example a language change). `onFilters(filters)` is called when
 * the user changes the filters (the caller syncs the URL).
 */
export function renderList(container, view, state = {}, opts = {}) {
  const { onFilters, styles: styleList, onStyleChange, linkBands, header, emptyKey, hideFavoritesFilter, onVisible, featured: wantFeatured } = opts;
  const styles = styleList?.length ? styleList : undefined;
  // With a style filter the city/month options come from the unfiltered list, so they do not disappear
  const optionSource = view.optionConcerts ?? view.concerts;
  const options = { ...filterOptions(optionSource), styles: styles?.map((s) => s.slug) };
  state.filters = sanitizeFilters(state.filters ?? NO_FILTERS, options);
  cleanInvalidParams(state.filters, onFilters, { checkStyle: Boolean(styles), checkRest: optionSource.length > 0 });
  const lang = currentLanguage();
  const styleName = (slug) => styleNameIn(styles, slug, lang);
  const filtered = filterConcerts(view.concerts, state.filters, favorites.list());
  const hasConcerts = filtered.length > 0;
  const empty = el("p", { id: "no-concerts", class: "empty" }, emptyText(state.filters, styleName(state.filters.style), emptyKey));
  if (state.filters.q && !state.filters.onlyFavorites) empty.append(" ", suggestBandLink(state.filters.q));
  empty.hidden = hasConcerts;
  // The counter is always visible when there is data: it is the live region that announces filter changes
  const count = el("p", { class: "count", "aria-live": "polite" });
  count.hidden = view.concerts.length === 0;
  const heading = el("h2", { class: "list-heading" }, t("listHeading"));
  heading.hidden = !hasConcerts;
  // Calendar day filter: repaints only the counter, note and list (the calendar keeps focus)
  const dayNote = el("p", { class: "day-filter-note" });
  const cityNote = el("p", { class: "day-filter-note map-city-note" });
  const list = el("ul", { id: "concerts", class: "concerts" });
  const featuredSlot = el("div", { class: "featured-slot" });
  // Anchors are computed over all the concerts so they do not change with the filters
  const anchors = new Map(view.concerts.map((c, i) => [c, uniqueAnchors(view.concerts)[i]]));
  // Live region: it must exist before its text changes
  const shareStatus = el("p", { class: "share-status", role: "status", "aria-live": "polite" });
  const paintList = () => {
    const day = state.selectedDate;
    const byDay = day ? filtered.filter((c) => c.date === day) : filtered;
    // A city chosen on the map filters the list like the day does (not in the URL)
    const listed = state.mapCity ? byDay.filter((c) => c.city === state.mapCity) : byDay;
    count.textContent = t("concertCount", { count: listed.length });
    // BOLO-109: without filters the first upcoming concert is featured and the list starts at the second
    const top = wantFeatured ? pickFeatured(listed, state) : null;
    const rest = top ? listed.filter((c) => c !== top) : listed;
    featuredSlot.replaceChildren(...(top ? [renderFeatured(top, anchors.get(top))] : []));
    list.replaceChildren(...groupByMonth(rest, (i, n) => concertItem(rest[i], anchors.get(rest[i]), shareStatus, linkBands, true, n)));
    dayNote.hidden = !day;
    cityNote.hidden = !state.mapCity;
    if (state.mapCity) {
      const clearCity = el("button", { type: "button", class: "clear-day" }, t("mapClearCity"));
      clearCity.addEventListener("click", () => {
        const city = state.mapCity;
        state.mapCity = null;
        renderList(container, view, state, opts);
        pinFor(container, city)?.focus();
      });
      cityNote.replaceChildren(t("mapShowingCity", { city: state.mapCity }), " ", clearCity);
    } else cityNote.replaceChildren();
    // The caller learns which concerts are visible (filters + day), e.g. to filter the directory of bands
    onVisible?.(listed, state);
    if (!day) return dayNote.replaceChildren();
    const clear = el("button", { type: "button", class: "clear-day" }, t("clearDayFilter"));
    clear.addEventListener("click", () => {
      state.selectedDate = null;
      renderList(container, view, state, opts);
      container.querySelector(`button.has-concert[data-date="${day}"]`)?.focus();
    });
    dayNote.replaceChildren(t("showingDay", { date: filtered.find((c) => c.date === day)?.fullDate ?? day }), " ", clear);
  };
  const update = (filters, focusId) => {
    const styleChanged = filters.style !== state.filters.style;
    state.filters = filters;
    onFilters?.(filters);
    // The server resolves the style: the caller reloads and repaints
    if (styleChanged && onStyleChange) return onStyleChange(filters);
    delete state.month; // the calendar starts again from the filtered data
    state.selectedDate = null;
    state.mapCity = null;
    renderList(container, view, state, opts);
    container.querySelector(`#${focusId}`)?.focus(); // the repaint replaced the DOM
  };
  // `header` is a function so each repaint builds a fresh node (and picks up the active language)
  const nodes = header ? [header()] : [];
  if (styles || optionSource.length >= 2) nodes.push(renderFilters(options, state.filters, update, styles, styleName, Boolean(linkBands) && !hideFavoritesFilter, optionSource, state));
  // Map view (BOLO-74): above the list, which stays as the accessible alternative
  if (options.places?.length && linkBands) nodes.push(viewToggle(state.filters, update));
  if (state.filters.view === "map" && linkBands) {
    const near = state.filters.near;
    nodes.push(renderConcertMap(filtered, { origin: originOf(near, view.concerts), radius: near?.radius, selected: state.mapCity,
      onSelect: (city) => {
        state.mapCity = city;
        renderList(container, view, state, opts);
        (city ? pinFor(container, city) : container.querySelector("#view-map"))?.focus();
      } }));
  }
  // The calendar gets `filtered` so the other days stay available
  if (hasConcerts) nodes.push(renderCalendar(filtered, state, { linkBands, onSelect: paintList }));
  paintList();
  nodes.push(featuredSlot, count, dayNote, cityNote, heading, list,
    shareStatus,
    empty,
    sourcesFooter(view));
  container.replaceChildren(...nodes);
}

/** Skeleton with the shape of the list; hidden from assistive tech, with a single status text. */
export function renderLoading(container) {
  const items = [0, 1, 2].map(() =>
    el("li", { class: "concert skeleton", "aria-hidden": "true" },
      el("span", { class: "skeleton-date" }),
      el("span", { class: "skeleton-lines" }, el("span", { class: "skeleton-line" }), el("span", { class: "skeleton-line short" }))));
  container.replaceChildren(
    el("p", { class: "status", role: "status" }, t("loading")),
    el("ul", { class: "concerts", "aria-hidden": "true" }, ...items));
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

/** Notice placed before the previous listing when a reload fails. No role="alert": the container is already aria-live. */
export function renderStaleNotice(container, onRetry) {
  container.prepend(el("div", { class: "stale" }, el("p", { class: "status error" }, t("errorStale")), retryButton(onRetry)));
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

/** Concert page: the same card as the listing, without the link to itself. `status` is the live region. */
export function renderConcertCard(container, c) {
  const status = el("p", { class: "list-status", role: "status", "aria-live": "polite" });
  const list = el("ul", { class: "concerts", id: "concerts" }, concertItem(c, "concert", status, false, false));
  container.replaceChildren(list, status);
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
