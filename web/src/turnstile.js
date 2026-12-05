// Turnstile widget (BOLO-79): the external script is only loaded when a feedback form opens.
import { TURNSTILE_SITE_KEY } from "./site.js";

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let loading = null;

function loadScript() {
  if (globalThis.turnstile) return Promise.resolve(globalThis.turnstile);
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.async = true;
    script.addEventListener("load", () => resolve(globalThis.turnstile));
    script.addEventListener("error", () => { loading = null; reject(new Error("turnstile")); });
    document.head.append(script);
  });
  return loading;
}

/** Paints the widget in `container`. Returns { getToken(): string, reset() }. Without a site key there is no widget (token ""). */
export function mountTurnstile(container) {
  let token = "";
  let widgetId = null;
  if (TURNSTILE_SITE_KEY) {
    loadScript().then((api) => {
      widgetId = api.render(container, { sitekey: TURNSTILE_SITE_KEY, callback: (value) => { token = value; }, "expired-callback": () => { token = ""; } });
    }).catch(() => {});
  }
  return {
    getToken: () => token,
    reset: () => { token = ""; if (widgetId !== null) globalThis.turnstile?.reset(widgetId); },
  };
}
