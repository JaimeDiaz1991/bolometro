// Canonical origin of the site: shared by the front (head.js) and the Worker (seo.js).
export const SITE_ORIGIN = "https://bolometro.agentes-lab.workers.dev";

// Turnstile site key (public) for the feedback forms (BOLO-79). Empty = no widget: the Worker decides (503 without secret).
export const TURNSTILE_SITE_KEY = "0x4AAAAAAGlAKEupaQ5U0tDE";
