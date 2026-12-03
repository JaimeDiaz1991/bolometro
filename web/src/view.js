// API data -> view model (pure, no DOM). Other renderers can reuse it.
import { daysUntil, formatDate, formatDateParts, todayMadrid } from "./format.js";
import { t } from "./i18n.js";
import { staleness } from "./staleness.js";

const isHttps = (url) => typeof url === "string" && url.startsWith("https://");

// "date · [time] · [Doors HH:MM] · [Time to be confirmed]"; the texts follow `locale` too
function when(c, locale) {
  const parts = [formatDate(c.date, locale)];
  if (c.time) parts.push(c.time);
  if (c.doors) parts.push(t("doors", { time: c.doors, lng: locale }));
  if (!c.time) parts.push(t("timeTbc", { lng: locale }));
  return parts.join(" · ");
}

// "[time] · [Doors HH:MM] · [Time to be confirmed]": the same as `when` without the date
function timeInfo(c, locale) {
  const parts = [];
  if (c.time) parts.push(c.time);
  if (c.doors) parts.push(t("doors", { time: c.doors, lng: locale }));
  if (!c.time) parts.push(t("timeTbc", { lng: locale }));
  return parts.join(" · ");
}

// The next concert is the one with the earliest date >= today (the order of the list is not assumed)
function nextDate(concerts, today) {
  const upcoming = (concerts ?? []).map((c) => c.date).filter((d) => d >= today).sort();
  return upcoming[0] ?? null;
}

const COUNTDOWN_DAYS = 30; // the countdown only shows when fewer days than this are left

export function toViewModel(data, locale, today = todayMadrid()) {
  const next = nextDate(data.concerts, today);
  let nextTaken = false; // two concerts on the same day: only the first one is "next"
  return {
    artist: data.artist ?? "",
    updated: data.updated_on ?? "",
    sources: (data.sources ?? [])
      .filter(isHttps)
      .map((url) => ({ url, text: url.slice("https://".length) })),
    concerts: (data.concerts ?? []).map((c) => {
      const isNext = c.date === next && !nextTaken;
      if (isNext) nextTaken = true;
      const days = isNext ? daysUntil(c.date, today) : null;
      return {
      date: c.date,
      fullDate: formatDate(c.date, locale),
      dateParts: formatDateParts(c.date, locale),
      isNext,
      daysLeft: days !== null && days < COUNTDOWN_DAYS ? days : null,
      timeInfo: timeInfo(c, locale),
      when: when(c, locale),
      time: c.time ?? null,
      doors: c.doors ?? null,
      artist: data.artist ?? "",
      timePending: !c.time,
      city: c.city,
      venue: c.venue,
      ticketUrl: isHttps(c.ticket_url) ? c.ticket_url : null,
      staleness: staleness(c.checked_on, today),
      };
    }),
  };
}
