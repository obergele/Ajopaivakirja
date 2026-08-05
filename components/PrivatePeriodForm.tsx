"use client";

import { useState, useTransition } from "react";
import Field, { INPUT_CLASS } from "@/components/Field";
import { logPrivateDrives } from "@/lib/actions";
import { formatNumber } from "@/lib/time";
import { countDays, type Errors } from "@/lib/validation";

function toNumber(raw: string): number | null {
  const digits = raw.replace(/\D/g, "");
  return digits === "" ? null : Number(digits);
}

type Props = {
  odometer: number;
  /** Day after the last logged trip, or today when there is nothing yet. */
  defaultStartDate: string;
  today: string;
};

export default function PrivatePeriodForm({
  odometer,
  defaultStartDate,
  today,
}: Props) {
  const [startDate, setStartDate] = useState(defaultStartDate);
  const [endDate, setEndDate] = useState(today);
  const [reading, setReading] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [pending, startTransition] = useTransition();

  const odometerEnd = toNumber(reading);
  const distanceKm =
    odometerEnd !== null && odometerEnd > odometer ? odometerEnd - odometer : null;
  const days =
    startDate !== "" && endDate !== "" && startDate <= endDate
      ? countDays(startDate, endDate)
      : null;

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await logPrivateDrives({
        startDate,
        endDate,
        odometer: odometerEnd,
      });
      if (!result.ok) setErrors(result.errors);
    });
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-5">
      {errors.form && (
        <p role="alert" className="text-sm text-varoitus">
          {errors.form}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3">
        <Field
          label="Jakso alkoi"
          htmlFor="period-start"
          error={errors.startDate}
        >
          <input
            id="period-start"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className={INPUT_CLASS}
          />
        </Field>

        <Field label="Jakso päättyi" htmlFor="period-end" error={errors.endDate}>
          <input
            id="period-end"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className={INPUT_CLASS}
          />
        </Field>
      </div>

      <Field
        label="Mittarilukema jakson lopussa"
        htmlFor="period-odometer"
        error={errors.odometer}
      >
        <input
          id="period-odometer"
          value={reading}
          onChange={(e) => setReading(e.target.value)}
          inputMode="numeric"
          pattern="[0-9]*"
          placeholder={String(odometer)}
          className={`${INPUT_CLASS} luku`}
        />
      </Field>

      <p className="luku text-sm text-hiljainen">
        Yhteensä {days ?? 0} päivää, {formatNumber(distanceKm ?? 0)} km
      </p>

      <button
        type="submit"
        disabled={pending}
        className="h-12 w-full rounded-lg bg-viitta text-base font-medium text-paperi disabled:opacity-60"
      >
        {pending ? "Tallennetaan…" : "Tallenna yksityisajot"}
      </button>
    </form>
  );
}
