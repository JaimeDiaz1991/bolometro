// /entradas (BOLO-152): the sale strip on its own page, with no filters. Reuses the strip of the home page.
import { favorites } from "./favorites.js";
import { t } from "./i18n.js";
import { renderSalesSubscribe } from "./subscribe.js";
import { renderTicketStrip } from "./ticket-strip-view.js";

export function paintTickets(container, concerts, { now = new Date() } = {}) {
  const strip = renderTicketStrip(concerts, { now, favorites: new Set(favorites.list()), seeAll: false });
  if (strip) {
    container.replaceChildren(strip, renderSalesSubscribe({ cities: concerts.map((c) => c.city) }));
    return;
  }
  const empty = document.createElement("p");
  empty.className = "empty";
  empty.id = "tickets-empty";
  empty.textContent = t("ticketsEmpty");
  container.replaceChildren(empty);
}
