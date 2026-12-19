// Sales calendar subscription (BOLO-186): webcal:// link, Google link and a city selector.
// Part of the sale strip (home and /entradas); builds its DOM with text nodes only.
import { googleCalendarSubscribeUrl, salesFeedUrl } from "./shared/ical.js";
import { t } from "./i18n.js";

// The strip is repainted by the sale clock: the chosen city survives it
let chosenCity = "";

/** Sorted, unique areas (or cities) of the concerts. */
export function cityOptions(concerts) {
  const names = concerts.map((c) => c.area || c.city).filter(Boolean);
  return [...new Set(names)].sort((a, b) => a.localeCompare(b, "es"));
}

export function renderSalesSubscribe(concerts) {
  const cities = cityOptions(concerts);
  if (chosenCity && !cities.includes(chosenCity)) chosenCity = "";
  const box = document.createElement("div");
  box.className = "subscribe sales-subscribe";
  const link = document.createElement("a");
  link.className = "subscribe-link";
  link.textContent = t("salesSubscribeLabel");
  const google = document.createElement("a");
  google.className = "subscribe-link";
  google.textContent = t("salesSubscribeGoogle");
  google.target = "_blank";
  google.rel = "noopener noreferrer";
  const paint = () => {
    const webcal = salesFeedUrl({ city: chosenCity });
    link.href = webcal;
    google.href = googleCalendarSubscribeUrl(webcal);
  };
  paint();
  if (cities.length > 1) {
    const select = document.createElement("select");
    select.id = "sales-city";
    for (const [value, text] of [["", t("salesSubscribeAllCities")], ...cities.map((c) => [c, c])]) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = text;
      select.append(option);
    }
    select.value = chosenCity;
    select.addEventListener("change", () => {
      chosenCity = select.value;
      paint();
    });
    const label = document.createElement("label");
    label.className = "filter";
    label.htmlFor = select.id;
    label.append(t("salesSubscribeCity"), select);
    box.append(label);
  }
  box.append(link, google);
  return box;
}
