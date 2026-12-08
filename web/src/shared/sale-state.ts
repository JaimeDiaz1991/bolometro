// Single source of truth for what is said about a concert's tickets and which is the main action (BOLO-147).
// Pure (no DOM, no i18next): usable from the front and the Worker. Run it on the client with the real clock,
// because /api/concerts is cached until midnight and sales open at a given time.
// Sale times are Europe/Madrid wall times "YYYY-MM-DDTHH:MM". The fields of BOLO-144/145 are read in
// snake_case or camelCase.
import {
  daysBetween,
  formatPlainDateParts,
  isPlainDate,
  isPlainTime,
  madridToUtcMs,
  todayInMadrid,
} from "./dates.ts";

export const LIMITED_STALE_AFTER_DAYS = 3;
export const BACK_ON_SALE_DAYS = 3;
export const NEW_DAYS = 7;

export type SaleKind =
  | "cancelled"
  | "postponed"
  | "back_on_sale"
  | "sold_out"
  | "presale_open"
  | "registration_open"
  | "on_sale_soon"
  | "limited"
  | "on_sale"
  | "free"
  | "door_only"
  | "unknown";

export type SaleAction = "register" | "presale" | "buy" | "remind" | "resale" | "none";

export interface SaleStep {
  type: "registration" | "presale" | "general_sale" | "concert";
  /** Madrid wall time "YYYY-MM-DDTHH:MM" (the concert may be just "YYYY-MM-DD"). Registration: its deadline. */
  at: string;
  name: string | null;
  limitPerPerson: number | null;
  url: string | null;
}

export interface SaleState {
  kind: SaleKind;
  opensAt?: string;
  closesAt?: string;
  registrationEndsAt?: string;
  registrationUrl?: string;
  presaleUrl?: string;
  codeRequired?: boolean;
  resale?: { name: string | null; url: string };
  /** Only for "limited": who says so and when it was checked. */
  limited?: { seller: string; checkedOn: string };
  buyUrl: string | null;
  limitPerPerson: number | null;
  priceMayVary: boolean;
  isNew: boolean;
  isExtraDate: boolean;
  nextSteps: SaleStep[];
}

type Fields = Record<string, unknown>;

const obj = (v: unknown): Fields => (v !== null && typeof v === "object" ? (v as Fields) : {});
const list = (v: unknown): Fields[] => (Array.isArray(v) ? v.map(obj) : []);
const str = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const url = (v: unknown): string | null => (str(v)?.startsWith("https://") ? str(v) : null);
const limit = (v: unknown): number | null =>
  typeof v === "number" && Number.isInteger(v) && v > 0 ? v : null;
const pick = (o: Fields, snake: string, camel: string): unknown => o[snake] ?? o[camel];

/** Instant of a Madrid wall time; null if malformed. */
function instant(value: unknown): number | null {
  const [date = "", time = ""] = String(value).split("T");
  return isPlainDate(date) && isPlainTime(time) ? madridToUtcMs(date, time) : null;
}

/** true if `day` is today or at most `days` calendar days ago. */
function within(day: unknown, today: string, days: number): boolean {
  if (typeof day !== "string" || !isPlainDate(day)) return false;
  const age = daysBetween(day, today);
  return age >= 0 && age <= days;
}

function bandKey(c: Fields): string | null {
  const band = obj(c.band);
  return str(c.band) ?? str(band.slug) ?? str(band.id) ?? str(c.bandId);
}

function isExtra(c: Fields, siblings: readonly object[]): boolean {
  return siblings.map(obj).some((s) => {
    const same = s === c || (c.slug ? s.slug === c.slug : s.date === c.date && s.city === c.city);
    const mine = bandKey(c);
    const theirs = bandKey(s);
    // Without a band on either side the caller is passing the band's own concerts
    const sameBand = mine === null || theirs === null || mine === theirs;
    return !same && sameBand && s.city === c.city && s.status === "sold_out";
  });
}

