"use server";

import bcrypt from "bcryptjs";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requirePasswordHash } from "@/lib/env";
import { clearSession, createSession } from "@/lib/session";
import { db } from "@/lib/supabase";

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
