// "Get ready for the sale" (BOLO-149): fixed guide of six practical points, no tricks.
import { t } from "./i18n.js";

function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
  node.append(...children);
  return node;
}

/** Name of the ticket seller if the data knows one (first channel with a name). */
export function sellerName(concert) {
  const name = concert?.sale?.channels?.find((ch) => typeof ch?.name === "string" && ch.name)?.name;
  return name ?? null;
}

/** `<details>` with the six points. `limit` (max tickets per person) and the seller are optional. */
export function renderSalePrep({ limit = null, seller = null } = {}) {
  const points = [
    seller ? t("salePrepAccountAt", { seller }) : t("salePrepAccount"),
    t("salePrepPayment"),
    t("salePrepEarly"),
    t("salePrepOneTab"),
    limit ? t("salePrepHowManyLimit", { count: limit }) : t("salePrepHowMany"),
    t("salePrepVenue"),
  ];
  return el("details", { class: "sale-prep" },
    el("summary", {}, t("salePrepTitle")),
    el("ol", {}, ...points.map((p) => el("li", {}, p))));
}
