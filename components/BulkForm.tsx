"use client";

import { useState, useTransition } from "react";
import { INPUT_CLASS } from "@/components/Field";
import { logPrivateDrives } from "@/lib/actions";
import { formatNumber, todayInHelsinki } from "@/lib/time";
import type { Errors } from "@/lib/validation";

type Row = { date: string; odometer: string };

function toNumber(raw: string): number | null {
  const digits = raw.replace(/\D/g, "");
  return digits === "" ? null : Number(digits);
}

type Props = {
  odometer: number;
  today: string;
};

export default function BulkForm({ odometer, today }: Props) {
  const [rows, setRows] = useState<Row[]>([{ date: today, odometer: "" }]);
  const [errors, setErrors] = useState<Errors>({});
  const [pending, startTransition] = useTransition();

  function setRow(index: number, patch: Partial<Row>) {
    setRows(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  }

  /**
   * Running total, chained the same way the server will: sorted by date, each
   * day starting where the previous one ended. Only counts the leading run of
   * valid rows, so a half-typed reading does not make the total jump around.
   */
  const readings = rows
    .map((row) => ({ date: row.date, value: toNumber(row.odometer) }))
    .filter((row) => row.value !== null && row.date !== "")
    .sort((a, b) => (a.date < b.date ? -1 : 1));

  let previous = odometer;
  let days = 0;
  let totalKm = 0;
  for (const reading of readings) {
    if (reading.value! <= previous) break;
    totalKm += reading.value! - previous;
    previous = reading.value!;
    days += 1;
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const payload = {
      rows: rows.map((row) => ({
        date: row.date,
        odometer: toNumber(row.odometer),
      })),
    };
    startTransition(async () => {
      const result = await logPrivateDrives(payload);
      if (!result.ok) setErrors(result.errors);
    });
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6">
      {errors.form && (
        <p role="alert" className="mb-4 text-sm text-varoitus">
          {errors.form}
        </p>
      )}

      <ul className="space-y-3">
        {rows.map((row, index) => {
          const dateError = errors[`rows.${index}.date`];
          const odometerError = errors[`rows.${index}.odometer`];
          return (
            <li key={index}>
              <div className="flex gap-2">
                <input
                  type="date"
                  value={row.date}
                  onChange={(e) => setRow(index, { date: e.target.value })}
                  aria-label={`Päivämäärä, rivi ${index + 1}`}
                  className={INPUT_CLASS}
                />
                <input
                  value={row.odometer}
                  onChange={(e) => setRow(index, { odometer: e.target.value })}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  placeholder="Mittarilukema"
                  aria-label={`Mittarilukema, rivi ${index + 1}`}
                  className={`${INPUT_CLASS} luku`}
                />
                {rows.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setRows(rows.filter((_, i) => i !== index))
                    }
                    aria-label={`Poista rivi ${index + 1}`}
                    className="h-12 w-12 shrink-0 rounded-lg border border-muste/15 bg-paperi text-lg text-hiljainen"
                  >
                    ✕
                  </button>
                )}
              </div>
              {(dateError || odometerError) && (
                <p role="alert" className="mt-1.5 text-sm text-varoitus">
                  {dateError ?? odometerError}
                </p>
              )}
            </li>
          );
        })}
      </ul>

      <button
        type="button"
        onClick={() =>
          setRows([...rows, { date: todayInHelsinki(), odometer: "" }])
        }
        className="mt-3 h-12 text-[15px] font-medium text-viitta"
      >
        + Lisää päivä
      </button>

      <p className="luku mt-4 text-sm text-hiljainen">
        Yhteensä {days} päivää, {formatNumber(totalKm)} km
      </p>

      <button
        type="submit"
        disabled={pending}
        className="mt-4 h-12 w-full rounded-lg bg-viitta text-base font-medium text-paperi disabled:opacity-60"
      >
        {pending ? "Tallennetaan…" : "Tallenna yksityisajot"}
      </button>
    </form>
  );
}
