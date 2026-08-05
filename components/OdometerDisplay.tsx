"use client";

import { useEffect, useRef, useState } from "react";
import { formatNumber } from "@/lib/time";

/**
 * Counts up to `target` over a short beat. The one bit of motion in the app, so
 * it stays under 400ms and is skipped outright under prefers-reduced-motion.
 */
function useCountUp(target: number | null): number {
  const [shown, setShown] = useState(0);
  const shownRef = useRef(0);

  useEffect(() => {
    if (target === null) {
      shownRef.current = 0;
      setShown(0);
      return;
    }

    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reduced) {
      shownRef.current = target;
      setShown(target);
      return;
    }

    const from = shownRef.current;
    const delta = target - from;
    if (delta === 0) return;

    const DURATION = 350;
    const startedAt = performance.now();
    let frame = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / DURATION);
      const eased = 1 - Math.pow(1 - progress, 3);
      const value = Math.round(from + delta * eased);
      shownRef.current = value;
      setShown(value);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target]);

  return shown;
}

type Props = {
  odometerStart: number | null;
  onOdometerStartChange: (raw: string) => void;
  startUnlocked: boolean;
  onUnlockStart: () => void;
  odometerEnd: string;
  onOdometerEndChange: (raw: string) => void;
  distanceKm: number | null;
  startError?: string;
  endError?: string;
};

const DIGITS = "luku text-[2rem] leading-none tracking-[0.06em]";

export default function OdometerDisplay({
  odometerStart,
  onOdometerStartChange,
  startUnlocked,
  onUnlockStart,
  odometerEnd,
  onOdometerEndChange,
  distanceKm,
  startError,
  endError,
}: Props) {
  const counted = useCountUp(distanceKm);

  return (
    <div>
      <div className="flex overflow-hidden rounded-xl bg-muste text-paperi shadow-[inset_0_2px_8px_rgba(0,0,0,0.5)]">
        {/* Start reading: prefilled from the previous trip, locked behind a
            deliberate tap so it cannot be changed by a stray touch.
            Its label and digits mirror the end side exactly, so the two
            readings line up; Muokkaa hangs below rather than beside. */}
        <div className="flex-1 px-4 py-3">
          <span className="block text-xs uppercase tracking-wider text-paperi/55">
            Alussa
          </span>

          {startUnlocked ? (
            <input
              aria-label="Mittarilukema matkan alussa"
              value={odometerStart ?? ""}
              onChange={(e) => onOdometerStartChange(e.target.value)}
              inputMode="numeric"
              pattern="[0-9]*"
              autoFocus
              className={`${DIGITS} mt-2 w-full bg-transparent text-paperi outline-none`}
            />
          ) : (
            <>
              <p className={`${DIGITS} mt-2`}>
                {odometerStart === null ? "—" : formatNumber(odometerStart)}
              </p>
              <button
                type="button"
                onClick={onUnlockStart}
                className="mt-2 -mb-1 py-1 text-[11px] font-medium text-paperi/60 underline underline-offset-2"
              >
                Muokkaa
              </button>
            </>
          )}
        </div>

        <div aria-hidden className="w-px bg-paperi/20" />

        {/* End reading: the one real input on this block. */}
        <div className="flex-1 px-4 py-3">
          <label
            htmlFor="odometer-end"
            className="block text-xs uppercase tracking-wider text-paperi/55"
          >
            Lopussa
          </label>
          <input
            id="odometer-end"
            value={odometerEnd}
            onChange={(e) => onOdometerEndChange(e.target.value)}
            inputMode="numeric"
            pattern="[0-9]*"
            placeholder="—"
            aria-invalid={endError ? true : undefined}
            className={`${DIGITS} mt-2 w-full bg-transparent text-paperi outline-none placeholder:text-paperi/30`}
          />
        </div>
      </div>

      {distanceKm !== null && distanceKm > 0 && (
        <p className="luku mt-2 text-center text-sm text-viitta">
          +{formatNumber(counted)} km
        </p>
      )}

      {startError && (
        <p role="alert" className="mt-2 text-sm text-varoitus">
          {startError}
        </p>
      )}
      {endError && (
        <p role="alert" className="mt-2 text-sm text-varoitus">
          {endError}
        </p>
      )}
    </div>
  );
}
