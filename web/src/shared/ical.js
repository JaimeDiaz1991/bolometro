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
