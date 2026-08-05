import "server-only";

import { db } from "@/lib/supabase";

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
