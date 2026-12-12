import { createFavoritesStore } from "../../../web/src/favorites-store.js";

export function init(root, store = createFavoritesStore()) {
  const buttons = [...root.querySelectorAll("button[data-fav]")];
  const paint = () => buttons.forEach((b) => b.setAttribute("aria-pressed", String(store.isFavorite(b.dataset.fav))));
  for (const b of buttons) {
    b.hidden = false;
    b.addEventListener("click", () => store.toggle(b.dataset.fav));
  }
  store.subscribe(paint);
  paint();
}
