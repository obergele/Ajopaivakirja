import { cookies } from "next/headers";
import { jwtVerify, SignJWT } from "jose";
import { requireEnv } from "@/lib/env";

export const SESSION_COOKIE = "ajopaivakirja_istunto";

const MAX_AGE_DAYS = 90;
const MAX_AGE_SECONDS = MAX_AGE_DAYS * 24 * 60 * 60;

function secretKey(): Uint8Array {
  return new TextEncoder().encode(requireEnv("SESSION_SECRET"));
}

/**
 * There is one user and no account, so the token carries no claims beyond its
 * own validity — holding a correctly signed, unexpired token *is* the identity.
 */
export async function createSession(): Promise<void> {
  const token = await new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE_DAYS}d`)
    .sign(secretKey());

  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    // Secure cookies are not sent over plain http, which would make the app
    // impossible to sign into on a local dev server.
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function clearSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

/** Verifies a raw token. Usable from middleware, which has no cookie jar. */
export async function verifySessionToken(
  token: string | undefined,
): Promise<boolean> {
  if (!token) return false;
  try {
    await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    return true;
  } catch {
    return false;
  }
}

/**
 * Re-checks the session from inside a Server Action or page. Middleware is
 * defence in depth, not the only lock.
 */
export async function hasSession(): Promise<boolean> {
  const jar = await cookies();
  return verifySessionToken(jar.get(SESSION_COOKIE)?.value);
}

/** Throws if the caller is not signed in. Every action starts with this. */
export async function requireSession(): Promise<void> {
  if (!(await hasSession())) {
    throw new Error("Ei istuntoa.");
  }
}
