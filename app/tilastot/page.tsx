import Link from "next/link";
import { logout } from "@/lib/actions";
import {
  currentOdometer,
  longTripsWithoutBreak,
  recentTrips,
  yearStats,
  yearsWithData,
} from "@/lib/queries";
import {
  formatDayMonth,
  formatDayRange,
  formatNumber,
  yearInHelsinki,
} from "@/lib/time";
import { PURPOSE_LABELS, PURPOSES, type Purpose } from "@/lib/validation";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<{ vuosi?: string }>;
};

export default async function StatsPage({ searchParams }: Props) {
  const params = await searchParams;
  const thisYear = yearInHelsinki();

  const requested = Number(params.vuosi);
  const year = Number.isInteger(requested) ? requested : thisYear;

  const [odometer, stats, longTrips, trips, years] = await Promise.all([
    currentOdometer(),
    yearStats(year),
    longTripsWithoutBreak(year),
    recentTrips(10),
    yearsWithData(),
  ]);

  const byPurpose = new Map(stats.map((row) => [row.purpose, row]));
  const cards = PURPOSES.map((purpose) => ({
    purpose,
    totalKm: byPurpose.get(purpose)?.totalKm ?? 0,
    tripCount: byPurpose.get(purpose)?.tripCount ?? 0,
  })).sort((a, b) => b.totalKm - a.totalKm);

  const totalKm = cards.reduce((sum, card) => sum + card.totalKm, 0);
  const hasEntries = trips.length > 0;

  return (
    <main className="sivu">
      <h1 className="text-2xl font-semibold tracking-tight">Tilastot {year}</h1>

      {years.length > 1 && (
        <nav aria-label="Vuosi" className="mt-3 flex flex-wrap gap-2">
          {years.map((option) => (
            <Link
              key={option}
              href={option === thisYear ? "/tilastot" : `/tilastot?vuosi=${option}`}
              aria-current={option === year ? "page" : undefined}
              className={`luku h-9 rounded-full border px-3 text-sm leading-9 ${
                option === year
                  ? "border-viitta bg-viitta text-paperi"
                  : "border-muste/15 bg-paperi text-muste"
              }`}
            >
              {option}
            </Link>
          ))}
        </nav>
      )}

      <p className="luku mt-5 text-sm text-hiljainen">
        Mittarilukema {formatNumber(odometer)} km
      </p>

      {!hasEntries ? (
        <p className="mt-6 text-[15px]">
          Ei vielä kirjauksia.{" "}
          <Link href="/" className="text-viitta underline underline-offset-2">
            Aloita kirjaamalla ensimmäinen ajo.
          </Link>
        </p>
      ) : (
        <>
          <ul className="mt-4 space-y-2">
            {cards.map((card) => (
              <li
                key={card.purpose}
                className="rounded-xl border border-muste/10 bg-paperi px-4 py-3"
              >
                <p className="text-sm text-hiljainen">
                  {PURPOSE_LABELS[card.purpose as Purpose]}
                </p>
                <p className="luku mt-1 text-2xl">
                  {formatNumber(card.totalKm)} km
                </p>
                <p className="luku mt-0.5 text-sm text-hiljainen">
                  {card.tripCount} ajoa
                </p>
              </li>
            ))}
          </ul>

          <p className="luku mt-3 text-right text-[15px] font-medium">
            Yhteensä {formatNumber(totalKm)} km
          </p>

          {/* The watch item: the reason this app records a break at all. */}
          <section
            className={`mt-6 rounded-xl border-l-4 bg-paperi px-4 py-4 ${
              longTrips > 0
                ? "border-l-varoitus border border-varoitus/25"
                : "border-l-muste/20 border border-muste/10"
            }`}
          >
            <h2 className="text-sm font-medium">
              Yli 6 h työajoja ilman käyntiä kotona tai vastaanotolla
            </h2>
            <p
              className={`luku mt-2 text-4xl ${
                longTrips > 0 ? "text-varoitus" : ""
              }`}
            >
              {longTrips}
            </p>
            <p className="mt-1 text-sm text-hiljainen">
              {year === thisYear ? "kuluvana vuonna" : `vuonna ${year}`}
            </p>
          </section>

          <h2 className="mt-8 text-sm font-medium text-hiljainen">
            Viimeisimmät ajot
          </h2>
          <ul className="mt-2 divide-y divide-muste/10">
            {trips.map((trip) => (
              <li key={trip.id} className="py-2.5 text-[15px]">
                <span className="luku">
                  {trip.periodStartDate
                    ? formatDayRange(trip.periodStartDate, trip.tripDate)
                    : formatDayMonth(trip.tripDate)}
                </span>
                {" · "}
                {PURPOSE_LABELS[trip.purpose]}
                {" · "}
                <span className="luku">
                  {formatNumber(trip.distanceKm)} km
                </span>
                {trip.routeText ? ` · ${trip.routeText}` : ""}
              </li>
            ))}
          </ul>
        </>
      )}

      {/* The only way out of the session, kept off the logging screens. */}
      <form action={logout} className="mt-10">
        <button
          type="submit"
          className="h-12 text-[15px] text-hiljainen underline underline-offset-2"
        >
          Kirjaudu ulos
        </button>
      </form>
    </main>
  );
}
