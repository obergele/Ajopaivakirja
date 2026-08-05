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
