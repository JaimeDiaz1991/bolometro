// Heart button to mark a band as favorite. State is always read from the store, never cached.
import { FAVORITE_ADDED_EVENT } from "./consent-banner.js";
import { track } from "./analytics.js";
import { favorites, MAX_FAVORITES } from "./favorites.js";
import { t } from "./i18n.js";
import { storageNotice } from "./storage-notice.js";
import { showError, showToast } from "./toast.js";

// Different glyph per state, so the state is not conveyed by colour alone
const GLYPH = { on: "♥", off: "♡" };
const errorTimers = new WeakMap();

function paint(button) {
  const on = favorites.has(button.dataset.slug);
  const name = button.dataset.name;
  const label = t(on ? "favoriteRemove" : "favoriteAdd", { name });
  button.setAttribute("aria-pressed", String(on));
  button.setAttribute("aria-label", label);
  button.title = label;
  button.classList.toggle("fav-on", on);
  button.firstChild.textContent = on ? GLYPH.on : GLYPH.off;
}

/** Repaints every heart on the page (same band in several places, language change, other tab). */
export function updateFavoriteButtons(root = document) {
  root.querySelectorAll("button.fav[data-slug]").forEach(paint);
}

// One global listener instead of one subscription per button: nothing to clean up when nodes go away
favorites.subscribe(() => updateFavoriteButtons());

function onClick(button, source) {
  const { slug, name } = button.dataset;
  clearTimeout(errorTimers.get(button));
  button.classList.remove("fav-error");
  const result = favorites.toggle(slug);
  if (!result.ok) {
    // Visible error state on the button too, not only the toast
    button.classList.add("fav-error");
    errorTimers.set(button, setTimeout(() => button.classList.remove("fav-error"), 3000));
    // Cupo lleno (almacenamiento sano) es distinto de fallo al guardar
    const full = !favorites.has(slug) && favorites.list().length >= MAX_FAVORITES;
    showError(full ? t("favoritesLimit") : undefined);
    return;
  }
  const added = result.favorite;
  if (added) button.classList.add("fav-pop");
  if (added) document.dispatchEvent(new CustomEvent(FAVORITE_ADDED_EVENT));
  track(added ? "favorite_add" : "favorite_remove", { source, slug });
  const first = added && !storageNotice.hasSeen();
  if (first) storageNotice.markSeen();
  showToast({
    message: t(added ? "favoriteAdded" : "favoriteRemoved", { name }),
    note: first ? t("favoritesFirstNotice") : undefined,
    ms: first ? 10000 : undefined,
    actionLabel: t("undo"),
    onAction: () => {
      const undone = added ? favorites.remove(slug) : favorites.add(slug);
      if (!undone.ok) showError();
      track("favorite_undo", { source, slug, undoOf: added ? "add" : "remove" });
    },
  });
}

/** `source`: "band" | "concert" | "directory" | "favorites" (for local analytics). */
export function renderFavoriteButton({ slug, name, source }) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "fav";
  button.dataset.slug = slug;
  button.dataset.name = name;
  const glyph = document.createElement("span");
  glyph.setAttribute("aria-hidden", "true");
  button.append(glyph);
  paint(button);
  button.addEventListener("animationend", () => button.classList.remove("fav-pop"));
  button.addEventListener("click", () => onClick(button, source));
  return button;
}
