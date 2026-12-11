// BOLO-152: placement and behaviour of the single nav. On touch or narrow screens it is a fixed bottom bar
// (child of <body>); on desktop it sits in the header strip. A media query cannot move a node, so JS does it.
// Keep MOBILE_QUERY in sync with the media query of `.site-nav` in styles.css.
export const MOBILE_QUERY = "(pointer: coarse), (max-width: 35rem)";
const KEYBOARD_PX = 150;

/** Puts the nav where its layout needs it. Returns a stop function. */
export function placeNav(nav, { header = document.querySelector(".topstrip"), query = MOBILE_QUERY } = {}) {
  const media = window.matchMedia?.(query);
  const place = () => {
    if (media?.matches) document.body.append(nav);
    else if (header && nav.parentElement !== header) header.insertBefore(nav, header.querySelector(".lang-seg"));
  };
  place();
  media?.addEventListener?.("change", place);
  return () => media?.removeEventListener?.("change", place);
}

/** With the virtual keyboard open the bar is hidden (data-keyboard); the body padding does not change (no CLS). */
export function watchKeyboard(root = document.documentElement) {
  const vv = window.visualViewport;
  if (!vv) return () => {};
  const update = () => {
    // Pinch zoom also shrinks the visual viewport: only count it as keyboard at scale 1 or with a text field focused.
    const typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName ?? "");
    const shrunk = window.innerHeight - vv.height > KEYBOARD_PX;
    if (shrunk && ((vv.scale ?? 1) === 1 || typing)) root.setAttribute("data-keyboard", "");
    else root.removeAttribute("data-keyboard");
  };
  vv.addEventListener("resize", update);
  update();
  return () => vv.removeEventListener("resize", update);
}
