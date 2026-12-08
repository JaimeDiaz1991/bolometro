// /metrics page: aggregated anonymous favorites indicators. Text nodes only.
import { currentLanguage, t } from "./i18n.js";

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
}

const percent = (value) => (value === null || value === undefined ? t("metricsNA") : new Intl.NumberFormat(currentLanguage(), { style: "percent", maximumFractionDigits: 1 }).format(value));
const decimal = (value) => (value === null || value === undefined ? t("metricsNA") : new Intl.NumberFormat(currentLanguage(), { maximumFractionDigits: 2 }).format(value));

const coverageCard = (cov, key, rateKey) => `${cov[key] ?? 0}/${cov.total ?? 0} (${new Intl.NumberFormat(currentLanguage(), { style: "percent", maximumFractionDigits: 0 }).format(cov.rates?.[rateKey] ?? 0)})`;

/** Data coverage section: not user analytics, it comes from the published data. */
function coverageSection(cov) {
  const cards = [
    ["metricsCoverageTime", "withTime"], ["metricsCoveragePrice", "withPrice"],
    ["metricsCoverageTickets", "withTickets"], ["metricsCoverageComplete", "complete"],
  ];
  const list = el("dl", { className: "metrics-cards" });
  for (const [label, key] of cards) list.append(el("div", {}, el("dt", {}, t(label)), el("dd", {}, coverageCard(cov, key, key))));
  return el("section", { className: "data-coverage" }, el("h2", {}, t("metricsCoverageHeading")), el("p", { className: "favorites-note" }, t("metricsCoverageNote")), list);
}

// BOLO-97: real-user Core Web Vitals. Official thresholds (good / poor); colour is never alone: there is always text.
const VITAL_LIMITS = { LCP: [2500, 4000], INP: [200, 500], CLS: [0.1, 0.25] };
const VITAL_ORDER = ["LCP", "INP", "CLS"];
const ratingOf = (metric, value) => {
  const [good, poor] = VITAL_LIMITS[metric];
  return value <= good ? "Good" : value > poor ? "Poor" : "NeedsImprovement";
};
const vitalValue = (metric, value) => (metric === "CLS" ? String(value) : `${value} ms`);
const SVG_NS = "http://www.w3.org/2000/svg";

// Mini chart of the daily p75: SVG with a text description in aria-label
function sparkline(points, label) {
  const values = points.map((p) => p.p75);
  const max = Math.max(...values) || 1;
  const w = 120;
  const h = 32;
  const step = values.length > 1 ? w / (values.length - 1) : 0;
  const coords = values.map((v, i) => `${(i * step).toFixed(1)},${(h - 2 - (v / max) * (h - 4)).toFixed(1)}`).join(" ");
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.setAttribute("width", String(w));
  svg.setAttribute("height", String(h));
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", label);
  const line = document.createElementNS(SVG_NS, "polyline");
  line.setAttribute("points", coords);
  line.setAttribute("fill", "none");
  line.setAttribute("stroke", "currentColor");
  line.setAttribute("stroke-width", "2");
  svg.append(line);
  return svg;
}

