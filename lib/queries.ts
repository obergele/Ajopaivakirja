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
