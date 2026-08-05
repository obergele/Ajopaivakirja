"use client";

import { useEffect, useState, useTransition } from "react";
import Field, { INPUT_CLASS } from "@/components/Field";
import OdometerDisplay from "@/components/OdometerDisplay";
import PurposeSelector from "@/components/PurposeSelector";
import RouteSelector from "@/components/RouteSelector";
import { logTrip } from "@/lib/actions";
import {
  clockInHelsinki,
  formatDuration,
  formatNumber,
  tripInterval,
} from "@/lib/time";
import type { Errors, Purpose } from "@/lib/validation";

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Työmatka is the same commute nearly every time, so it starts filled in. */
const COMMUTE_ORIGIN = "Koti";
const COMMUTE_DESTINATION = "Työpaikka";

/** Odometer fields accept digits only; anything else is a typo, not an intent. */
function toNumber(raw: string): number | null {
  const digits = raw.replace(/\D/g, "");
  return digits === "" ? null : Number(digits);
}

type Props = {
  odometer: number;
  places: string[];
  suggestedOrigin: string;
  today: string;
  now: string;
};

export default function TripForm({
  odometer,
  places,
  suggestedOrigin,
  today,
  now,
}: Props) {
  const [tripDate, setTripDate] = useState(today);
  const [departureTime, setDepartureTime] = useState("");
  const [returnTime, setReturnTime] = useState(now);
  const [returnTimeEdited, setReturnTimeEdited] = useState(false);
  const [odometerStartRaw, setOdometerStartRaw] = useState(String(odometer));
  const [startUnlocked, setStartUnlocked] = useState(false);
  const [odometerEndRaw, setOdometerEndRaw] = useState("");
  const [purpose, setPurpose] = useState<Purpose | null>(null);
  const [origin, setOrigin] = useState(suggestedOrigin);
  const [route, setRoute] = useState<string[]>([""]);
  const [routeEdited, setRouteEdited] = useState(false);
  const [breakAnswer, setBreakAnswer] = useState<boolean | null>(null);
  const [longDistanceConfirmed, setLongDistanceConfirmed] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [pending, startTransition] = useTransition();

  /**
   * The prefilled return time is the clock at page load, which goes stale in a
   * form left open on a phone through a whole trip. Re-read it whenever the app
   * comes back to the foreground — but never over a time the user typed.
   */
  useEffect(() => {
    if (returnTimeEdited) return;
    const refresh = () => {
      if (document.visibilityState === "visible") {
        setReturnTime(clockInHelsinki());
      }
    };
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [returnTimeEdited]);

  const odometerStart = toNumber(odometerStartRaw);
  const odometerEnd = toNumber(odometerEndRaw);
  const distanceKm =
    odometerStart !== null && odometerEnd !== null && odometerEnd > odometerStart
      ? odometerEnd - odometerStart
      : null;

  const interval =
    CLOCK.test(departureTime) && CLOCK.test(returnTime)
      ? tripInterval(tripDate, departureTime, returnTime)
      : null;

  const readout = [
    distanceKm !== null ? `Matka ${formatNumber(distanceKm)} km` : null,
    interval ? `Kesto ${formatDuration(interval.durationMin)}` : null,
  ].filter(Boolean);

  /** A changed reading invalidates any long-distance confirmation already given. */
  function changeOdometer(setter: (raw: string) => void, raw: string) {
    setter(raw);
    setLongDistanceConfirmed(false);
  }

  function changePurpose(next: Purpose) {
    const previous = purpose;
    setPurpose(next);

    // The break question belongs to Työajo alone; drop the answer otherwise so
    // a stale value can never be saved.
    if (next !== "T") setBreakAnswer(null);

    // Fill in the commute on Työmatka, and put the suggestion back on the way
    // out — but never over anything the user has typed themselves.
    if (routeEdited) return;
    if (next === "M" && previous !== "M") {
      setOrigin(COMMUTE_ORIGIN);
      setRoute([COMMUTE_DESTINATION]);
    } else if (previous === "M" && next !== "M") {
      setOrigin(suggestedOrigin);
      setRoute([""]);
    }
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const payload = {
      tripDate,
      departureTime,
      returnTime,
      odometerStart,
      odometerEnd,
      purpose,
      origin,
      route,
      breakAtHomeOrPractice: purpose === "T" ? breakAnswer : null,
      longDistanceConfirmed,
    };

    startTransition(async () => {
      const result = await logTrip(payload);
      // Success redirects, so anything returned here is a failure.
      if (!result.ok) {
        setErrors(result.errors);
        // Arm the second tap rather than making the user re-enter anything.
        if (result.errors.distance) setLongDistanceConfirmed(true);
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-6">
      {errors.form && (
        <p role="alert" className="text-sm text-varoitus">
          {errors.form}
        </p>
      )}

      <Field label="Päivämäärä" htmlFor="trip-date" error={errors.tripDate}>
        <input
          id="trip-date"
          type="date"
          value={tripDate}
          onChange={(e) => setTripDate(e.target.value)}
          className={INPUT_CLASS}
        />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field
          label="Lähtöaika"
          htmlFor="departure-time"
          hint="Milloin lähdit?"
          error={errors.departureTime}
        >
          <input
            id="departure-time"
            type="time"
            value={departureTime}
            onChange={(e) => setDepartureTime(e.target.value)}
            className={INPUT_CLASS}
          />
        </Field>

        <Field
          label="Paluuaika"
          htmlFor="return-time"
          error={errors.returnTime}
        >
          <input
            id="return-time"
            type="time"
            value={returnTime}
            onChange={(e) => {
              setReturnTime(e.target.value);
              setReturnTimeEdited(true);
            }}
            className={INPUT_CLASS}
          />
        </Field>
      </div>

      {interval?.endsNextDay && (
        <p className="-mt-3 text-sm text-hiljainen">
          Päättyi seuraavana päivänä.
        </p>
      )}

      <div>
        <span className="block text-sm font-medium">Mittarilukema</span>
        <div className="mt-2">
          <OdometerDisplay
            odometerStart={odometerStart}
            onOdometerStartChange={(raw) =>
              changeOdometer(setOdometerStartRaw, raw)
            }
            startUnlocked={startUnlocked}
            onUnlockStart={() => setStartUnlocked(true)}
            odometerEnd={odometerEndRaw}
            onOdometerEndChange={(raw) =>
              changeOdometer(setOdometerEndRaw, raw)
            }
            distanceKm={distanceKm}
            startError={errors.odometerStart}
            endError={errors.odometerEnd}
          />
        </div>
        {readout.length > 0 && (
          <p className="luku mt-2 text-sm text-hiljainen">
            {readout.join(" · ")}
          </p>
        )}
      </div>

      <Field label="Matkan tarkoitus" error={errors.purpose}>
        <PurposeSelector value={purpose} onChange={changePurpose} />
      </Field>

      <RouteSelector
        origin={origin}
        onOriginChange={(value) => {
          setOrigin(value);
          setRouteEdited(true);
        }}
        route={route}
        onRouteChange={(value) => {
          setRoute(value);
          setRouteEdited(true);
        }}
        places={places}
        error={errors.route}
      />

      {purpose === "T" && (
        <fieldset>
          <legend className="text-sm font-medium">
            Kävitkö matkan aikana kotona tai vastaanotolla?
          </legend>
          <div className="mt-2 flex gap-2">
            {[
              { label: "Kyllä", value: true },
              { label: "En", value: false },
            ].map(({ label, value }) => (
              <button
                key={label}
                type="button"
                role="radio"
                aria-checked={breakAnswer === value}
                onClick={() => setBreakAnswer(value)}
                className={`h-12 flex-1 rounded-lg border text-[15px] font-medium ${
                  breakAnswer === value
                    ? "border-viitta bg-viitta text-paperi"
                    : "border-muste/15 bg-paperi text-muste"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {errors.break && (
            <p role="alert" className="mt-2 text-sm text-varoitus">
              {errors.break}
            </p>
          )}
        </fieldset>
      )}

      {errors.distance && (
        <p role="alert" className="text-sm text-varoitus">
          {errors.distance}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className={`h-12 w-full rounded-lg text-base font-medium text-paperi disabled:opacity-60 ${
          longDistanceConfirmed ? "bg-varoitus" : "bg-viitta"
        }`}
      >
        {pending ? "Tallennetaan…" : "Tallenna ajo"}
      </button>
    </form>
  );
}
