import { z } from "zod";

export const PURPOSES = ["T", "M", "Y"] as const;
export type Purpose = (typeof PURPOSES)[number];

/** Stored as a single letter, always shown as the full Finnish word. */
export const PURPOSE_LABELS: Record<Purpose, string> = {
  T: "Työajo",
  M: "Työmatka",
  Y: "Yksityisajo",
};

/** A single trip longer than this asks for a second tap before it saves. */
export const SUSPICIOUS_DISTANCE_KM = 2000;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const CLOCK_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Field key -> Finnish message, rendered inline under the offending field. */
export type Errors = Record<string, string>;

export type Result<T> = { ok: true; value: T } | { ok: false; errors: Errors };

/** Trim, collapse runs of whitespace, leave the user's capitalisation alone. */
export function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

/** `"Kuopio → Siilinjärvi → Maaninka"` */
export function buildRouteText(origin: string | null, route: string[]): string {
  return [origin, ...route]
    .map((part) => (part ? cleanName(part) : ""))
    .filter(Boolean)
    .join(" → ");
}

/**
 * Työmatka is the same commute nearly every time, so it starts filled in.
 * Null when no commute is configured, which turns the shortcut off.
 */
export type Commute = { origin: string; destination: string } | null;

/** The commute exactly as Työmatka fills it, in either direction. */
export function isCommuteRoute(
  origin: string,
  route: string[],
  commute: Commute,
): boolean {
  if (!commute || route.length !== 1) return false;
  const from = cleanName(origin);
  const to = cleanName(route[0]);
  return (
    (from === commute.origin && to === commute.destination) ||
    (from === commute.destination && to === commute.origin)
  );
}

/**
 * Nothing typed by hand yet — still blank, or still holding only the start
 * point suggested when the page loaded.
 */
export function isRouteUntouched(
  origin: string,
  route: string[],
  suggestedOrigin: string,
): boolean {
  const from = cleanName(origin);
  const originIsDefault = from === "" || from === cleanName(suggestedOrigin);
  return originIsDefault && route.every((name) => cleanName(name) === "");
}

/**
 * What the route fields should become when the purpose changes, or null to
 * leave them alone.
 *
 * The commute belongs to Työmatka: it appears on the way in and is taken back
 * out on the way out, returning the start point to the one suggested at page
 * load. Both directions are decided from what the fields actually hold, so a
 * route typed by hand always survives a change of mind about the purpose.
 */
export function routeForPurposeChange(
  previous: Purpose | null,
  next: Purpose,
  origin: string,
  route: string[],
  suggestedOrigin: string,
  commute: Commute,
): { origin: string; route: string[] } | null {
  if (!commute) return null;

  if (next === "M" && previous !== "M") {
    const replaceable =
      isRouteUntouched(origin, route, suggestedOrigin) ||
      isCommuteRoute(origin, route, commute);
    return replaceable
      ? { origin: commute.origin, route: [commute.destination] }
      : null;
  }

  if (
    previous === "M" &&
    next !== "M" &&
    isCommuteRoute(origin, route, commute)
  ) {
    return { origin: suggestedOrigin, route: [""] };
  }

  return null;
}

/**
 * Turns a trip around: the last destination becomes the start point and the
 * rest run backwards. One tap between Koti → Työpaikka and Työpaikka → Koti for
 * a commute, and the genuine return leg for anything longer.
 */
export function reverseRoute(
  origin: string,
  route: string[],
): { origin: string; route: string[] } {
  const last = route[route.length - 1] ?? "";
  const middle = route.slice(0, -1).reverse();
  return { origin: last, route: [...middle, origin] };
}

// ---------------------------------------------------------------------------
// Single trip
// ---------------------------------------------------------------------------

const tripInputSchema = z.object({
  tripDate: z.string(),
  departureTime: z.string(),
  returnTime: z.string(),
  odometerStart: z.number().int().nullable(),
  odometerEnd: z.number().int().nullable(),
  purpose: z.enum(PURPOSES).nullable(),
  origin: z.string(),
  route: z.array(z.string()),
  breakAtHomeOrPractice: z.boolean().nullable(),
  /** Set by the second tap on the >2000 km sanity guard. */
  longDistanceConfirmed: z.boolean(),
});

export type TripInput = z.infer<typeof tripInputSchema>;

/** What the action actually writes, once the input has been cleaned up. */
export type TripRecord = {
  tripDate: string;
  departureTime: string;
  returnTime: string;
  odometerStart: number;
  odometerEnd: number;
  distanceKm: number;
  purpose: Purpose;
  origin: string | null;
  route: string[];
  routeText: string;
  breakAtHomeOrPractice: boolean;
};

