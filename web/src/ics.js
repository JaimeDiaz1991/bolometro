// Calendar export (RFC 5545 .ics + Google link). Pure functions, no DOM, no libraries.
// All times are local to Europe/Madrid: the VTIMEZONE block lets calendars apply the DST rules themselves.

import { epochDay, madridToUtcMs } from "./shared/dates.ts";

const TIMEZONE = "Europe/Madrid";
/** The data has no end time, so every timed event lasts this many hours. */
export const DEFAULT_DURATION_HOURS = 2;
const PRODID = "-//Bolometro//Concert tracker//EN";
const MAX_LINE_OCTETS = 75;

const VTIMEZONE = [
  "BEGIN:VTIMEZONE",
  `TZID:${TIMEZONE}`,
  "BEGIN:STANDARD",
  "DTSTART:19701025T030000",
  "TZOFFSETFROM:+0200",
  "TZOFFSETTO:+0100",
  "TZNAME:CET",
  "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU",
  "END:STANDARD",
  "BEGIN:DAYLIGHT",
  "DTSTART:19700329T020000",
  "TZOFFSETFROM:+0100",
  "TZOFFSETTO:+0200",
  "TZNAME:CEST",
  "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU",
  "END:DAYLIGHT",
  "END:VTIMEZONE",
];

const pad = (n) => String(n).padStart(2, "0");

/** Validates date ("YYYY-MM-DD") and optional time ("HH:MM"); returns a UTC-based Date used only for arithmetic. */
function parseStart(concert) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(concert?.date ?? "");
  if (!m) throw new Error(`Invalid date: ${concert?.date}`);
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  let hour = 0;
  let minute = 0;
  if (concert.time) {
    const t = /^(\d{2}):(\d{2})$/.exec(concert.time);
    if (!t || Number(t[1]) > 23 || Number(t[2]) > 59) throw new Error(`Invalid time: ${concert.time}`);
    [hour, minute] = [Number(t[1]), Number(t[2])];
  }
  const date = new Date(Date.UTC(year, month - 1, day, hour, minute));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new Error(`Invalid date: ${concert.date}`);
  }
  return date;
}

const dayStamp = (d) => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
const localStamp = (d) => `${dayStamp(d)}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00`;
const utcStamp = (d) => `${dayStamp(d)}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;

/** Start and end of the event, formatted for both formats. `end` is exclusive for all-day events. */
function timing(concert) {
  const start = parseStart(concert);
  if (concert.dateEnd) {
    // Multi-day event: all-day range, end exclusive (the day after dateEnd)
    const last = parseStart({ date: concert.dateEnd });
    if (last <= start) throw new Error(`Invalid date range: ${concert.date}..${concert.dateEnd}`);
    return { allDay: true, start: dayStamp(start), end: dayStamp(new Date(last.getTime() + 86_400_000)) };
  }
  if (concert.time) {
    const end = new Date(start.getTime() + DEFAULT_DURATION_HOURS * 3_600_000);
    return { allDay: false, start: localStamp(start), end: localStamp(end) };
  }
  const end = new Date(start.getTime() + 86_400_000);
  return { allDay: true, start: dayStamp(start), end: dayStamp(end) };
}

const slug = (text) => String(text ?? "")
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** Escapes TEXT values: backslash, semicolon, comma and line breaks. */
function escapeText(text) {
  return String(text ?? "")
    .replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

/** Folds a line to at most 75 octets (UTF-8) without splitting characters; continuations start with a space. */
function fold(line) {
  const encoder = new TextEncoder();
  const lines = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    if (size + bytes > MAX_LINE_OCTETS) {
      lines.push(current);
      current = " ";
      size = 1;
    }
    current += char;
    size += bytes;
  }
  lines.push(current);
  return lines.join("\r\n");
}

function title(concert, artist) {
  if (!artist) return concert.city;
  return concert.city ? `${artist} - ${concert.city}` : artist;
}

const location = (concert) => [concert.venue, concert.city].filter(Boolean).join(", ");

function description(concert, doorsLabel, tbcLabel) {
  const lines = [];
  if (concert.dateConfirmed === false && tbcLabel) lines.push(tbcLabel);
  if (concert.doors) lines.push(doorsLabel ? `${doorsLabel} ${concert.doors}` : concert.doors);
  if (concert.ticketUrl) lines.push(concert.ticketUrl);
  return lines.join("\n");
}

/** Builds the .ics text (CRLF line endings). Throws if the date or time is invalid. */
export function buildIcs(concert, { artist = "", now = new Date(), uid, doorsLabel = "", tbcLabel = "" } = {}) {
  const when = timing(concert);
  const eventUid = uid ?? `${concert.date}-${slug(concert.city)}-${slug(artist)}@bolometro`;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:${PRODID}`,
    "CALSCALE:GREGORIAN",
    ...VTIMEZONE,
    "BEGIN:VEVENT",
    `UID:${eventUid}`,
    `DTSTAMP:${utcStamp(now)}`,
    when.allDay ? `DTSTART;VALUE=DATE:${when.start}` : `DTSTART;TZID=${TIMEZONE}:${when.start}`,
    when.allDay ? `DTEND;VALUE=DATE:${when.end}` : `DTEND;TZID=${TIMEZONE}:${when.end}`,
    `SUMMARY:${escapeText(title(concert, artist))}`,
    `LOCATION:${escapeText(location(concert))}`,
  ];
  const text = description(concert, doorsLabel, tbcLabel);
  if (text) lines.push(`DESCRIPTION:${escapeText(text)}`);
  if (concert.ticketUrl) lines.push(`URL:${concert.ticketUrl}`);
  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** Google "create event" link. Throws if the date or time is invalid. */