export function saleState(
  concert: object,
  now: Date = new Date(),
  siblings: readonly object[] = [],
): SaleState {
  const c = obj(concert);
  const sale = obj(c.sale);
  const check = obj(c.ticket_check ?? c.ticketCheck);
  const today = todayInMadrid(now);
  const ms = now.getTime();
  const status = c.status;
  const note = pick(c, "ticket_note", "ticketNote");
  // A broken or mismatching link is never offered, not even when it is repeated among the channels
  const linkIsBad = check.state === "broken" || check.state === "mismatch";
  const rawTicketUrl = url(pick(c, "ticket_url", "ticketUrl"));
  const badUrls = linkIsBad ? [rawTicketUrl, url(check.source)] : [];
  const ticketUrl = linkIsBad ? null : rawTicketUrl;
  const channels = list(sale.channels);
  const generalLimit = limit(pick(sale, "limit_per_person", "limitPerPerson"));
  const buyUrl = ticketUrl ?? channels.map((ch) => url(ch.url)).find((u) => u !== null && !badUrls.includes(u)) ?? null;
  const onSaleAt = str(pick(sale, "on_sale_at", "onSaleAt"));
  const onSaleMs = instant(onSaleAt);
  const date = str(c.date) ?? "";
  const lastDay = str(pick(c, "date_end", "dateEnd")) ?? date;
  const past = isPlainDate(lastDay) && daysBetween(today, lastDay) < 0;

  const presales = list(sale.presales).flatMap((p) => {
    const startsAt = str(pick(p, "starts_at", "startsAt"));
    const start = instant(startsAt);
    if (startsAt === null || start === null) return [];
    const endsAt = str(pick(p, "ends_at", "endsAt"));
    const explicitEnd = instant(endsAt);
    // Without an end, a presale lasts until the general sale (if known)
    const end = explicitEnd ?? onSaleMs ?? Infinity;
    const regEndsAt = str(pick(p, "registration_ends_at", "registrationEndsAt"));
    const regEnd = instant(regEndsAt);
    return [
      {
        name: str(p.name),
        startsAt,
        start,
        endsAt: explicitEnd === null ? null : endsAt,
        end,
        regEndsAt,
        regEnd,
        regUrl: url(pick(p, "registration_url", "registrationUrl")),
        url: url(p.url),
        code: pick(p, "code_required", "codeRequired") === true,
        limit: limit(pick(p, "limit_per_person", "limitPerPerson")),
      },
    ];
  });
  presales.sort((a, b) => a.start - b.start);

  const announced = pick(c, "announced_on", "announcedOn");
  const isNew = within(announced, today, NEW_DAYS);
  const base = {
    buyUrl,
    limitPerPerson: generalLimit,
    priceMayVary: pick(sale, "price_may_vary", "priceMayVary") === true,
    isNew,
    isExtraDate: isNew && isExtra(c, siblings),
  };
  const concertStep: SaleStep[] =
    past || !isPlainDate(date)
      ? []
      : [
          {
            type: "concert",
            at: isPlainTime(c.time) ? `${date}T${String(c.time)}` : date,
            name: null,
            limitPerPerson: null,
            url: null,
          },
        ];

  if (status === "cancelled" || status === "postponed")
    return { ...base, kind: status, buyUrl: null, nextSteps: [] };
  if (past) return { ...base, kind: "unknown", buyUrl: null, nextSteps: [] };

  const backOnSale =
    status !== "sold_out" &&
    list(c.history).some(
      (h) =>
        h.change === "status" &&
        h.from === "sold_out" &&
        // Reopening a sale removes `status`, so the entry may end in null
        (h.to === "on_sale" || h.to === null) &&
        within(h.on, today, BACK_ON_SALE_DAYS),
    );
  if (status === "sold_out") {
    const resale = obj(sale.resale);
    const resaleUrl = url(resale.url);
    return {
      ...base,
      kind: "sold_out",
      ...(resaleUrl ? { resale: { name: str(resale.name), url: resaleUrl } } : {}),
      nextSteps: concertStep,
    };
  }

  const steps: { when: number; step: SaleStep }[] = [];
  for (const p of presales) {
    if (p.regEndsAt && p.regEnd !== null && ms < p.regEnd && ms < p.start)
      steps.push({
        when: p.regEnd,
        step: { type: "registration", at: p.regEndsAt, name: p.name, limitPerPerson: p.limit, url: p.regUrl },
      });
    if (ms < p.end)
      steps.push({
        when: p.start,
        step: { type: "presale", at: p.startsAt, name: p.name, limitPerPerson: p.limit, url: p.url },
      });
  }
  if (onSaleAt && onSaleMs !== null && ms < onSaleMs)
    steps.push({
      when: onSaleMs,
      step: { type: "general_sale", at: onSaleAt, name: null, limitPerPerson: generalLimit, url: buyUrl },
    });
  steps.sort((a, b) => a.when - b.when);
  const rest = { ...base, nextSteps: [...steps.map((s) => s.step), ...concertStep] };

  if (backOnSale) return { ...rest, kind: "back_on_sale" };

  const open = presales.find((p) => p.start <= ms && ms < p.end);
  if (open)
    return {
      ...rest,
      kind: "presale_open",
      opensAt: open.startsAt,
      ...(open.endsAt ? { closesAt: open.endsAt } : {}),
      ...(open.url ? { presaleUrl: open.url } : {}),
      codeRequired: open.code,
      limitPerPerson: open.limit,
    };

  const registration = presales
    .filter((p) => p.regEnd !== null && ms < p.regEnd && ms < p.start)
    .sort((a, b) => (a.regEnd ?? 0) - (b.regEnd ?? 0))[0];
  if (registration?.regEndsAt)
    return {
      ...rest,
      kind: "registration_open",
      registrationEndsAt: registration.regEndsAt,
      opensAt: registration.startsAt,
      ...(registration.regUrl ? { registrationUrl: registration.regUrl } : {}),
      limitPerPerson: registration.limit,
    };

  const generalOpen = onSaleMs !== null && ms >= onSaleMs;
  const next = steps.find((s) => s.step.type !== "registration");
  if (!generalOpen && next)
    return { ...rest, kind: "on_sale_soon", opensAt: next.step.at, limitPerPerson: next.step.limitPerPerson };

  if (status === "free" || note === "free") return { ...rest, kind: "free" };

  const checkedOn = str(pick(check, "checked_on", "checkedOn"));
  if (
    ticketUrl &&
    check.state === "ok" &&
    check.availability === "limited" &&
    checkedOn &&
    within(checkedOn, today, LIMITED_STALE_AFTER_DAYS)
  ) {
    const seller =
      str(channels.find((ch) => ch.url === ticketUrl)?.name) ??
      new URL(ticketUrl).hostname.replace(/^www\./, "");
    return { ...rest, kind: "limited", limited: { seller, checkedOn } };
  }

  // A stale "not_on_sale_yet" check does not override a sale date that has already passed
  const notYet = !generalOpen && (check.availability === "not_on_sale_yet" || note === "not_on_sale_yet");
  if (buyUrl && !notYet) return { ...rest, kind: "on_sale" };
  if (note === "door_only") return { ...rest, kind: "door_only" };
  return { ...rest, kind: "unknown" };
}

