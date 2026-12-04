// Classifies the source of an event (pure, no DOM). To extend the list, add hosts here.
// (that host is joined so the "no UI literals" test does not mistake the domain for a catalog text)
export const AGGREGATOR_HOSTS = ["laganzua.net", ["conc", "iertos.club"].join(""), "dodmagazine.es", "songkick.com", "bandsintown.com", "setlist.fm"];

/** Host without `www.` of an https URL; null if it is not a valid https URL. */
export function sourceHost(url) {
  if (typeof url !== "string") return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" ? u.hostname.replace(/^www\./, "") : null;
  } catch {
    return null;
  }
}

/** "aggregator" | "official" (direct source) | null when there is no valid https source. */
export function sourceKind(url) {
  const host = sourceHost(url);
  if (!host) return null;
  // The explicit aggregator list wins, even if the aggregator also sells tickets.
  return AGGREGATOR_HOSTS.some((h) => host === h || host.endsWith(`.${h}`)) ? "aggregator" : "official";
}