export function googleCalendarUrl(concert, { artist = "", doorsLabel = "", tbcLabel = "" } = {}) {
  const when = timing(concert);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title(concert, artist),
    dates: `${when.start}/${when.end}`,
    ctz: TIMEZONE,
    location: location(concert),
    details: description(concert, doorsLabel, tbcLabel),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/** e.g. "band-slug-burgos-2027-02-05.ics" */
export function icsFilename(concert, artist = "") {
  return `${[slug(artist), slug(concert.city), concert.date].filter(Boolean).join("-")}.ics`;
}

// --- Sale reminders (BOLO-149) ---
const REMINDER_MINUTES = 15;

/** Madrid wall time "YYYY-MM-DDTHH:MM" -> start and end stamps (15 min). */
function reminderTiming(at) {
  const [date, time] = at.split("T");
  const start = parseStart({ date, time });
  return { start: localStamp(start), end: localStamp(new Date(start.getTime() + REMINDER_MINUTES * 60_000)) };
}

function reminderDescription(m, limitText) {
  const lines = [];
  if (m.url) lines.push(m.url);
  // Official channels (feeds only: the worker already filtered them to https)
  for (const ch of m.channels ?? []) lines.push(ch);
  if (m.limit && limitText) lines.push(limitText(m.limit));
  return lines.join("\n");
}

/** "EVE20" = the day before at 20:00 Madrid time, as an absolute UTC trigger (a relative one cannot say 20:00); the rest are durations. */
export const EVE_20 = "EVE20";
function alarmTrigger(trigger, at) {
  if (trigger !== EVE_20) return `TRIGGER:${trigger}`;
  const day = new Date((epochDay(at.slice(0, 10)) - 1) * 86_400_000).toISOString().slice(0, 10);
  return `TRIGGER;VALUE=DATE-TIME:${new Date(madridToUtcMs(day, "20:00")).toISOString().replace(/[-:]|\.\d{3}/g, "")}`;
}

/** Unfolded lines of the VEVENT of a milestone (with its VALARMs). `uid` is stable: {slug}-{id}@bolometro. */
export function reminderEventLines(m, { uid, stamp, limitText } = {}) {
  const when = reminderTiming(m.at);
  const lines = [
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART;TZID=${TIMEZONE}:${when.start}`,
    `DTEND;TZID=${TIMEZONE}:${when.end}`,
    `SUMMARY:${escapeText(m.title)}`,
  ];
  // Feeds: a change in the concert bumps SEQUENCE; a cancelled concert keeps its phases as CANCELLED
  if (m.sequence !== undefined) lines.push(`SEQUENCE:${m.sequence}`);
  if (m.cancelled) lines.push("STATUS:CANCELLED");
  const text = reminderDescription(m, limitText);
  if (text) lines.push(`DESCRIPTION:${escapeText(text)}`);
  if (m.url) lines.push(`URL:${m.url}`);
  for (const trigger of m.alarms ?? []) {
    lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escapeText(m.title)}`, alarmTrigger(trigger, m.at), "END:VALARM");
  }
  lines.push("END:VEVENT");
  return lines;
}

/** .ics with one event per milestone. `slug` makes the UIDs stable between downloads. */
export function buildReminderIcs(milestones, { artist = "", slug: slugValue = "", now = new Date(), limitText } = {}) {
  const base = slugValue || slug(artist) || "reminders";
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", `PRODID:${PRODID}`, "CALSCALE:GREGORIAN", ...VTIMEZONE,
    ...milestones.flatMap((m) => reminderEventLines(m, { uid: `${base}-${m.id}@bolometro`, stamp: utcStamp(now), limitText })),
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** Google "create event" link for a single milestone. */
export function googleReminderUrl(m, { limitText } = {}) {
  const when = reminderTiming(m.at);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: m.title,
    dates: `${when.start}/${when.end}`,
    ctz: TIMEZONE,
    details: reminderDescription(m, limitText),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export const reminderFilename = (artist = "") => `${[slug(artist), "tickets"].filter(Boolean).join("-")}.ics`;
