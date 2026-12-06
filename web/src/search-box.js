// Combobox (ARIA 1.2) to search bands, venues and cities. DOM only through createElement/textContent.
import { localHref, t } from "./i18n.js";
import { buildIndex, search } from "./search.js";
import { SUGGEST_PATH } from "./shared/paths.ts";

let counter = 0;
const TYPE_KEYS = { band: "searchTypeBand", venue: "searchTypeVenue", city: "searchTypeCity" };

function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

/** «Suggest a band» link to the issue tracker; reused by the box and the empty list. */
export function suggestBandLink(query) {
  const href = `${localHref(SUGGEST_PATH)}?name=${encodeURIComponent(String(query).trim().slice(0, 80))}`;
  return el("a", { class: "suggest-band", href, "data-link": "" }, t("suggestBand"));
}

/**
 * `onQuery(text)` sets the free-text filter, `onCity(city)` the city filter and `onNavigate(path)` opens a band.
 * `bands` is the optional directory (bands without concerts).
 */
export function renderSearchBox({ concerts, bands = [], query = "", onQuery, onCity, onNavigate }) {
  const id = counter++ === 0 ? "search-box-input" : `search-box-input-${counter}`;
  const index = buildIndex(concerts, bands);
  const input = el("input", { id, type: "search", role: "combobox", "aria-autocomplete": "list", "aria-expanded": "false",
    "aria-controls": `${id}-list`, autocomplete: "off", maxlength: "80", enterkeyhint: "search", placeholder: t("searchPlaceholder") });
  input.value = query;
  const list = el("ul", { id: `${id}-list`, role: "listbox", "aria-label": t("searchLabel"), class: "search-list" });
  list.hidden = true;
  // The only live region of the box (the others are static text)
  const status = el("p", { class: "search-status", "aria-live": "polite" });
  const empty = el("p", { class: "search-empty" });
  empty.hidden = true;
  let results = [];
  let active = -1;

  const setActive = (i) => {
    active = i;
    [...list.children].forEach((li, n) => li.setAttribute("aria-selected", String(n === i)));
    if (i >= 0) input.setAttribute("aria-activedescendant", list.children[i].id);
    else input.removeAttribute("aria-activedescendant");
  };
  const close = () => {
    list.hidden = true;
    input.setAttribute("aria-expanded", "false");
    setActive(-1);
  };
  const choose = (entry) => {
    close();
    if (entry.type === "band" && entry.slug) onNavigate?.(localHref(`/bands/${encodeURIComponent(entry.slug)}`));
    else if (entry.type === "city") onCity?.(entry.label);
    else onQuery?.(entry.label, { submit: true });
  };
  const paint = () => {
    results = search(index, input.value);
    list.replaceChildren(...results.map((r, n) => {
      const li = el("li", { id: `${id}-opt-${n}`, role: "option", "aria-selected": "false" },
        el("span", { class: "search-type" }, t(TYPE_KEYS[r.type])), " ", r.label);
      li.addEventListener("mousedown", (event) => event.preventDefault()); // keeps the focus in the input
      li.addEventListener("click", () => choose(r));
      return li;
    }));
    const searching = input.value.trim().length >= 2;
    list.hidden = results.length === 0;
    input.setAttribute("aria-expanded", String(results.length > 0));
    setActive(-1);
    empty.hidden = !(searching && results.length === 0);
    empty.replaceChildren();
    if (!empty.hidden) {
      empty.append(`${t("searchNoResults")} `, suggestBandLink(input.value));
    }
    status.textContent = !searching ? "" : results.length ? t("searchResults", { count: results.length }) : t("searchNoResults");
  };

  input.addEventListener("input", paint);
  input.addEventListener("keydown", (event) => {
    const open = !list.hidden;
    const n = results.length;
    switch (event.key) {
      case "ArrowDown": event.preventDefault(); if (!open) paint(); if (n) setActive((active + 1) % n); break;
      case "ArrowUp": event.preventDefault(); if (n) setActive(active <= 0 ? n - 1 : active - 1); break;
      case "Home": if (open && n) { event.preventDefault(); setActive(0); } break;
      case "End": if (open && n) { event.preventDefault(); setActive(n - 1); } break;
      case "Enter":
        event.preventDefault();
        if (open && active >= 0) choose(results[active]);
        else { close(); onQuery?.(input.value.trim(), { submit: true }); }
        break;
      case "Escape":
        if (open) { event.stopPropagation(); close(); } else if (input.value) { input.value = ""; paint(); onQuery?.(""); }
        break;
      default:
    }
  });
  const box = el("div", { class: "filter search-box" }, el("label", { for: id, class: "visually-hidden" }, t("searchLabel")), input, list, status, empty);
  box.addEventListener("focusout", (event) => { if (!box.contains(event.relatedTarget)) close(); });
  return box;
}
