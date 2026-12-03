// Sharing a concert: anchors, share URL, Web Share API with copy fallback, and highlight of the anchored item.

const slug = (text) => String(text ?? "")
  .normalize("NFD").replace(/[̀-ͯ]/g, "")
  .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** e.g. "2027-02-05-burgos"; without a usable city slug it is just the date. */
export function concertAnchor(concert) {
  return [concert.date, slug(concert.city)].filter(Boolean).join("-");
}

/** One anchor per concert, in order; repeated ones get -2, -3... so ids stay unique and stable. */
export function uniqueAnchors(concerts) {
  const seen = new Map();
  return concerts.map((concert) => {
    const base = concertAnchor(concert);
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return count === 1 ? base : `${base}-${count}`;
  });
}

/** Clean link (no filters in the query string). */
export function shareUrl(anchor, loc = location) {
  return `${loc.origin}${loc.pathname}#${anchor}`;
}

/** Last-resort copy with a temporary textarea. */
function execCommandCopy(text) {
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.append(area);
  area.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    area.remove();
  }
}

/** Returns "shared" | "copied" | "cancelled" | "failed". */
export async function shareConcert(payload, { nav = navigator, clipboard = navigator.clipboard, copyCommand = execCommandCopy } = {}) {
  if (typeof nav?.share === "function" && !(typeof nav.canShare === "function" && !nav.canShare(payload))) {
    try {
      await nav.share(payload);
      return "shared";
    } catch (error) {
      if (error?.name === "AbortError") return "cancelled";
    }
  }
  try {
    if (clipboard?.writeText) {
      await clipboard.writeText(payload.url);
      return "copied";
    }
  } catch {
    // falls through to the textarea fallback
  }
  try {
    return copyCommand(payload.url) ? "copied" : "failed";
  } catch {
    return "failed";
  }
}

/** Highlights (and focuses) the concert whose id is in location.hash. Returns whether it found it. */
export function highlightFromHash(container) {
  let id = "";
  try {
    id = decodeURIComponent(location.hash.slice(1));
  } catch {
    return false;
  }
  container.querySelectorAll(".concert.highlight").forEach((node) => node.classList.remove("highlight"));
  const target = id ? [...container.querySelectorAll(".concert")].find((node) => node.id === id) : null;
  if (!target) return false;
  target.classList.add("highlight");
  target.scrollIntoView?.({ block: "center" });
  target.focus({ preventScroll: true });
  return true;
}
