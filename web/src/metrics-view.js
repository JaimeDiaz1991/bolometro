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

/** `report`: /api/metrics response. */
export function paintMetrics(container, report) {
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
  container.replaceChildren(...nodes);
}
