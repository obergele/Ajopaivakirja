import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

/**
 * Every wall-clock value the user types is Helsinki time. Vercel runs in UTC,
 * so nothing in this app may call `new Date()` and format it without pinning
 * the zone — every conversion goes through here.
 */
export const HELSINKI = "Europe/Helsinki";

/** Today in Helsinki, as `YYYY-MM-DD`. */
export function todayInHelsinki(now: Date = new Date()): string {
  return formatInTimeZone(now, HELSINKI, "yyyy-MM-dd");
}

/** Current Helsinki wall-clock time, as `HH:mm`. */
export function clockInHelsinki(now: Date = new Date()): string {
  return formatInTimeZone(now, HELSINKI, "HH:mm");
}

/** Current year in Helsinki. */
export function yearInHelsinki(now: Date = new Date()): number {
  return Number(formatInTimeZone(now, HELSINKI, "yyyy"));
}

/**
 * Adds calendar days to a `YYYY-MM-DD` string. Pure calendar arithmetic in UTC
 * so it can never be nudged by the runtime's own timezone.
 */
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  const d = new Date(Date.UTC(year, month - 1, day));
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Turns a Helsinki wall-clock date + time into the UTC instant it names.
 *
 * On the spring-forward day (29.3.2026) the hour 03:00–03:59 does not exist and
 * is mapped forward; on the fall-back day (25.10.2026) 03:00–03:59 happens twice
 * and the first (summer-time) occurrence is chosen. Neither is reachable through
 * normal use of the form.
 */
export function helsinkiToUtc(date: string, clock: string): Date {
  return fromZonedTime(`${date}T${clock}:00`, HELSINKI);
}

export type TripInterval = {
  startedAt: Date;
  endedAt: Date;
  /** Real elapsed minutes. Correct across DST changeovers by construction. */
  durationMin: number;
  /** True when the return time landed on the day after the start date. */
  endsNextDay: boolean;
  /** Helsinki calendar date the trip ended on, `YYYY-MM-DD`. */
  endDate: string;
};

/**
 * Builds a trip's start and end instants from one start date and two wall-clock
 * times.
 *
 * Midnight rule: a return time at or before the departure time means the trip
 * ran past midnight, so the end date is the following day. `tripDate` always
 * stays the *start* date, which is what year statistics are grouped by.
 */
export function tripInterval(
  tripDate: string,
  departureTime: string,
  returnTime: string,
): TripInterval {
  const endsNextDay = returnTime <= departureTime;
  const endDate = endsNextDay ? addDays(tripDate, 1) : tripDate;

  const startedAt = helsinkiToUtc(tripDate, departureTime);
  const endedAt = helsinkiToUtc(endDate, returnTime);

  const durationMin = Math.round(
    (endedAt.getTime() - startedAt.getTime()) / 60_000,
  );

  return { startedAt, endedAt, durationMin, endsNextDay, endDate };
}

/** `165` -> `"2 h 45 min"`. */
export function formatDuration(durationMin: number): string {
  const hours = Math.floor(durationMin / 60);
  const minutes = durationMin % 60;
  return `${hours} h ${minutes} min`;
}

/** Whole days from one `YYYY-MM-DD` to another. Same day is 0. */
export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  const a = Date.UTC(fy, fm - 1, fd);
  const b = Date.UTC(ty, tm - 1, td);
  return Math.round((b - a) / 86_400_000);
}

/** `"2026-03-12"` -> `"12.3."` for the trip list. */
export function formatDayMonth(date: string): string {
  const [, month, day] = date.split("-").map(Number);
  return `${day}.${month}.`;
}

/**
 * A span of days for the trip list. Collapses the shared month the way Finnish
 * writes it: `1.–2.8.` within one month, `31.7.–2.8.` across two.
 */
export function formatDayRange(from: string, to: string): string {
  if (from === to) return formatDayMonth(to);

  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  if (sameMonth) {
    const day = Number(from.slice(8, 10));
    return `${day}.–${formatDayMonth(to)}`;
  }
  return `${formatDayMonth(from)}–${formatDayMonth(to)}`;
}

/** `"2026-03-12"` -> `"12.3.2026"`. */
export function formatDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return `${day}.${month}.${year}`;
}

/** Non-breaking space, so a reading never wraps mid-number. */
export const GROUP_SEPARATOR = "\u00A0";

/** Thousands grouped the Finnish way: `100084` -> `"100 084"`. */
export function formatNumber(value: number): string {
  return Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, GROUP_SEPARATOR);
}
