import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { requireEnv } from "@/lib/env";

/**
 * The service role key bypasses RLS, and every table has RLS on with zero
 * policies — so this client is the only thing in the system that can read or
 * write anything. It must never reach the browser, which is what the
 * `server-only` import above enforces at build time.
 *
 * Created lazily so a missing env var surfaces on the first request rather than
 * crashing module evaluation during `next build`.
 */
let client: SupabaseClient | null = null;

export function db(): SupabaseClient {
  if (client) return client;
  client = createClient(
    requireEnv("SUPABASE_URL"),
    requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  return client;
}
