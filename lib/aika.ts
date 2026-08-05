import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

/**
 * Every wall-clock value the user types is Helsinki time. Vercel runs in UTC,
 * so nothing in this app may call `new Date()` and format it without pinning
 * the zone — every conversion goes through here.
 */
export const HELSINKI = "Europe/Helsinki";

/** Today in Helsinki, as `YYYY-MM-DD`. */
export function tanaanHelsingissa(nyt: Date = new Date()): string {
  return formatInTimeZone(nyt, HELSINKI, "yyyy-MM-dd");
}

/** Current Helsinki wall-clock time, as `HH:mm`. */
export function kelloHelsingissa(nyt: Date = new Date()): string {
  return formatInTimeZone(nyt, HELSINKI, "HH:mm");
}

/** Current year in Helsinki. */
export function vuosiHelsingissa(nyt: Date = new Date()): number {
  return Number(formatInTimeZone(nyt, HELSINKI, "yyyy"));
}

/**
 * Adds calendar days to a `YYYY-MM-DD` string. Pure calendar arithmetic in UTC
 * so it can never be nudged by the runtime's own timezone.
 */
export function lisaaPaivia(paiva: string, paivia: number): string {
  const [vuosi, kuukausi, paivaNro] = paiva.split("-").map(Number);
  const d = new Date(Date.UTC(vuosi, kuukausi - 1, paivaNro));
  d.setUTCDate(d.getUTCDate() + paivia);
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
export function helsingistaUtc(paiva: string, kello: string): Date {
  return fromZonedTime(`${paiva}T${kello}:00`, HELSINKI);
}

export type Ajanjakso = {
  alkoiAt: Date;
  paattyiAt: Date;
  /** Real elapsed minutes. Correct across DST changeovers by construction. */
  kestoMin: number;
  /** True when the return time landed on the day after the start date. */
  seuraavanaPaivana: boolean;
  /** Helsinki calendar date the trip ended on, `YYYY-MM-DD`. */
  loppuPaiva: string;
};

/**
 * Builds a trip's start and end instants from one start date and two wall-clock
 * times.
 *
 * Midnight rule: a return time at or before the departure time means the trip
 * ran past midnight, so the end date is the following day. `paivamaara` always
 * stays the *start* date, which is what year statistics are grouped by.
 */
export function laskeAjanjakso(
  paivamaara: string,
  lahtoaika: string,
  paluuaika: string,
): Ajanjakso {
  const seuraavanaPaivana = paluuaika <= lahtoaika;
  const loppuPaiva = seuraavanaPaivana
    ? lisaaPaivia(paivamaara, 1)
    : paivamaara;

  const alkoiAt = helsingistaUtc(paivamaara, lahtoaika);
  const paattyiAt = helsingistaUtc(loppuPaiva, paluuaika);

  const kestoMin = Math.round(
    (paattyiAt.getTime() - alkoiAt.getTime()) / 60_000,
  );

  return { alkoiAt, paattyiAt, kestoMin, seuraavanaPaivana, loppuPaiva };
}

/** `165` -> `"2 h 45 min"`. */
export function muotoileKesto(kestoMin: number): string {
  const tunnit = Math.floor(kestoMin / 60);
  const minuutit = kestoMin % 60;
  return `${tunnit} h ${minuutit} min`;
}

/** `"2026-03-12"` -> `"12.3."` for the trip list. */
export function muotoilePaiva(paiva: string): string {
  const [, kuukausi, paivaNro] = paiva.split("-").map(Number);
  return `${paivaNro}.${kuukausi}.`;
}

/** `"2026-03-12"` -> `"12.3.2026"`. */
export function muotoilePaivaVuodella(paiva: string): string {
  const [vuosi, kuukausi, paivaNro] = paiva.split("-").map(Number);
  return `${paivaNro}.${kuukausi}.${vuosi}`;
}

/** Non-breaking, so a reading never wraps mid-number. */
export const RYHMITTELIJA = " ";

/**
 * Thousands grouped the Finnish way: `100084` -> `"100 084"`, joined with a
 * non-breaking space.
 */
export function muotoileLuku(luku: number): string {
  return Math.round(luku)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, RYHMITTELIJA);
}
