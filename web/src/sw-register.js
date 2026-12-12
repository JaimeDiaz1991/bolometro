// Registers the service worker (BOLO-179) after load and never while prerendering. A failure is not an error for the visitor.
import { whenActivated } from "./prerender.js";

export function registerServiceWorker(nav = navigator, win = window) {
  if (!nav.serviceWorker) return;
  const register = () => whenActivated(() => { nav.serviceWorker.register("/sw.js").catch(() => {}); });
  if (document.readyState === "complete") register();
  else win.addEventListener("load", register, { once: true });
}
