// API data -> view model (pure, no DOM). Other renderers can reuse it.
import { formatDate } from "./format.js";

const isHttps = (url) => typeof url === "string" && url.startsWith("https://");

export function toViewModel(data, locale) {
  return {
    updated: data.updated_on ?? "",
    sources: (data.sources ?? [])
      .filter(isHttps)
      .map((url) => ({ url, text: url.slice("https://".length) })),
    concerts: (data.concerts ?? []).map((c) => ({
      date: c.date,
      when: formatDate(c.date, locale) + (c.time ? ` · ${c.time}` : ""),
      time: c.time ?? null,
      city: c.city,
      venue: c.venue,
      ticketUrl: isHttps(c.ticket_url) ? c.ticket_url : null,
    })),
  };
}
