"use client";

import { useState } from "react";
import { INPUT_CLASS } from "@/components/Field";
import { reverseRoute } from "@/lib/validation";

type Focus = { kind: "origin" } | { kind: "route"; index: number } | null;

type Props = {
  origin: string;
  onOriginChange: (value: string) => void;
  route: string[];
  onRouteChange: (route: string[]) => void;
  places: string[];
  error?: string;
};

const MAX_CHIPS = 6;

export default function RouteSelector({
  origin,
  onOriginChange,
  route,
  onRouteChange,
  places,
  error,
}: Props) {
  const [focus, setFocus] = useState<Focus>(null);

  const canReverse =
    origin.trim() !== "" || route.some((name) => name.trim() !== "");

  function handleReverse() {
    const reversed = reverseRoute(origin, route);
    onOriginChange(reversed.origin);
    onRouteChange(reversed.route);
  }

  /** Top places when the field is empty, matches once there is something to go on. */
  function suggestionsFor(value: string): string[] {
    const query = value.trim().toLowerCase();
    const used = new Set(
      [origin, ...route].map((name) => name.trim().toLowerCase()).filter(Boolean),
    );
    return places
      .filter((name) => {
        const lower = name.toLowerCase();
        if (query === "") return !used.has(lower);
        return lower.includes(query) && lower !== query;
      })
      .slice(0, MAX_CHIPS);
  }

  function Chips({ value, onPick }: { value: string; onPick: (n: string) => void }) {
    const suggestions = suggestionsFor(value);
    if (suggestions.length === 0) return null;
    return (
      <div className="mt-2 flex flex-wrap gap-2">
        {suggestions.map((name) => (
          <button
            key={name}
            type="button"
            // Fires before the input blurs, so the tap is not lost to the
            // suggestion list unmounting underneath it.
            onPointerDown={(e) => {
              e.preventDefault();
              onPick(name);
            }}
            className="h-9 rounded-full border border-viitta/25 bg-viitta/5 px-3 text-sm text-viitta"
          >
            {name}
          </button>
        ))}
      </div>
    );
  }

  function setRouteAt(index: number, value: string) {
    onRouteChange(route.map((name, i) => (i === index ? value : name)));
  }

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="origin" className="block text-sm font-medium">
          Lähtöpaikka
        </label>
        <input
          id="origin"
          value={origin}
          onChange={(e) => onOriginChange(e.target.value)}
          onFocus={() => setFocus({ kind: "origin" })}
          onBlur={() => setFocus(null)}
          autoComplete="off"
          className={`${INPUT_CLASS} mt-2`}
        />
        {focus?.kind === "origin" && (
          <Chips value={origin} onPick={onOriginChange} />
        )}
      </div>

      {canReverse && (
        <button
          type="button"
          onClick={handleReverse}
          className="-my-1 flex h-11 items-center gap-2 text-[15px] font-medium text-viitta"
        >
          <span aria-hidden className="text-lg leading-none">
            ⇅
          </span>
          Käännä suunta
        </button>
      )}

      <div>
        <span className="block text-sm font-medium">Kohteet</span>

        <ul className="mt-2 space-y-2">
          {route.map((destination, index) => (
            <li key={index}>
              <div className="flex gap-2">
                <input
                  value={destination}
                  onChange={(e) => setRouteAt(index, e.target.value)}
                  onFocus={() => setFocus({ kind: "route", index })}
                  onBlur={() => setFocus(null)}
                  aria-label={`Kohde ${index + 1}`}
                  autoComplete="off"
                  className={INPUT_CLASS}
                />
                {route.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      onRouteChange(route.filter((_, i) => i !== index))
                    }
                    aria-label={`Poista kohde ${index + 1}`}
                    className="h-12 w-12 shrink-0 rounded-lg border border-muste/15 bg-paperi text-lg text-hiljainen"
                  >
                    ✕
                  </button>
                )}
              </div>
              {focus?.kind === "route" && focus.index === index && (
                <Chips
                  value={destination}
                  onPick={(name) => setRouteAt(index, name)}
                />
              )}
            </li>
          ))}
        </ul>

        <button
          type="button"
          onClick={() => onRouteChange([...route, ""])}
          className="mt-2 h-12 text-[15px] font-medium text-viitta"
        >
          + Lisää kohde
        </button>

        {error && (
          <p role="alert" className="mt-1 text-sm text-varoitus">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
