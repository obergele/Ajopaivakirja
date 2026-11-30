import { cleanName, type Commute } from "@/lib/validation";

/**
 * Reads required server-side configuration, failing loudly rather than letting
 * a missing or mangled value turn into a silent misbehaviour at request time.
 */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Ympäristömuuttuja ${name} puuttuu. Lisää se .env.local-tiedostoon tai Vercelin asetuksiin.`,
    );
  }
  return value;
}

/**
 * The Työmatka shortcut's route. Where someone commutes to is personal, so it
 * lives in the environment rather than the code. Without COMMUTE_DESTINATION
 * the shortcut is simply off; the start point defaults to "Koti".
 */
export function commuteRoute(): Commute {
  const destination = cleanName(process.env.COMMUTE_DESTINATION ?? "");
  if (!destination) return null;
  const origin = cleanName(process.env.COMMUTE_ORIGIN ?? "") || "Koti";
  return { origin, destination };
}

const BCRYPT_HASH = /^\$2[aby]\$\d{2}\$.{53}$/;

/**
 * A bcrypt hash is full of `$`, and Next runs env files through dotenv-expand,
 * which reads `$12` as a variable reference and quietly truncates the value —
 * quoting does not protect it, only escaping each `$` as `\$` does. That failure
 * looks exactly like a wrong password, so check the shape instead of guessing.
 */
export function requirePasswordHash(): string {
  const hash = requireEnv("APP_PASSWORD_HASH");
  if (!BCRYPT_HASH.test(hash)) {
    throw new Error(
      `APP_PASSWORD_HASH ei ole kelvollinen bcrypt-tiiviste (pituus ${hash.length}, odotettu 60). ` +
        "Tarkista, että jokainen $ on escapattu muotoon \\$ .env.local-tiedostossa.",
    );
  }
  return hash;
}