/** `vitals`: /api/vitals response ({ days, series }). */
function vitalsSection(vitals) {
  const section = el("section", { className: "web-vitals" }, el("h2", {}, t("vitalsHeading")), el("p", { className: "favorites-note" }, t("vitalsNote")));
  const series = vitals.series ?? [];
  if (!series.length) {
    section.append(el("p", { className: "empty" }, t("vitalsNoData")));
    return section;
  }
  const deviceName = (d) => t(d === "mobile" ? "vitalsDeviceMobile" : "vitalsDeviceDesktop");
  const rows = new Map();
  for (const s of series) {
    const key = `${s.route}|${s.device}`;
    if (!rows.has(key)) rows.set(key, { route: s.route, device: s.device, metrics: {} });
    rows.get(key).metrics[s.metric] = s.points;
  }
  const table = el("table", { className: "metrics-top vitals-table" });
  table.append(el("thead", {}, el("tr", {},
    ...[t("vitalsColRoute"), t("vitalsColDevice"), ...VITAL_ORDER, t("vitalsColSamples")].map((h) => el("th", { scope: "col" }, h)))));
  const body = el("tbody", {});
  for (const row of rows.values()) {
    const cells = VITAL_ORDER.map((metric) => {
      const last = row.metrics[metric]?.at(-1);
      if (!last || last.p75 === null || last.p75 === undefined) return el("td", {}, t("metricsNA"));
      const rating = ratingOf(metric, last.p75);
      return el("td", { className: `vital-${rating.toLowerCase()}` }, `${vitalValue(metric, last.p75)} · ${t(`vitalsRating${rating}`)}`);
    });
    const samples = Math.max(0, ...VITAL_ORDER.map((m) => row.metrics[m]?.at(-1)?.samples ?? 0));
    body.append(el("tr", {}, el("th", { scope: "row" }, row.route), el("td", {}, deviceName(row.device)), ...cells, el("td", {}, String(samples))));
  }
  table.append(body);
  section.append(table);
  // Daily trend: only series with at least two days of reliable p75
  const trends = el("ul", { className: "vitals-trends" });
  for (const s of series) {
    const points = s.points.filter((p) => typeof p.p75 === "number");
    if (points.length < 2) continue;
    const values = points.map((p) => `${p.date}: ${vitalValue(s.metric, p.p75)}`).join("; ");
    const label = t("vitalsTrendLabel", { metric: s.metric, route: s.route, device: deviceName(s.device), values });
    trends.append(el("li", {}, sparkline(points, label), el("span", {}, ` ${label}`)));
  }
  if (trends.children.length) section.append(el("h3", {}, t("vitalsTrendHeading")), trends);
  return section;
}

/** `report`: /api/metrics response. `vitals`: /api/vitals response, or null if it could not be loaded. */
export function paintMetrics(container, report, vitals = null) {
  const { indicators = {}, counts = {}, topBands = [] } = report ?? {};
  const visits = report?.visits ?? 0;
  const cards = [
    ["metricsVisits", String(visits)],
    ["metricsWithFav", percent(indicators.visitsWithFavoritesRate)],
    ["metricsAvgFav", decimal(indicators.averageFavorites)],
    ["metricsReturnWith", percent(indicators.returnRateWithFavorites)],
    ["metricsReturnWithout", percent(indicators.returnRateWithoutFavorites)],
    ["metricsFilterUsage", `${percent(indicators.filterUsageRate)} (${counts.filterToggled ?? 0})`],
    ["metricsTicketClicks", String(counts.ticketClicksFromFavorites ?? 0)],
  ];
  const list = el("dl", { className: "metrics-cards" });
  for (const [key, value] of cards) list.append(el("div", {}, el("dt", {}, t(key)), el("dd", {}, value)));
  const nodes = [el("h2", {}, t("metricsHeading")), el("p", { className: "favorites-note" }, t("metricsNote"))];
  if (visits === 0) nodes.push(el("p", { className: "empty" }, t("metricsNoData")));
  nodes.push(list, el("h2", {}, t("metricsTop")));
  if (!topBands.length) nodes.push(el("p", { className: "empty" }, t("metricsNoTop")));
  else {
    const table = el("table", { className: "metrics-top" });
    table.append(el("thead", {}, el("tr", {}, el("th", { scope: "col" }, t("metricsColBand")), el("th", { scope: "col" }, t("metricsColCount")))));
    table.append(el("tbody", {}, ...topBands.map((b) => el("tr", {}, el("td", {}, b.name), el("td", {}, String(b.count))))));
    nodes.push(table);
  }
  if (report?.dataCoverage) nodes.push(coverageSection(report.dataCoverage));
  if (vitals) nodes.push(vitalsSection(vitals));
  container.replaceChildren(...nodes);
}
