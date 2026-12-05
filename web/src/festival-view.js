// /festivals/:slug page (BOLO-80): dates, venue, pass and lineup. Nodes are built with textContent only.
import { t, localHref } from "./i18n.js";
import { isSafeHttpsUrl } from "./shared/safe-url.js";
import { concertPath } from "./shared/paths.ts";

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
}

const external = (url, text) => (isSafeHttpsUrl(url) ? el("a", { href: url, target: "_blank", rel: "noopener noreferrer" }, text) : null);

export function paintFestival(container, f, locale = "es") {
  const fmt = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const day = (iso) => fmt.format(new Date(`${iso}T00:00:00Z`));
  const dates = f.start_date === f.end_date ? day(f.start_date) : `${day(f.start_date)} - ${day(f.end_date)}`;
  const price = f.pass?.price ? ` (${new Intl.NumberFormat(locale, { style: "currency", currency: f.pass.price.currency }).format(f.pass.price.amount)})` : "";
  const links = [
    external(f.website, t("festivalWebsite")),
    external(f.pass?.url, `${t("festivalPass")}${price}`),
    external(f.day_tickets_url, t("festivalDayTickets")),
  ].filter(Boolean).map((a) => el("li", {}, a));
  const lineup = (f.lineup ?? []).map((c) => el("li", {},
    el("a", { href: localHref(concertPath(c.slug)), "data-link": "" }, `${c.band.name} - ${day(c.date)}`)));
  container.replaceChildren(
    el("p", { className: "festival-info" }, `${dates} · ${f.venue}, ${f.city}`),
    ...(links.length ? [el("ul", { className: "festival-links" }, ...links)] : []),
    el("h2", {}, t("festivalLineup")),
    lineup.length ? el("ul", { className: "festival-lineup" }, ...lineup) : el("p", { className: "empty" }, t("festivalNoLineup")),
  );
}
