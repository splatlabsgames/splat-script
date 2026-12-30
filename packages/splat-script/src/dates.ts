/**
 * Dates and times for the built-in functions. A moment is a number: the
 * seconds since the start of 1970, with thousandths. Its date and hour are
 * read in a time zone ("Europe/London"), or the clock's own when there is
 * none.
 */
import type { ScriptRecord } from "./values";
import { SCRIPT_CORE_ARG_LIMITS } from "./words";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const DAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const DAY_MS = 86_400_000;

/** How many seconds each unit that is always as long has. */
const FIXED_UNITS: Readonly<Record<string, number>> = {
  second: 1,
  minute: 60,
  hour: 3600,
};

/** How many of a smaller unit each unit that follows the calendar has. */
const CALENDAR_UNITS: Readonly<
  Record<string, { of: "day" | "month"; count: number }>
> = {
  day: { of: "day", count: 1 },
  week: { of: "day", count: 7 },
  month: { of: "month", count: 1 },
  year: { of: "month", count: 12 },
};

/** What a clock's face shows at a moment. */
export type ScriptClock = {
  year: number;
  /** 1 is January. */
  month: number;
  day: number;
  /** 1 is Monday and 7 is Sunday. */
  weekday: number;
  hour: number;
  minute: number;
  second: number;
  /** The thousandths of the second. */
  ms: number;
};

const ZONES = new Map<string, Intl.DateTimeFormat | null>();

/** The reader for a time zone, or null when there's no such zone. */
function zoneFormat(zone: string): Intl.DateTimeFormat | null {
  let format = ZONES.get(zone);
  if (format === undefined) {
    try {
      format = new Intl.DateTimeFormat("en-GB", {
        timeZone: zone,
        year: "numeric",
        month: "numeric",
        day: "numeric",
        hour: "numeric",
        minute: "numeric",
        second: "numeric",
        hourCycle: "h23",
        weekday: "long",
      });
    } catch {
      format = null;
    }
    if (ZONES.size < 100) ZONES.set(zone, format);
  }
  return format;
}

/** Whether a time zone's name is one the clock knows ("Europe/London"). */
export function isScriptTimeZone(zone: string): boolean {
  return zone.length <= 64 && zoneFormat(zone) !== null;
}

/**
 * What a clock shows at a time, in a time zone ("Europe/London"). With
 * none, or one the clock doesn't know: the clock's own.
 */
export function scriptClockAt(
  now: Date,
  timeZone: string | undefined,
): ScriptClock {
  const format = timeZone ? zoneFormat(timeZone) : null;
  const ms = ((now.getTime() % 1000) + 1000) % 1000;
  if (!format)
    return {
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate(),
      weekday: ((now.getDay() + 6) % 7) + 1,
      hour: now.getHours(),
      minute: now.getMinutes(),
      second: now.getSeconds(),
      ms,
    };
  const parts = format.formatToParts(now);
  const part = (type: string) =>
    parts.find((each) => each.type === type)?.value ?? "";
  return {
    year: Number(part("year")),
    month: Number(part("month")),
    day: Number(part("day")),
    weekday: DAYS.indexOf(part("weekday")) + 1,
    hour: Number(part("hour")),
    minute: Number(part("minute")),
    second: Number(part("second")),
    ms,
  };
}

/** A date as `the date` writes it: "16 November 2026". */
export function scriptDateWords(clock: ScriptClock): string {
  return `${clock.day} ${MONTHS[clock.month - 1]} ${clock.year}`;
}

/** The moment now: seconds since the start of 1970, with thousandths. */
export function scriptTimestamp(now: Date): number {
  return Math.round(now.getTime()) / 1000;
}

/** A moment a variable can keep, or null. */
function kept(ms: number): number | null {
  const seconds = Math.round(ms) / 1000;
  const { min, max } = SCRIPT_CORE_ARG_LIMITS.value;
  return Number.isFinite(seconds) && seconds >= min && seconds <= max
    ? seconds
    : null;
}

/** The time a moment is, or null for one no variable keeps. */
function timeOf(seconds: number): Date | null {
  return kept(seconds * 1000) === null ? null : new Date(seconds * 1000);
}

/** A clock's face as milliseconds, as if it showed the time at Greenwich. */
function faceOf(clock: Omit<ScriptClock, "weekday">): number {
  return Date.UTC(
    clock.year,
    clock.month - 1,
    clock.day,
    clock.hour,
    clock.minute,
    clock.second,
    clock.ms,
  );
}

/** What a clock at Greenwich shows at a face's milliseconds. */
function clockOfFace(face: number): ScriptClock {
  const at = new Date(face);
  return {
    year: at.getUTCFullYear(),
    month: at.getUTCMonth() + 1,
    day: at.getUTCDate(),
    weekday: ((at.getUTCDay() + 6) % 7) + 1,
    hour: at.getUTCHours(),
    minute: at.getUTCMinutes(),
    second: at.getUTCSeconds(),
    ms: at.getUTCMilliseconds(),
  };
}

