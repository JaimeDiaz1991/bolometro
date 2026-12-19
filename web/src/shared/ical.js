// iCal feed URLs (BOLO-77). `webcal://` opens the subscription; the https version is for copying.
import { SITE_ORIGIN } from "../site.js";

/** The Worker accepts at most 100 slugs. */
export const MAX_FEED_SLUGS = 100;

function withScheme(path, https) {
  const url = `${SITE_ORIGIN}${path}`;
  return https ? url : url.replace(/^https:/, "webcal:");
}

export const bandFeedUrl = (slug, { https = false } = {}) => withScheme(`/ical/bands/${encodeURIComponent(slug)}.ics`, https);

/** null without favorites; trimmed to MAX_FEED_SLUGS. */
export function favoritesFeedUrl(slugs, { https = false } = {}) {
  if (!slugs?.length) return null;
  return withScheme(`/ical/favorites.ics?g=${slugs.slice(0, MAX_FEED_SLUGS).map(encodeURIComponent).join(",")}`, https);
}

/** Sale calendar (BOLO-186): every sale phase of every upcoming concert. `city` (area or city) is optional. */
export function salesFeedUrl({ city = "", https = false } = {}) {
  return withScheme(`/ical/entradas.ics${city ? `?city=${encodeURIComponent(city)}` : ""}`, https);
}

/** Google Calendar "add by URL" link: `cid` takes the webcal:// address, percent-encoded. */
export function googleCalendarSubscribeUrl(webcal) {
  return `https://calendar.google.com/calendar/u/0/r?cid=${encodeURIComponent(webcal)}`;
}
