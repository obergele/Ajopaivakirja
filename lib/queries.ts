import "server-only";

import { fetchAllPages } from "@/lib/paging";
import { db } from "@/lib/supabase";
import type { Purpose } from "@/lib/validation";

/**
 * Current odometer = the highest end reading on record, or the seed value from
 * `settings` while `trips` is still empty.
 */
export async function currentOdometer(): Promise<number> {
  const { data, error } = await db().rpc("current_odometer");
  if (error) {
    throw new Error(`current_odometer epäonnistui: ${error.message}`);
  }
  return Number(data);
}

/**
 * Autocomplete source, most-used first. Loaded once with the page and filtered
 * client-side — on a phone in a cold car, tapping beats typing.
 */
export async function recentPlaces(): Promise<string[]> {
  const { data, error } = await db()
    .from("places")
    .select("name")
    .order("use_count", { ascending: false })
    .order("last_used_at", { ascending: false })
    .limit(50);

  if (error) throw new Error(`places-haku epäonnistui: ${error.message}`);
  return (data ?? []).map((row) => row.name as string);
}

/**
 * Where the car was last left: the final destination of the most recent logged
 * trip. Only a suggestion for the start point, never inherited automatically.
 */
export async function suggestedOrigin(): Promise<string> {
  const { data, error } = await db()
    .from("trips")
    .select("route")
    .eq("entry_mode", "single")
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(`lähtöpaikkaehdotus epäonnistui: ${error.message}`);

  const route = (data?.route ?? []) as string[];
  return route.length > 0 ? route[route.length - 1] : "";
}

export type PurposeStats = {
  purpose: Purpose;
  totalKm: number;
  tripCount: number;
};

export async function yearStats(year: number): Promise<PurposeStats[]> {
  const { data, error } = await db().rpc("year_stats", { p_year: year });
  if (error) throw new Error(`year_stats epäonnistui: ${error.message}`);

  return (data ?? []).map(
    (row: { purpose: Purpose; total_km: number; trip_count: number }) => ({
      purpose: row.purpose,
      totalKm: Number(row.total_km),
      tripCount: Number(row.trip_count),
    }),
  );
}

/** T trips over 6 h with no break at home or at the practice. */
export async function longTripsWithoutBreak(year: number): Promise<number> {
  const { data, error } = await db().rpc("long_trips_without_break", {
    p_year: year,
  });
  if (error) {
    throw new Error(`long_trips_without_break epäonnistui: ${error.message}`);
  }
  return Number(data);
}

export type TripSummary = {
  id: string;
  tripDate: string;
  /** Set only on bulk private periods; equal to tripDate for a single day. */
  periodStartDate: string | null;
  purpose: Purpose;
  distanceKm: number;
  routeText: string | null;
};

const TRIP_SUMMARY_COLUMNS =
  "id,trip_date,period_start_date,purpose,distance_km,route_text";

function toTripSummary(row: Record<string, unknown>): TripSummary {
  return {
    id: row.id as string,
    tripDate: row.trip_date as string,
    periodStartDate: (row.period_start_date as string | null) ?? null,
    purpose: row.purpose as Purpose,
    distanceKm: Number(row.distance_km),
    routeText: (row.route_text as string | null) ?? null,
  };
}

export async function recentTrips(limit = 10): Promise<TripSummary[]> {
  const { data, error } = await db()
    .from("trips")
    .select(TRIP_SUMMARY_COLUMNS)
    .order("trip_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) throw new Error(`ajohaku epäonnistui: ${error.message}`);

  return (data ?? []).map(toTripSummary);
}

/**
 * The whole logbook, newest first, for Historia. Read in pages because a
 * single response stops at Supabase's row cap; `id` breaks ties so no row can
 * fall between two pages.
 */
export async function allTrips(): Promise<TripSummary[]> {
  return fetchAllPages(async (from, to) => {
    const { data, error } = await db()
      .from("trips")
      .select(TRIP_SUMMARY_COLUMNS)
      .order("trip_date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to);

    if (error) throw new Error(`ajohistorian haku epäonnistui: ${error.message}`);
    return (data ?? []).map(toTripSummary);
  });
}

/**
 * Last day already accounted for. A new private period starts the day after,
 * which is the default the form offers.
 */
export async function lastTripDate(): Promise<string | null> {
  const { data, error } = await db()
    .from("trips")
    .select("trip_date")
    .order("trip_date", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(`viimeisin ajopäivä epäonnistui: ${error.message}`);
  return (data?.trip_date as string | undefined) ?? null;
}

/**
 * Years the selector offers, newest first. Derived from the first and last trip
 * rather than a distinct scan; a year with no driving at all would show up
 * empty, which is honest enough and costs two tiny queries instead of a table.
 */
export async function yearsWithData(): Promise<number[]> {
  const [earliest, latest] = await Promise.all([
    db()
      .from("trips")
      .select("trip_date")
      .order("trip_date", { ascending: true })
      .limit(1)
      .maybeSingle(),
    db()
      .from("trips")
      .select("trip_date")
      .order("trip_date", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (!earliest.data || !latest.data) return [];

  const from = Number((earliest.data.trip_date as string).slice(0, 4));
  const to = Number((latest.data.trip_date as string).slice(0, 4));

  const years: number[] = [];
  for (let year = to; year >= from; year--) years.push(year);
  return years;
}
