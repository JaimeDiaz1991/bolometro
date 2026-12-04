// Marks aria-current="page" in the main nav according to the route.
// Only the exact page counts: band, style, 404 and metrics routes mark nothing.
const CURRENT_HREF = { home: "/", favorites: "/favorites", accessibility: "/accesibilidad", privacy: "/privacidad" };

export function markCurrentNav(nav, route) {
  if (!nav) return;
  const href = CURRENT_HREF[route.name];
  for (const a of nav.querySelectorAll("a")) {
    if (href && a.getAttribute("href") === href) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
}