/** The time, in milliseconds, at which a clock in a time zone shows a face. */
function timeOfFace(face: number, timeZone: string | undefined): number {
  if (!timeZone || !zoneFormat(timeZone)) {
    const clock = clockOfFace(face);
    const local = new Date(
      clock.year,
      clock.month - 1,
      clock.day,
      clock.hour,
      clock.minute,
      clock.second,
      clock.ms,
    );
    // A year under 100 is read as one in the 1900s.
    local.setFullYear(clock.year);
    return local.getTime();
  }
  // How far the zone's clock is ahead, first at a guess and then there.
  const ahead = (at: number) =>
    faceOf(scriptClockAt(new Date(at), timeZone)) - at;
  const guess = face - ahead(face);
  return face - ahead(guess);
}

function daysIn(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** A face so many months on. A day its month hasn't is that month's last. */
function monthsOn(clock: ScriptClock, months: number): number {
  const count = clock.year * 12 + (clock.month - 1) + months;
  const year = Math.floor(count / 12);
  const month = (((count % 12) + 12) % 12) + 1;
  return faceOf({
    ...clock,
    year,
    month,
    day: Math.min(clock.day, daysIn(year, month)),
  });
}

/** A unit as it is looked up: "Days" and "day" are "day". */
function unitOf(unit: string): string {
  const written = unit.trim().toLowerCase();
  return written.endsWith("s") ? written.slice(0, -1) : written;
}

/** `date parts`: a moment as a record of what a clock shows then. */
export function scriptDateParts(
  seconds: number,
  timeZone: string | undefined,
): ScriptRecord | null {
  const at = timeOf(seconds);
  if (!at) return null;
  const clock = scriptClockAt(at, timeZone);
  return {
    record: [
      ["year", clock.year],
      ["month", clock.month],
      ["day", clock.day],
      ["weekday", clock.weekday],
      ["hour", clock.hour],
      ["minute", clock.minute],
      ["second", clock.second],
    ],
  };
}

/**
 * `make date`: the moment a clock shows a date and a time, or null for a
 * date there isn't, like 30 February.
 */
export function scriptMakeDate(
  date: {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
    second: number;
  },
  timeZone: string | undefined,
): number | null {
  const year = Math.round(date.year);
  const month = Math.round(date.month);
  const day = Math.round(date.day);
  const hour = Math.round(date.hour);
  const minute = Math.round(date.minute);
  const ms = Math.round(date.second * 1000);
  const real =
    year >= 1 &&
    year <= 9999 &&
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= daysIn(year, month) &&
    hour >= 0 &&
    hour <= 23 &&
    minute >= 0 &&
    minute <= 59 &&
    ms >= 0 &&
    ms < 60_000;
  if (!real) return null;
  const face = faceOf({
    year,
    month,
    day,
    hour,
    minute,
    second: Math.floor(ms / 1000),
    ms: ms % 1000,
  });
  return kept(timeOfFace(face, timeZone));
}

/**
 * `add time`: a moment so many units later, or earlier with an amount
 * below 0. A day is a day on the clock's face, whatever the clocks did
 * that night; months and years are whole ones.
 */
export function scriptAddTime(
  seconds: number,
  amount: number,
  unit: string,
  timeZone: string | undefined,
): number | null {
  const at = timeOf(seconds);
  if (!at || !Number.isFinite(amount)) return null;
  const named = unitOf(unit);
  const fixed = FIXED_UNITS[named];
  if (fixed !== undefined) return kept(at.getTime() + amount * fixed * 1000);
  const calendar = CALENDAR_UNITS[named];
  if (!calendar) return null;
  const clock = scriptClockAt(at, timeZone);
  const face =
    calendar.of === "day"
      ? faceOf(clock) + amount * calendar.count * DAY_MS
      : monthsOn(clock, Math.round(amount) * calendar.count);
  return Number.isFinite(face) && Math.abs(face) < 8.64e15
    ? kept(timeOfFace(Math.round(face), timeZone))
    : null;
}

/**
 * `time between`: how many whole units there are from one moment to
 * another. What is left over is dropped; below 0 when the second is the
 * earlier one.
 */
export function scriptTimeBetween(
  from: number,
  to: number,
  unit: string,
  timeZone: string | undefined,
): number | null {
  const start = timeOf(from);
  const end = timeOf(to);
  if (!start || !end) return null;
  const whole = (count: number) => Math.trunc(count) + 0;
  const named = unitOf(unit);
  const fixed = FIXED_UNITS[named];
  if (fixed !== undefined)
    return whole((end.getTime() - start.getTime()) / (fixed * 1000));
  const calendar = CALENDAR_UNITS[named];
  if (!calendar) return null;
  const backwards = end.getTime() < start.getTime();
  const first = scriptClockAt(backwards ? end : start, timeZone);
  const last = scriptClockAt(backwards ? start : end, timeZone);
  const sign = backwards ? -1 : 1;
  if (calendar.of === "day")
    return whole(
      (sign * (faceOf(last) - faceOf(first))) / (calendar.count * DAY_MS),
    );
  let months = (last.year - first.year) * 12 + (last.month - first.month);
  if (monthsOn(first, months) > faceOf(last)) months -= 1;
  return whole((sign * months) / calendar.count);
}

/** Each part of a pattern, longest first, or words in square brackets. */
const PATTERN =
  /\[([^\]]*)\]|YYYY|YY|MMMM|MMM|MM|M|DD|D|dddd|ddd|HH|H|hh|h|mm|m|ss|s|A|a/g;

