// /rumores and the rumors block of the band page (BOLO-190). Rumors are NOT confirmed events: no Event schema, no calendar.
// Pure DOM (text nodes only); the data comes from GET /api/rumors?all=1 (BOLO-188).
import { currentLanguage, localHref, t } from "./i18n.js";
import "./rumors.css"; // own chunk: loads only with this view (the main CSS is at its size budget)
import { formatDate } from "./format.ts";
import { concertPath } from "./shared/paths.ts";

export const KINDS = ["tour", "album", "concert", "collab", "festival"];
export const RELIABILITIES = ["official_hint", "media", "rumor"];

const node = (tag, props = {}, ...children) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) el[k === "class" ? "className" : k] = v;
  el.append(...children);
  return el;
};
const link = (path, label) => {
  const a = node("a", { href: localHref(path), textContent: label });
  a.setAttribute("data-link", "");
  return a;
};
const text = (obj) => obj?.[currentLanguage()] ?? obj?.es ?? "";
const date = (d) => formatDate(d, currentLanguage());

/** Active rumors first seen newest first; `history` = confirmed, denied and expired. */
export function splitRumors(rumors) {
  const byNew = (a, b) => b.first_seen.localeCompare(a.first_seen) || a.id.localeCompare(b.id);
  return {
    active: rumors.filter((r) => r.status === "rumor").sort(byNew),
    history: rumors.filter((r) => r.status !== "rumor").sort(byNew),
  };
}

/** Filters by kind and reliability ("" = all). */
export const filterRumors = (rumors, { kind = "", reliability = "" } = {}) =>
  rumors.filter((r) => (!kind || r.kind === kind) && (!reliability || r.reliability === reliability));

function card(r, bandNames) {
  const name = bandNames.get(r.band);
  const band = name ? link(`/bands/${encodeURIComponent(r.band)}`, name) : node("span", { textContent: r.band });
  const label = r.status === "rumor" ? t(`rumorLevel_${r.reliability}`) : t(`rumorStatus_${r.status}`);
  const stamp = node("span", { class: `rumor-stamp rumor-${r.status === "rumor" ? r.reliability : r.status}`, textContent: label });
  const sources = node("ul", { class: "rumor-sources" }, ...r.sources.map((s) =>
    node("li", {}, node("a", { href: s.url, rel: "noopener noreferrer", target: "_blank", textContent: s.outlet }), ` · ${date(s.published_on)}`)));
  const li = node("li", { class: "rumor", id: `rumor-${r.id}` },
    node("p", { class: "rumor-meta" }, stamp, " ", node("span", { textContent: t(`rumorKind_${r.kind}`) }), " · ", band),
    node("h3", { class: "rumor-title", textContent: text(r.title) }),
    node("p", { textContent: text(r.summary) }),
    node("p", { class: "rumor-dates" }, `${t("rumorFirstSeen", { date: date(r.first_seen) })} · ${t("rumorChecked", { date: date(r.checked_on) })}`),
    node("p", { class: "visually-hidden", textContent: t("rumorNotConfirmed") }),
    sources);
  if (r.status === "confirmed" && r.confirmed_concert) {
    const a = link(concertPath(r.confirmed_concert), t("rumorSeeConcert"));
    a.className = "rumor-concert";
    li.append(a);
  }
  return li;
}

const list = (rumors, bandNames) => node("ul", { class: "rumor-list" }, ...rumors.map((r) => card(r, bandNames)));

function chips(label, options, current, keyOf, onPick) {
  const group = node("div", { class: "rumor-chips", role: "group", ariaLabel: label });
  for (const value of ["", ...options]) {
    const b = node("button", { type: "button", class: "chip", textContent: value ? t(keyOf(value)) : t("rumorAll") });
    b.setAttribute("aria-pressed", String(current === value));
    b.addEventListener("click", () => onPick(value));
    group.append(b);
  }
  return group;
}

/** Whole /rumores page. `bandNames`: Map slug -> name (links to the band page when known). */
export function paintRumors(container, rumors, { bandNames = new Map(), filters = { kind: "", reliability: "" } } = {}) {
  // One shared filters object (survives a repaint for a language change); focus goes back to the chosen chip
  const repaint = (next) => {
    const group = Object.keys(next)[0] === "kind" ? 0 : 1;
    Object.assign(filters, next);
    paintRumors(container, rumors, { bandNames, filters });
    container.querySelectorAll(".rumor-chips")[group]?.querySelector('[aria-pressed="true"]')?.focus();
  };
  const { active, history } = splitRumors(rumors);
  const shown = filterRumors(active, filters);
  const levels = node("dl", { class: "rumor-legend" }, ...RELIABILITIES.flatMap((l) => [
    node("dt", {}, node("span", { class: `rumor-stamp rumor-${l}`, textContent: t(`rumorLevel_${l}`) })),
    node("dd", { textContent: t(`rumorLevelHelp_${l}`) }),
  ]));
  const body = [
    node("p", { textContent: t("rumorIntro") }),
    node("details", { class: "rumor-help" }, node("summary", { textContent: t("rumorLevelsTitle") }), levels),
  ];
  if (!active.length) {
    body.push(node("p", { class: "empty", id: "rumors-empty" }, t("rumorEmpty"), " ", link("/entradas", t("rumorEmptyLink"))));
  } else {
    body.push(chips(t("rumorFilterKind"), KINDS, filters.kind, (v) => `rumorKind_${v}`, (kind) => repaint({ kind })),
      chips(t("rumorFilterLevel"), RELIABILITIES, filters.reliability, (v) => `rumorLevel_${v}`, (reliability) => repaint({ reliability })));
    const status = node("p", { id: "rumors-count", role: "status", textContent: t("rumorCount", { count: shown.length }) });
    body.push(status, shown.length ? list(shown, bandNames) : node("p", { class: "empty", id: "rumors-none", textContent: t("rumorNoMatch") }));
  }
  if (history.length) {
    body.push(node("details", { class: "rumor-history", id: "rumors-history" }, node("summary", { textContent: t("rumorHistory", { count: history.length }) }), list(history, bandNames)));
  }
  container.replaceChildren(...body);
}

/** rumors block of a band: its active rumors, or null. */
export function renderBandRumors(rumors, slug) {
  const mine = splitRumors(rumors.filter((r) => r.band === slug)).active;
  if (!mine.length) return null;
  const all = link("/rumores", t("rumorAllLink"));
  all.className = "rumor-all";
  const section = node("section", { class: "band-rumors", id: "se-rumorea" },
    node("h2", { id: "se-rumorea-h", textContent: t("rumorBandHeading") }),
    node("p", { textContent: t("rumorBandNote") }),
    list(mine, new Map()),
    all);
  section.setAttribute("aria-labelledby", "se-rumorea-h"); // no reflected DOM property for it
  return section;
}
