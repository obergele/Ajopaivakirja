import PrivatePeriodForm from "@/components/PrivatePeriodForm";
import { currentOdometer, lastTripDate } from "@/lib/queries";
import { addDays, formatNumber, todayInHelsinki } from "@/lib/time";

export const dynamic = "force-dynamic";

type Props = {
  searchParams: Promise<{ paivia?: string; km?: string }>;
};

export default async function PrivateDrivesPage({ searchParams }: Props) {
  const params = await searchParams;
  const [odometer, lastDate] = await Promise.all([
    currentOdometer(),
    lastTripDate(),
  ]);

  const today = todayInHelsinki();

  // The period picks up where the record leaves off: the day after the last
  // logged trip. Never later than today, and just today when nothing is logged.
  const dayAfterLast = lastDate ? addDays(lastDate, 1) : today;
  const defaultStartDate = dayAfterLast > today ? today : dayAfterLast;

  const savedDays = Number(params.paivia);
  const savedKm = Number(params.km);
  const showBanner =
    Number.isInteger(savedDays) && savedDays > 0 && Number.isFinite(savedKm);

  return (
    <main className="sivu">
      {showBanner && (
        <p
          role="status"
          className="mb-5 rounded-lg border border-viitta/25 bg-viitta/5 px-3 py-3 text-sm text-viitta"
        >
          {savedDays} päivää tallennettu, yhteensä {formatNumber(savedKm)} km.
        </p>
      )}

      <h1 className="text-2xl font-semibold tracking-tight">
        Kirjaa yksityisajoja
      </h1>
      <p className="mt-2 text-[15px] text-hiljainen">
        Lomille ja viikonlopuille. Anna jakson viimeinen päivä ja mittarilukema
        sinä päivänä — kilometrit kirjautuvat koko jaksolle.
      </p>
      <p className="luku mt-4 text-sm text-hiljainen">
        Mittarilukema nyt {formatNumber(odometer)} km
      </p>

      {/* Keyed on the reading so a save remounts the form clean. */}
      <PrivatePeriodForm
        key={odometer}
        odometer={odometer}
        defaultStartDate={defaultStartDate}
        today={today}
      />
    </main>
  );
}
