// Anonymous local analytics: a DOM event and an optional hook. Nothing is sent anywhere and no slug is included.
export const EVENTS = ["favorite_add", "favorite_remove", "favorite_undo", "favorites_view", "favorites_filter_toggle"];
export const SOURCES = ["band", "concert", "directory", "favorites"];

export function track(name, props = {}) {
  if (!EVENTS.includes(name)) return;
  const detail = { name };
  if (SOURCES.includes(props.source)) detail.source = props.source;
  try {
    document.dispatchEvent(new CustomEvent("bolometro:analytics", { detail }));
    window.bolometroAnalytics?.(detail);
  } catch {
    // A failing hook must never break the page
  }
}
