// /entradas (BOLO-152): the sale strip on its own page, with no filters. Reuses the strip of the home page.
import { favorites } from "./favorites.js";
import { localHref, t } from "./i18n.js";
import { renderTicketStrip } from "./ticket-strip-view.js";

// BOLO-190: access to /rumores from here (the bottom nav keeps its four destinations)
function rumorsLink() {
  const p = document.createElement("p");
  const a = document.createElement("a");
  a.href = localHref("/rumores");
  a.setAttribute("data-link", "");
  a.textContent = t("rumorAllLink");
  p.append(a);
  return p;
}

export function paintTickets(container, concerts, { now = new Date() } = {}) {
  const strip = renderTicketStrip(concerts, { now, favorites: new Set(favorites.list()), seeAll: false });
  if (strip) {
    container.replaceChildren(strip, rumorsLink());
    return;
  }
  const empty = document.createElement("p");
  empty.className = "empty";
  empty.id = "tickets-empty";
  empty.textContent = t("ticketsEmpty");
  container.replaceChildren(empty, rumorsLink());
}
