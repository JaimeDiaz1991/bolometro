// Map view (BOLO-74): own SVG, no tiles or libraries. One marker per city with the number of concerts.
import { t } from "./i18n.js";

const SVG_NS = "http://www.w3.org/2000/svg";
export const MAP_SIZE = Object.freeze({ width: 600, height: 420 });
const PADDING = 40;
const KM_PER_DEGREE = 111.2;

const isPoint = (p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lon);

/** One entry per city with coordinates: { city, lat, lon, count, venues }, sorted by city. */
export function groupByCity(concerts) {
  const groups = new Map();
  for (const c of concerts) {
    if (!isPoint(c)) continue;
    const group = groups.get(c.city) ?? { city: c.city, lat: c.lat, lon: c.lon, count: 0, venues: new Set() };
    group.count += 1;
    if (c.venue) group.venues.add(c.venue);
    groups.set(c.city, group);
  }
  return [...groups.values()].map((g) => ({ ...g, venues: [...g.venues].sort() })).sort((a, b) => a.city.localeCompare(b.city, "es"));
}

/** Square-ish projection (equirectangular with the longitude scaled by cos(lat)) fitted to the points. */
export function createProjection(points, { width, height } = MAP_SIZE, padding = PADDING) {
  const pts = points.filter(isPoint);
  const lats = pts.map((p) => p.lat);
  const lons = pts.map((p) => p.lon);
  const midLat = pts.length ? (Math.min(...lats) + Math.max(...lats)) / 2 : 40;
  const k = Math.cos((midLat * Math.PI) / 180);
  // A minimum span keeps a single point from dividing by zero
  const spanLon = Math.max((pts.length ? Math.max(...lons) - Math.min(...lons) : 0) * k, 0.5);
  const spanLat = Math.max(pts.length ? Math.max(...lats) - Math.min(...lats) : 0, 0.5);
  const scale = Math.min((width - 2 * padding) / spanLon, (height - 2 * padding) / spanLat);
  const centerLat = pts.length ? (Math.min(...lats) + Math.max(...lats)) / 2 : midLat;
  const centerLon = pts.length ? (Math.min(...lons) + Math.max(...lons)) / 2 : -3.7;
  const project = ({ lat, lon }) => ({
    x: width / 2 + (lon - centerLon) * k * scale,
    y: height / 2 - (lat - centerLat) * scale,
  });
  return { project, pxPerKm: scale / KM_PER_DEGREE };
}

const svg = (tag, attrs = {}, ...children) => {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
  node.append(...children);
  return node;
};

/**
 * Map of the concerts. `origin`/`radius` draw the search circle; `selected` is the chosen city;
 * `onSelect(city | null)` is called when a marker is activated (a second activation clears it).
 */
export function renderConcertMap(concerts, { origin = null, radius = null, selected = null, onSelect = () => {} } = {}) {
  const groups = groupByCity(concerts);
  const wrapper = document.createElement("div");
  wrapper.className = "concert-map";
  if (!groups.length) {
    const none = document.createElement("p");
    none.className = "map-empty";
    none.textContent = t("mapEmpty");
    wrapper.append(none);
    return wrapper;
  }
  const { project, pxPerKm } = createProjection([...groups, ...(isPoint(origin) ? [origin] : [])]);
  const titleId = "concert-map-title";
  const root = svg("svg", { viewBox: `0 0 ${MAP_SIZE.width} ${MAP_SIZE.height}`, class: "map-svg", role: "group", "aria-labelledby": titleId },
    svg("title", { id: titleId }, t("mapTitle")));
  if (isPoint(origin)) {
    const o = project(origin);
    if (radius) root.append(svg("circle", { class: "map-radius", cx: o.x, cy: o.y, r: radius * pxPerKm }));
    root.append(svg("circle", { class: "map-origin", cx: o.x, cy: o.y, r: 4 }));
  }
  for (const g of groups) {
    const { x, y } = project(g);
    const active = g.city === selected;
    const pin = svg("g", { class: `map-pin${active ? " selected" : ""}`, "data-city": g.city, role: "button", tabindex: 0, "aria-pressed": String(active),
      "aria-label": `${g.city}: ${t("concertCount", { count: g.count })}` },
    svg("circle", { cx: x, cy: y, r: 14 }),
    svg("text", { class: "map-count", x, y: y + 4, "text-anchor": "middle" }, String(g.count)),
    svg("text", { class: "map-city", x, y: y + 30, "text-anchor": "middle" }, g.city));
    const activate = () => onSelect(active ? null : g.city);
    pin.addEventListener("click", activate);
    pin.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        activate();
      }
    });
    root.append(pin);
  }
  wrapper.append(root);
  return wrapper;
}
