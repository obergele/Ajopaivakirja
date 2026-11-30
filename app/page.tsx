import TripForm from "@/components/TripForm";
import { commuteRoute } from "@/lib/env";
import { currentOdometer, recentPlaces, suggestedOrigin } from "@/lib/queries";
import { clockInHelsinki, formatNumber, todayInHelsinki } from "@/lib/time";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<{ tallennettu?: string; mittari?: string }>;
};

export default async function LogTripPage({ searchParams }: Props) {
  const params = await searchParams;
  const [odometer, places, origin] = await Promise.all([
    currentOdometer(),
    recentPlaces(),
    suggestedOrigin(),
  ]);

  const savedKm = Number(params.tallennettu);
  const savedOdometer = Number(params.mittari);
  const showBanner =
    Number.isFinite(savedKm) &&
    savedKm > 0 &&
    Number.isFinite(savedOdometer) &&
    savedOdometer > 0;

  return (
    <main className="sivu">
      {showBanner && (
        <p
          role="status"
          className="mb-5 rounded-lg border border-viitta/25 bg-viitta/5 px-3 py-3 text-sm text-viitta"
        >
          Ajo tallennettu. {formatNumber(savedKm)} km, mittarilukema nyt{" "}
          {formatNumber(savedOdometer)} km.
        </p>
      )}

      <h1 className="text-2xl font-semibold tracking-tight">
        Kirjaa kilometrit
      </h1>

      {/* Keyed on the odometer so a save remounts the form clean: the reading
          always increases, so the key always changes. */}
      <TripForm
        key={odometer}
        odometer={odometer}
        places={places}
        suggestedOrigin={origin}
        commute={commuteRoute()}
        today={todayInHelsinki()}
        now={clockInHelsinki()}
      />
    </main>
  );
}
