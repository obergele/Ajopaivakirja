import Link from "next/link";
import HistoryBrowser from "@/components/HistoryBrowser";
import { allTrips, yearsWithData } from "@/lib/queries";
import { todayInHelsinki } from "@/lib/time";

export const dynamic = "force-dynamic";

export default async function HistoryPage() {
  const [trips, years] = await Promise.all([allTrips(), yearsWithData()]);

  return (
    <main className="sivu">
      <h1 className="text-2xl font-semibold tracking-tight">Historia</h1>

      {trips.length === 0 ? (
        <p className="mt-6 text-[15px]">
          Ei vielä kirjauksia.{" "}
          <Link href="/" className="text-viitta underline underline-offset-2">
            Aloita kirjaamalla ensimmäinen ajo.
          </Link>
        </p>
      ) : (
        <HistoryBrowser
          trips={trips}
          years={years}
          today={todayInHelsinki()}
        />
      )}
    </main>
  );
}
