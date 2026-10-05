import type { TripSummary } from "@/lib/queries";
import {
  formatDate,
  formatDayMonth,
  formatDayRange,
  formatNumber,
} from "@/lib/time";
import { PURPOSE_LABELS, type Purpose } from "@/lib/validation";

/**
 * Search and grouping for the Historia page. Pure, so it runs in the browser
 * over the whole logbook — a year is a few hundred rows, small enough that every
 * keystroke can filter without a round trip.
 */

export type PeriodFilter =
  | { kind: "all" }
  /** A bookkeeping year, counted the way Tilastot counts it. */
  | { kind: "year"; year: number }
  /** Either end may be blank, leaving that side open. */
  | { kind: "range"; from: string; to: string };

export type HistoryFilter = {
  query: string;
  purpose: Purpose | null;
  period: PeriodFilter;
};

export const NO_FILTER: HistoryFilter = {
  query: "",
  purpose: null,
  period: { kind: "all" },
};

export type MonthGroup = {
  /** `YYYY-MM` */
  key: string;
  label: string;
  totalKm: number;
  trips: TripSummary[];
};

const MONTHS = [
  "Tammikuu",
  "Helmikuu",
  "Maaliskuu",
  "Huhtikuu",
  "Toukokuu",
  "Kesäkuu",
  "Heinäkuu",
  "Elokuu",
  "Syyskuu",
  "Lokakuu",
  "Marraskuu",
  "Joulukuu",
];

/** `"2026-10"` -> `"Lokakuu 2026"` */
function monthLabel(key: string): string {
  return `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;
}

function isPeriodActive(period: PeriodFilter): boolean {
  return (
    period.kind === "year" ||
    (period.kind === "range" && (period.from !== "" || period.to !== ""))
  );
}

export function isFiltering(filter: HistoryFilter): boolean {
  return (
    filter.query.trim() !== "" ||
    filter.purpose !== null ||
    isPeriodActive(filter.period)
  );
}

function inPeriod(trip: TripSummary, period: PeriodFilter): boolean {
  switch (period.kind) {
    case "all":
      return true;
    // trip_date is the last day of a period, so a holiday spanning New Year
    // lands in the same year here as in the year totals.
    case "year":
      return Number(trip.tripDate.slice(0, 4)) === period.year;
    // A range asks what was driven in that window, so a period counts as soon
    // as any of its days falls inside.
    case "range": {
      const firstDay = trip.periodStartDate ?? trip.tripDate;
      return (
        (period.from === "" || trip.tripDate >= period.from) &&
        (period.to === "" || firstDay <= period.to)
      );
    }
  }
}

/** Everything a search word may hit: what the row shows, plus the full dates. */
function searchText(trip: TripSummary): string {
  return [
    trip.periodStartDate
      ? formatDayRange(trip.periodStartDate, trip.tripDate)
      : formatDayMonth(trip.tripDate),
    trip.periodStartDate ? formatDate(trip.periodStartDate) : "",
    formatDate(trip.tripDate),
    monthLabel(trip.tripDate.slice(0, 7)),
    PURPOSE_LABELS[trip.purpose],
    trip.routeText ?? "",
    String(trip.distanceKm),
  ]
    .join(" ")
    .toLowerCase();
}

/** Keeps the trips matching every part of the filter, in the order given. */
export function filterTrips(
  trips: TripSummary[],
  filter: HistoryFilter,
): TripSummary[] {
  const words = filter.query.toLowerCase().split(/\s+/).filter(Boolean);

  return trips.filter((trip) => {
    if (filter.purpose !== null && trip.purpose !== filter.purpose) return false;
    if (!inPeriod(trip, filter.period)) return false;
    if (words.length === 0) return true;
    const text = searchText(trip);
    return words.every((word) => text.includes(word));
  });
}

/**
 * Splits trips already sorted newest first into months. A period is filed
 * under the month of its last day, the same day year totals key off.
 */
export function groupByMonth(trips: TripSummary[]): MonthGroup[] {
  const groups: MonthGroup[] = [];
  for (const trip of trips) {
    const key = trip.tripDate.slice(0, 7);
    let group = groups[groups.length - 1];
    if (!group || group.key !== key) {
      group = { key, label: monthLabel(key), totalKm: 0, trips: [] };
      groups.push(group);
    }
    group.trips.push(trip);
    group.totalKm += trip.distanceKm;
  }
  return groups;
}

/** The chip text for an active date filter, or null when there is none. */
export function periodLabel(period: PeriodFilter): string | null {
  if (period.kind === "year") return String(period.year);
  if (period.kind === "all" || !isPeriodActive(period)) return null;
  if (period.from && period.to) {
    return `${formatDate(period.from)}–${formatDate(period.to)}`;
  }
  return period.from
    ? `${formatDate(period.from)} alkaen`
    : `${formatDate(period.to)} asti`;
}

/** `1` -> `"1 ajo"`, `38` -> `"38 ajoa"`. */
export function formatTripCount(count: number): string {
  return `${formatNumber(count)} ${count === 1 ? "ajo" : "ajoa"}`;
}
