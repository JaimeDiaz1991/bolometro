// Sale milestones the user can put in their own calendar (BOLO-149). Pure: no DOM, no storage.
// The steps come from saleState (single source of truth about tickets); only the future ones are offered.
import { madridToUtcMs } from "./shared/dates.ts";
import { EVE_20 } from "./ics.js";
import { saleState } from "./shared/sale-state.ts";

const KINDS = { registration: "registration", presale: "presale", general_sale: "on_sale" };
const PREFIX = { registration: "inscripcion", presale: "preventa", on_sale: "venta" };
/** Reminders: the day before at 20:00 (Madrid) and 15 minutes before. */
export const ALARMS = {
  registration: [EVE_20, "-PT15M"],
  presale: [EVE_20, "-PT15M"],
  on_sale: [EVE_20, "-PT15M"],
};

/** Title of a milestone. `t(key, params)` gives the localized template (the front uses i18next, the feeds a fixed table). */
export function milestoneTitle(m, { artist = "", city = "", t } = {}) {
  const params = { artist, city, name: m.name ?? "" };
  if (m.kind === "registration") return t("remindTitleRegistration", params);
  if (m.kind === "presale") return t(m.name ? "remindTitlePresaleNamed" : "remindTitlePresale", params);
  return t("remindTitleOnSale", params);
}

/**
 * Future milestones of a concert (registration deadline, presale start, general sale), in order.
 * `concert` is read by saleState (snake_case or camelCase). Without data: [].
 */
export function reminderMilestones(concert, now = new Date(), context = {}) {
  const counts = {};
  return saleState(concert, now).nextSteps
    .filter((s) => s.type in KINDS && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s.at))
    // An open presale stays among the steps until it ends: it is not a reminder anymore
    .filter((s) => madridToUtcMs(s.at.slice(0, 10), s.at.slice(11)) > now.getTime())
    .map((s) => {
      const kind = KINDS[s.type];
      const n = (counts[kind] = (counts[kind] ?? 0) + 1);
      const m = {
        id: kind === "on_sale" ? PREFIX[kind] : `${PREFIX[kind]}-${n}`,
        kind,
        at: s.at,
        name: s.name,
        url: s.url,
        limit: s.limitPerPerson,
        alarms: ALARMS[kind],
      };
      return { ...m, title: context.t ? milestoneTitle(m, context) : "" };
    });
}
