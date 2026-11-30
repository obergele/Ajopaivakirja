# Ajopäiväkirja

**A mobile-first driving logbook for one car and one driver.** Log a trip in a
few seconds after parking, and have the yearly kilometres by purpose ready for
the tax return.

![Next.js 15](https://img.shields.io/badge/Next.js-15-000?logo=nextdotjs)
![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres-3ecf8e?logo=supabase&logoColor=white)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS-4-06b6d4?logo=tailwindcss&logoColor=white)
![Vitest](https://img.shields.io/badge/tests-121_passing-6e9f18?logo=vitest&logoColor=white)
![License: MIT](https://img.shields.io/badge/license-MIT-blue)

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/kirjaa.png" width="200" alt="Logging a trip: odometer card with live distance and duration"><br><sub><b>Kirjaa</b> · log a trip</sub></td>
    <td align="center"><img src="docs/screenshots/yksityisajot.png" width="200" alt="Logging a weekend of private driving as one period"><br><sub><b>Yksityisajot</b> · private periods</sub></td>
    <td align="center"><img src="docs/screenshots/tilastot.png" width="200" alt="Yearly kilometres by purpose"><br><sub><b>Tilastot</b> · yearly stats</sub></td>
    <td align="center"><img src="docs/screenshots/historia.png" width="200" alt="History searched for two words, grouped by month"><br><sub><b>Historia</b> · search & filter</sub></td>
  </tr>
</table>

<sub>Screenshots use generated dummy data.</sub>

The interface is in Finnish because that is who uses it. Code, comments and the
database schema are in English. The Finnish user guide is in
[docs/kayttoohje.md](docs/kayttoohje.md).

## Why

Finnish tax practice expects work driving to be backed by a logbook: the date,
odometer readings, route and purpose of every trip. Spreadsheets are miserable
on a phone in a cold car, and general-purpose apps ask for far more than this
needs. This app does one job, is in daily use, and is built so that mistakes
are hard to make.

## Features

- **A trip in a few taps.** The starting odometer carries over from the previous
  trip, the date and return time are prefilled, and distance and duration update
  as you type.
- **Three purposes:** work trip (*Työajo*), commute (*Työmatka*) and private
  (*Yksityisajo*). Choosing the commute fills in its route, and one tap reverses
  it for the way home.
- **Trips past midnight just work.** Give only a clock time, and a return earlier
  than the departure is read as the next day. The trip counts towards the day it
  began.
- **Private periods, not invented days.** A weekend or a holiday is one entry
  spanning several days. The odometer only knows the distance between two
  readings, so the app never splits it into per-day numbers nobody recorded.
- **Yearly stats** per purpose, plus a tracked count of work trips over six hours
  without a break.
- **History** grouped by month, with search across places, dates (`12.3.2026`,
  `3.2026`), purposes and distances, and filters by purpose and date range.
- **Guard rails.** The odometer must always increase, a trip over 2 000 km needs a
  second tap, and saved entries are immutable.
- **Installable PWA** with Finnish date formatting regardless of the phone's
  locale.

## Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js 15 (App Router), React 19, Server Components and Server Actions |
| Language | TypeScript, Zod for input validation |
| Database | Supabase Postgres: generated columns, SQL functions, row-level security |
| Styling | Tailwind CSS 4, IBM Plex Sans and Mono |
| Auth | Single password (bcrypt), HS256 JWT session via `jose` |
| Time | `date-fns-tz`, everything resolved in `Europe/Helsinki` |
| Tests | Vitest |
| Hosting | Vercel |

## Architecture

```mermaid
flowchart LR
  phone["Phone (PWA)"] -->|HTTPS, session cookie| mw["Next.js middleware<br/>verifies JWT"]
  mw --> rsc["Server Components<br/>(read)"]
  mw --> sa["Server Actions<br/>(write, re-check session)"]
  rsc --> db[("Supabase Postgres<br/>RLS on, zero policies")]
  sa --> db
```

The browser never talks to Supabase and holds no database key. Every read and
write runs on the server with the service-role key, which is only reachable from
[`lib/supabase.ts`](lib/supabase.ts) behind a `server-only` import, so a client
component that tried to import it would fail the build.

## Security model

- **One password, no accounts.** Only a bcrypt hash (cost 12) is stored, in an
  environment variable.
- **Brute-force throttling.** Five failed attempts from one IP within a sliding
  15-minute window block further tries from it. Attempts are recorded in
  Postgres, and a blocked request is refused before the password is checked.
- **Sessions** are signed JWTs in an `httpOnly`, `Secure`, `SameSite=Lax` cookie
  that lasts 90 days.
- **Defence in depth.** Middleware guards every page except the login screen,
  and each Server Action checks the session again itself.
- **Database lockdown.** Row-level security is on for every table with no
  policies, so the public anon key can read nothing. There are no
  `NEXT_PUBLIC_*` variables at all.
- **Not indexed.** Pages are marked `noindex, nofollow` and `robots.txt`
  disallows everything.

## Design decisions

- **The odometer is the source of truth.** `distance_km` is a generated column
  (`odometer_end - odometer_start`), and the current reading is the highest
  saved end reading. Distance is never typed in, so it can never disagree with
  the odometer.
- **Year attribution is explicit.** A trip belongs to its local start date, and
  a private period to the day it ended. Stats and history use the same rule, so
  their totals always agree.
- **Time is handled in one zone.** Timestamps are stored as `timestamptz` and
  resolved in `Europe/Helsinki`. The tests cover trips across both DST
  changeovers.
- **History filters in the browser.** A year is a few hundred rows, so it loads
  once and search never waits on the network. Reads are paged, because Supabase
  silently truncates responses at its row cap.
- **Configuration over hard-coding.** Personal details such as the commute route
  come from environment variables, not the source.
- **Known limitation.** Because the odometer chains from the highest reading, a
  private period has to be logged before any later trip. Fixing that would need
  a per-day odometer history, which isn't worth it for one driver.

## Project structure

```
app/                 routes: / (log), /yksityisajot, /tilastot, /historia, /kirjaudu
components/          form, odometer, route and history UI
lib/
  actions.ts         Server Actions: login, logTrip, logPrivateDrives
  queries.ts         all database reads
  validation.ts      domain rules and Zod schemas
  time.ts            Helsinki-time arithmetic, midnight and DST handling
  history.ts         search, filtering and month grouping
  session.ts         JWT session cookie
supabase/migrations/ schema, SQL functions, RLS
tests/               Vitest unit tests
```

## Running locally

Requires Node.js 20+ and a Supabase project.

```bash
git clone https://github.com/obergele/Ajopaivakirja.git
cd Ajopaivakirja
npm install
cp .env.example .env.local   # then fill in the values below
npm run dev                  # http://localhost:3000
```

Run the SQL files in [`supabase/migrations/`](supabase/migrations/) in order in
the Supabase SQL editor.

| Variable | Purpose |
|---|---|
| `SUPABASE_URL` | Supabase → Project Settings → API |
| `SUPABASE_SERVICE_ROLE_KEY` | `service_role` key from the same page; server-only, bypasses RLS |
| `APP_PASSWORD_HASH` | bcrypt hash (cost 12) of the app password; see `.env.example` |
| `SESSION_SECRET` | random secret for signing the session |
| `COMMUTE_ORIGIN`, `COMMUTE_DESTINATION` | optional commute route for the Työmatka shortcut |

In `.env.local`, escape every `$` in the bcrypt hash as `\$`, because Next's
dotenv expansion would otherwise silently truncate it. The app checks the hash's
shape on login and says so, instead of just reporting a wrong password.

## Tests

```bash
npm test         # 121 unit tests
npm run build    # type-check and production build
```

The tests cover the tricky parts: trips across midnight and DST, the odometer and
route validation rules, private-period day counting, history search and
filtering, and paged reads.

## License

[MIT](LICENSE)