/** A moment's parts, by the letters a pattern has for them. */
function patternParts(clock: ScriptClock): Record<string, string> {
  const two = (value: number) => String(value).padStart(2, "0");
  const twelve = clock.hour % 12 || 12;
  return {
    YYYY: String(clock.year).padStart(4, "0"),
    YY: two(clock.year % 100),
    MMMM: MONTHS[clock.month - 1] ?? "",
    MMM: (MONTHS[clock.month - 1] ?? "").slice(0, 3),
    MM: two(clock.month),
    M: String(clock.month),
    DD: two(clock.day),
    D: String(clock.day),
    dddd: DAYS[clock.weekday - 1] ?? "",
    ddd: (DAYS[clock.weekday - 1] ?? "").slice(0, 3),
    HH: two(clock.hour),
    H: String(clock.hour),
    hh: two(twelve),
    h: String(twelve),
    mm: two(clock.minute),
    m: String(clock.minute),
    ss: two(clock.second),
    s: String(clock.second),
    A: clock.hour < 12 ? "AM" : "PM",
    a: clock.hour < 12 ? "am" : "pm",
  };
}

/**
 * `format date`: a moment as words, by a pattern like "D MMMM YYYY". Words
 * in square brackets stay as they are. With no pattern, as `the date`.
 */
export function scriptFormatDate(
  seconds: number,
  pattern: string | undefined,
  timeZone: string | undefined,
): string | null {
  const at = timeOf(seconds);
  if (!at) return null;
  const clock = scriptClockAt(at, timeZone);
  if (pattern === undefined) return scriptDateWords(clock);
  const parts = patternParts(clock);
  return pattern.replace(PATTERN, (part: string, kept?: string) =>
    kept === undefined ? (parts[part] ?? part) : kept,
  );
}

/** "2026-12-25", with a time and a time zone after it if it has them. */
const WRITTEN_DATE =
  /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i;

/**
 * `read date`: the moment some words are, like "2026-12-25" or
 * "2026-12-25 15:04:05", or null when they aren't a date. With "Z" or
 * "+02:00" at the end, the time is the one there.
 */
export function scriptReadDate(
  words: string,
  timeZone: string | undefined,
): number | null {
  const read = WRITTEN_DATE.exec(words.trim());
  if (!read) return null;
  const [, year, month, day, hour, minute, second, part, zone] = read;
  const date = {
    year: Number(year),
    month: Number(month),
    day: Number(day),
    hour: Number(hour ?? 0),
    minute: Number(minute ?? 0),
    second: Number(second ?? 0) + Number((part ?? "").padEnd(3, "0")) / 1000,
  };
  if (zone === undefined) return scriptMakeDate(date, timeZone);
  // The moment a clock at Greenwich shows it, less how far ahead its own is.
  const there = scriptMakeDate(date, "UTC");
  if (there === null || zone.toUpperCase() === "Z") return there;
  const [, sign, hours, minutes] = /^([+-])(\d{2}):?(\d{2})$/.exec(zone) ?? [];
  const ahead =
    (sign === "-" ? -1 : 1) * (Number(hours) * 3600 + Number(minutes) * 60);
  return kept((there - ahead) * 1000);
}

/**
 * `format duration`: seconds as a timer shows them, "2:05" or "1:02:05",
 * with up to 3 digits after the seconds. What doesn't show is dropped.
 */
export function scriptFormatDuration(seconds: number, digits: number): string {
  const shown = Math.min(3, Math.max(0, Math.round(digits)));
  const scale = 10 ** shown;
  // A sum can be a hair under what it was meant to be: 1.005 * 1000.
  const count = Math.floor(Math.abs(seconds) * scale + 1e-6);
  const whole = Math.floor(count / scale);
  const two = (value: number) => String(value).padStart(2, "0");
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const clock =
    (hours > 0 ? `${hours}:${two(minutes)}` : String(minutes)) +
    `:${two(whole % 60)}` +
    (shown > 0 ? `.${String(count % scale).padStart(shown, "0")}` : "");
  return seconds < 0 && count > 0 ? `-${clock}` : clock;
}