export function validateTrip(input: unknown): Result<TripRecord> {
  const parsed = tripInputSchema.safeParse(input);
  if (!parsed.success) {
    // The real form can never produce these; treat them as one blunt error.
    return { ok: false, errors: { form: "Tarkista syöte." } };
  }

  const t = parsed.data;
  const errors: Errors = {};

  if (!DATE_PATTERN.test(t.tripDate)) {
    errors.tripDate = "Anna päivämäärä.";
  }
  if (!CLOCK_PATTERN.test(t.departureTime)) {
    errors.departureTime = "Anna lähtöaika.";
  }
  if (!CLOCK_PATTERN.test(t.returnTime)) {
    errors.returnTime = "Anna paluuaika.";
  }

  if (t.odometerStart === null || t.odometerStart < 0) {
    errors.odometerStart = "Anna mittarilukema matkan alussa.";
  }
  if (t.odometerEnd === null || t.odometerEnd < 0) {
    errors.odometerEnd = "Anna mittarilukema matkan lopussa.";
  } else if (t.odometerStart !== null && t.odometerEnd <= t.odometerStart) {
    errors.odometerEnd = `Loppulukeman on oltava suurempi kuin ${t.odometerStart} km.`;
  }

  if (t.purpose === null) {
    errors.purpose = "Valitse matkan tarkoitus.";
  }

  const route = t.route.map(cleanName).filter(Boolean);
  if (route.length === 0) {
    errors.route = "Lisää vähintään yksi kohde.";
  }

  // Asked only for Työajo; anything else must not carry a stale answer.
  if (t.purpose === "T" && t.breakAtHomeOrPractice === null) {
    errors.break = "Vastaa kysymykseen kotona tai vastaanotolla käynnistä.";
  }

  const distanceKm =
    t.odometerStart !== null && t.odometerEnd !== null
      ? t.odometerEnd - t.odometerStart
      : 0;

  if (
    !errors.odometerEnd &&
    distanceKm > SUSPICIOUS_DISTANCE_KM &&
    !t.longDistanceConfirmed
  ) {
    errors.distance = `Tarkista lukema — matka on ${distanceKm} km.`;
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const origin = cleanName(t.origin) || null;

  return {
    ok: true,
    value: {
      tripDate: t.tripDate,
      departureTime: t.departureTime,
      returnTime: t.returnTime,
      odometerStart: t.odometerStart!,
      odometerEnd: t.odometerEnd!,
      distanceKm,
      purpose: t.purpose!,
      origin,
      route,
      routeText: buildRouteText(origin, route),
      breakAtHomeOrPractice:
        t.purpose === "T" ? t.breakAtHomeOrPractice === true : false,
    },
  };
}

// ---------------------------------------------------------------------------
// Bulk private drives
// ---------------------------------------------------------------------------

const privatePeriodSchema = z.object({
  startDate: z.string(),
  endDate: z.string(),
  odometer: z.number().int().nullable(),
});

export type PrivatePeriodInput = z.infer<typeof privatePeriodSchema>;

export type PrivatePeriodRecord = {
  periodStartDate: string;
  /** Last day of the period. Year grouping keys off this, as for any trip. */
  tripDate: string;
  odometerStart: number;
  odometerEnd: number;
  days: number;
  distanceKm: number;
};

/**
 * A holiday or a weekend is one stretch of private driving, not a set of daily
 * journeys. The odometer says how far the car went between two readings; how
 * that divided across the days is not something the driver recorded, so the
 * period is stored whole rather than split into invented daily figures.
 */
export function validatePrivatePeriod(
  input: unknown,
  currentOdometer: number,
): Result<PrivatePeriodRecord> {
  const parsed = privatePeriodSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, errors: { form: "Tarkista syöte." } };
  }

  const { startDate, endDate, odometer } = parsed.data;
  const errors: Errors = {};

  if (!DATE_PATTERN.test(startDate)) {
    errors.startDate = "Anna päivämäärä.";
  }
  if (!DATE_PATTERN.test(endDate)) {
    errors.endDate = "Anna päivämäärä.";
  }
  if (!errors.startDate && !errors.endDate && startDate > endDate) {
    errors.startDate = "Jakson alku ei voi olla sen loppua myöhemmin.";
  }

  if (odometer === null || odometer < 0) {
    errors.odometer = "Anna mittarilukema.";
  } else if (odometer <= currentOdometer) {
    errors.odometer = `Mittarilukeman on oltava suurempi kuin edellinen (${currentOdometer} km).`;
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  return {
    ok: true,
    value: {
      periodStartDate: startDate,
      tripDate: endDate,
      odometerStart: currentOdometer,
      odometerEnd: odometer!,
      days: countDays(startDate, endDate),
      distanceKm: odometer! - currentOdometer,
    },
  };
}

/** Inclusive day count: a period ending the day it started is one day. */
export function countDays(startDate: string, endDate: string): number {
  const [sy, sm, sd] = startDate.split("-").map(Number);
  const [ey, em, ed] = endDate.split("-").map(Number);
  const start = Date.UTC(sy, sm - 1, sd);
  const end = Date.UTC(ey, em - 1, ed);
  return Math.round((end - start) / 86_400_000) + 1;
}