export function primaryAction(state: SaleState): SaleAction {
  switch (state.kind) {
    case "registration_open":
      return state.registrationUrl ? "register" : "remind";
    case "presale_open":
      return state.presaleUrl || state.buyUrl ? "presale" : "none";
    case "on_sale_soon":
      return "remind";
    case "sold_out":
      return state.resale ? "resale" : "none";
    case "back_on_sale":
    case "limited":
    case "on_sale":
    case "free":
      return state.buyUrl ? "buy" : "none";
    default:
      return "none";
  }
}

export const ACTION_KEYS: Record<Exclude<SaleAction, "none">, string> = {
  register: "saleActionRegister",
  presale: "saleActionPresale",
  buy: "saleActionBuy",
  remind: "saleActionRemind",
  resale: "saleActionResale",
};

export interface SaleText {
  key: string;
  params: Record<string, string>;
}

/** "dom 7, 22:00" (with the month if asked or if it is four weeks or more away). */
function formatWhen(at: string, today: string, locale: string, withMonth: boolean): string {
  const [date = "", time = ""] = at.split("T");
  const month = withMonth || daysBetween(today, date) >= 28;
  const parts = formatPlainDateParts(date, locale, { weekday: "short", day: "numeric", month: "short" });
  const part = (type: string) => (parts.find((p) => p.type === type)?.value ?? "").replace(/\.$/, "");
  const day = `${part("weekday")} ${part("day")}${month ? ` ${part("month")}` : ""}`;
  return `${day}, ${time}`;
}

/**
 * Catalog keys of the state: the main line first, then optional extras (code, resale, source of «limited»).
 * Badges (saleNew, saleExtraDate), saleLimit ({{count}}) and salePriceMayVary are added by the view.
 */
export function saleTexts(state: SaleState, now: Date = new Date(), locale = "es"): SaleText[] {
  const today = todayInMadrid(now);
  const line = (key: string, params: Record<string, string> = {}): SaleText => ({ key, params });
  const when = (at: string, withMonth = false) => formatWhen(at, today, locale, withMonth);
  switch (state.kind) {
    case "cancelled":
      return [line("statusCancelled")];
    case "postponed":
      return [line("statusPostponed")];
    case "back_on_sale":
      return [line("saleBackOnSale")];
    case "sold_out":
      return [line("statusSoldOut"), ...(state.resale ? [line("saleOfficialResale")] : [])];
    case "presale_open":
      return [
        state.closesAt
          ? line("salePresaleOpenUntil", { when: when(state.closesAt) })
          : line("salePresaleOpen"),
        ...(state.codeRequired ? [line("saleWithCode")] : []),
      ];
    case "registration_open":
      return [line("saleRegistrationOpen", { when: when(state.registrationEndsAt ?? "") })];
    case "on_sale_soon": {
      const at = state.opensAt ?? "";
      const [date = "", time = ""] = at.split("T");
      const soon = (instant(at) ?? Infinity) - now.getTime() < 86_400_000;
      if (soon)
        return [line(date === today ? "saleOpensToday" : "saleOpensTomorrow", { time })];
      return [line("saleOpensOn", { when: when(at, true) })];
    }
    case "limited": {
      const { seller = "", checkedOn = today } = state.limited ?? {};
      const parts = formatPlainDateParts(checkedOn, locale, { day: "numeric", month: "short" });
      const date = parts.map((p) => p.value).join("");
      return [line("saleLimited"), line("saleLimitedDetail", { seller, date })];
    }
    case "on_sale":
      return [line("saleOnSale")];
    case "free":
      return [line("statusFree")];
    case "door_only":
      return [line("saleDoorOnly")];
    default:
      return [line("saleUnknown")];
  }
}
