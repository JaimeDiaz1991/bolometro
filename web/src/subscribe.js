// "Subscribe to calendar" (BOLO-77): webcal:// link and a button to copy the https URL.
import { t } from "./i18n.js";
import { googleSubscribeUrl, salesFeedUrl } from "./shared/ical.js";
import { showToast } from "./toast.js";

/** `webcal`/`https`: feed URLs; `name`: band or list, for the accessible name. */
export function renderSubscribe({ webcal, https, name, note = false }) {
  const link = document.createElement("a");
  link.className = "subscribe-link";
  link.href = webcal;
  link.textContent = t("subscribeLabel");
  link.setAttribute("aria-label", name ? t("subscribeAria", { label: t("subscribeLabel"), name }) : t("subscribeAriaFavorites"));
  const copy = document.createElement("button");
  copy.type = "button";
  copy.className = "subscribe-copy";
  copy.textContent = t("subscribeCopy");
  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(https);
      showToast({ message: t("subscribeCopied") });
    } catch {
      window.prompt?.(t("subscribeCopy"), https);
    }
  });
  const box = document.createElement("div");
  box.className = "subscribe";
  box.append(link, copy);
  if (note) {
    const p = document.createElement("p");
    p.className = "subscribe-note";
    p.textContent = t("subscribePrivacy");
    box.append(p);
  }
  return box;
}

/**
 * Sales calendar subscription (BOLO-186): webcal link, Google link and city selector.
 * `cities`: city names of the visible rows; the hrefs follow the selection. Reuses the classes of renderSubscribe.
 */
export function renderSalesSubscribe({ cities = [], city = "" } = {}) {
  const box = document.createElement("div");
  box.className = "subscribe";
  const link = document.createElement("a");
  link.className = "subscribe-link";
  link.textContent = t("salesSubscribeLabel");
  const google = document.createElement("a");
  google.className = "subscribe-copy";
  google.textContent = t("salesSubscribeGoogle");
  google.target = "_blank";
  google.rel = "noopener noreferrer";
  const paint = (value) => {
    const webcal = salesFeedUrl({ city: value });
    link.href = webcal;
    google.href = googleSubscribeUrl(webcal);
  };
  paint(city);
  box.append(link, google);
  const names = [...new Set(cities.filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
  if (names.length) {
    const select = document.createElement("select");
    select.id = "sales-subscribe-city";
    select.setAttribute("aria-label", t("salesSubscribeCity"));
    for (const [value, label] of [["", t("salesSubscribeAllCities")], ...names.map((n) => [n, n])]) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      select.append(option);
    }
    select.value = names.includes(city) ? city : "";
    select.addEventListener("change", () => paint(select.value));
    box.append(select);
  }
  return box;
}
