// Datos de la API -> modelo de vista (puro, sin DOM). Lo pueden reutilizar otros renderizadores.
import { formatDate } from "./format.js";

const isHttps = (url) => typeof url === "string" && url.startsWith("https://");

export function toViewModel(data, locale = "es") {
  return {
    updated: data.updated_on ?? "",
    sources: (data.sources ?? [])
      .filter(isHttps)
      .map((url) => ({ url, text: url.slice("https://".length) })),
    concerts: (data.concerts ?? []).map((c) => ({
      date: c.date,
      when: formatDate(c.date, locale) + (c.time ? ` · ${c.time}` : ""),
      city: c.city,
      venue: c.venue,
      tickets: isHttps(c.ticket_url) ? c.ticket_url : null,
    })),
  };
}
