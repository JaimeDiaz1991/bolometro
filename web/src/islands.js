// BOLO-176: islands over the HTML rendered by the Worker (worker/ssr.js)
import { renderFavoriteButton } from "./favorite-button.js";

// Fills the empty favorite slots; calling it again does not duplicate buttons
export function hydrateIslands(root) {
  for (const slot of root.querySelectorAll('[data-island="fav"]:empty')) {
    const { slug, name, source } = slot.dataset;
    slot.append(renderFavoriteButton({ slug, name, source }));
  }
}
