"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requirePasswordHash } from "@/lib/env";
import { clearSession, createSession, requireSession } from "@/lib/session";
import { db } from "@/lib/supabase";
import { tripInterval } from "@/lib/time";
import { validateBulk, validateTrip, type Errors } from "@/lib/validation";
import { currentOdometer } from "@/lib/queries";

const MAX_FAILURES = 5;
const WINDOW_MINUTES = 15;

export type LoginState = { error?: string };

async function clientIp(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return h.get("x-real-ip") ?? "tuntematon";
}

export async function login(
  _previous: LoginState,
  formData: FormData,
): Promise<LoginState> {
  const password = String(formData.get("password") ?? "");
  const ip = await clientIp();

  const since = new Date(Date.now() - WINDOW_MINUTES * 60_000).toISOString();
  const { count } = await db()
    .from("login_attempts")
    .select("id", { count: "exact", head: true })
    .eq("ip", ip)
    .eq("succeeded", false)
    .gte("created_at", since);

  // Refuse before touching the password at all, so throttling cannot be probed.
  if ((count ?? 0) >= MAX_FAILURES) {
    return {
      error: "Liian monta yritystä. Yritä uudelleen 15 minuutin kuluttua.",
    };
  }

  const succeeded = await bcrypt.compare(password, requirePasswordHash());
  await db().from("login_attempts").insert({ ip, succeeded });

  if (!succeeded) return { error: "Väärä salasana." };

  await createSession();
  // Outside any try/catch: redirect() signals by throwing.
  redirect("/");
}

export async function logout(): Promise<void> {
  await clearSession();
  redirect("/kirjaudu");
}

/** Failed actions hand back field-keyed Finnish messages; success redirects. */
export type SaveResult = { ok: false; errors: Errors };

export async function logTrip(input: unknown): Promise<SaveResult> {
  await requireSession();

  const validated = validateTrip(input);
  if (!validated.ok) return { ok: false, errors: validated.errors };

  const trip = validated.value;
  const interval = tripInterval(
    trip.tripDate,
    trip.departureTime,
    trip.returnTime,
  );

  const { error } = await db().from("trips").insert({
    trip_date: trip.tripDate,
    odometer_start: trip.odometerStart,
    odometer_end: trip.odometerEnd,
    started_at: interval.startedAt.toISOString(),
    ended_at: interval.endedAt.toISOString(),
    purpose: trip.purpose,
    route: trip.route,
    origin: trip.origin,
    route_text: trip.routeText,
    break_at_home_or_practice: trip.breakAtHomeOrPractice,
    entry_mode: "single",
  });

  if (error) {
    return { ok: false, errors: { form: `Tallennus epäonnistui: ${error.message}` } };
  }

  // Every name the trip used, start point included, feeds the autocomplete.
  // The trip itself is already saved, so a failure here must not fail the save
  // or ask the user to re-enter anything — it only costs a suggestion.
  const names = [trip.origin, ...trip.route].filter(
    (name): name is string => Boolean(name),
  );
  if (names.length > 0) {
    const { error: placesError } = await db().rpc("record_places", {
      p_names: names,
    });
    if (placesError) {
      console.error("record_places epäonnistui:", placesError.message);
    }
  }

  revalidatePath("/");
  revalidatePath("/tilastot");

  // Outside any try/catch: redirect() signals by throwing. The confirmation
  // travels in the URL so the page re-renders with a fresh odometer and an
  // empty form rather than reusing the just-submitted state.
  redirect(
    `/?tallennettu=${trip.distanceKm}&mittari=${trip.odometerEnd}`,
  );
}

export async function logPrivateDrives(input: unknown): Promise<SaveResult> {
  await requireSession();

  // Chained server-side off the authoritative reading, never off whatever the
  // client believed the odometer was when the page was rendered.
  const odometer = await currentOdometer();
  const validated = validateBulk(input, odometer);
  if (!validated.ok) return { ok: false, errors: validated.errors };

  const rows = validated.value;

  // One call, so a partial batch can never land.
  const { error } = await db().from("trips").insert(
    rows.map((row) => ({
      trip_date: row.tripDate,
      odometer_start: row.odometerStart,
      odometer_end: row.odometerEnd,
      started_at: null,
      ended_at: null,
      purpose: "Y",
      route: [],
      origin: null,
      route_text: null,
      break_at_home_or_practice: false,
      entry_mode: "bulk",
    })),
  );

  if (error) {
    return { ok: false, errors: { form: `Tallennus epäonnistui: ${error.message}` } };
  }

  revalidatePath("/");
  revalidatePath("/yksityisajot");
  revalidatePath("/tilastot");

  const totalKm = rows.reduce(
    (sum, row) => sum + (row.odometerEnd - row.odometerStart),
    0,
  );
  redirect(`/yksityisajot?paivia=${rows.length}&km=${totalKm}`);
}
