// API data -> view model (pure, no DOM). Other renderers can reuse it.
import { formatDate } from "./format.js";
import { t } from "./i18n.js";

const isHttps = (url) => typeof url === "string" && url.startsWith("https://");

// "date · [time] · [Doors HH:MM] · [Time to be confirmed]"; the texts follow `locale` too
function when(c, locale) {
  const parts = [formatDate(c.date, locale)];
  if (c.time) parts.push(c.time);
  if (c.doors) parts.push(t("doors", { time: c.doors, lng: locale }));
  if (!c.time) parts.push(t("timeTbc", { lng: locale }));
  return parts.join(" · ");
}

export function toViewModel(data, locale) {
  return {
    updated: data.updated_on ?? "",
    sources: (data.sources ?? [])
      .filter(isHttps)
      .map((url) => ({ url, text: url.slice("https://".length) })),
    concerts: (data.concerts ?? []).map((c) => ({
      date: c.date,
      when: when(c, locale),
      time: c.time ?? null,
      timePending: !c.time,
      city: c.city,
      venue: c.venue,
      ticketUrl: isHttps(c.ticket_url) ? c.ticket_url : null,
    })),
  };
}
