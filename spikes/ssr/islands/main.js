// Loads each island only if its marker is in the HTML; the calendar when opened
const island = (name) => document.querySelector(`[data-island="${name}"]`);

const favorites = island("favorites");
if (favorites) import("./favorites.js").then((m) => m.init(favorites));
const filters = island("filters");
if (filters) import("./filters.js").then((m) => m.init(filters));
const calendar = island("calendar");
calendar?.addEventListener("toggle", () => import("./calendar.js").then((m) => m.init(calendar)), { once: true });
