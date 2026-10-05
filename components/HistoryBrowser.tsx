"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import DateField from "@/components/DateField";
import Field from "@/components/Field";
import {
  filterTrips,
  formatTripCount,
  groupByMonth,
  isFiltering,
  periodLabel,
  type HistoryFilter,
  type PeriodFilter,
} from "@/lib/history";
import type { TripSummary } from "@/lib/queries";
import {
  formatDate,
  formatDayMonth,
  formatDayRange,
  formatNumber,
} from "@/lib/time";
import { PURPOSE_LABELS, PURPOSES, type Purpose } from "@/lib/validation";

/** The date choice in the panel. A custom range keeps its dates while unpicked. */
type PeriodChoice = "all" | "range" | number;

type Props = {
  /** Newest first. */
  trips: TripSummary[];
  years: number[];
  /** `YYYY-MM-DD` in Helsinki; an open-ended range runs up to it. */
  today: string;
};

function toggled(set: Set<string>, key: string): Set<string> {
  const next = new Set(set);
  if (next.has(key)) next.delete(key);
  else next.add(key);
  return next;
}

export default function HistoryBrowser({ trips, years, today }: Props) {
  const [query, setQuery] = useState("");
  const [purpose, setPurpose] = useState<Purpose | null>(null);
  const [periodChoice, setPeriodChoice] = useState<PeriodChoice>("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [panelOpen, setPanelOpen] = useState(false);

  // Browsing opens only the newest month. While a filter is on, every month
  // with a hit opens instead; one closed by hand stays closed until the filter
  // changes, which is why the closed set carries the filter it belongs to.
  const [openMonths, setOpenMonths] = useState(
    () => new Set([trips[0].tripDate.slice(0, 7)]),
  );
  const [closedWhileFiltering, setClosedWhileFiltering] = useState({
    filterKey: "",
    months: new Set<string>(),
  });

  const period: PeriodFilter =
    periodChoice === "all"
      ? { kind: "all" }
      : periodChoice === "range"
        ? { kind: "range", from, to }
        : { kind: "year", year: periodChoice };
  const filter: HistoryFilter = { query, purpose, period };
  const filterKey = JSON.stringify(filter);
  const filtering = isFiltering(filter);

  const months = useMemo(
    () => groupByMonth(filterTrips(trips, filter)),
    // filterKey stands in for the filter object, which is new every render.
    [trips, filterKey],
  );
  const matchCount = months.reduce((sum, m) => sum + m.trips.length, 0);
  const matchKm = months.reduce((sum, m) => sum + m.totalKm, 0);

  const closedMonths =
    closedWhileFiltering.filterKey === filterKey
      ? closedWhileFiltering.months
      : new Set<string>();
  const isOpen = (key: string) =>
    filtering ? !closedMonths.has(key) : openMonths.has(key);

  function toggleMonth(key: string) {
    if (filtering) {
      setClosedWhileFiltering({ filterKey, months: toggled(closedMonths, key) });
    } else {
      setOpenMonths((prev) => toggled(prev, key));
    }
  }

  function clearFilters() {
    setPurpose(null);
    setPeriodChoice("all");
    setFrom("");
    setTo("");
  }

  // Month headers stick just under the search bar, whose height changes as the
  // panel and the filter chips come and go.
  const searchBar = useRef<HTMLDivElement>(null);
  const [searchBarHeight, setSearchBarHeight] = useState(0);
  useEffect(() => {
    const element = searchBar.current;
    if (!element) return;
    const observer = new ResizeObserver(() =>
      setSearchBarHeight(element.offsetHeight),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const dateLabel = periodLabel(period);
  const activeFilterCount = (purpose !== null ? 1 : 0) + (dateLabel ? 1 : 0);

  const periodOptions: { value: PeriodChoice; label: string }[] = [
    { value: "all", label: "Kaikki" },
    // Same rule as the Tilastot year selector: only worth showing for two or more.
    ...(years.length > 1
      ? years.map((year) => ({ value: year, label: String(year) }))
      : []),
    { value: "range", label: "Oma väli" },
  ];

  return (
    <>
      <div
        ref={searchBar}
        className="sticky top-0 z-20 -mx-5 bg-sumu px-5 pb-3 pt-4"
      >
        <div role="search" className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <label htmlFor="history-search" className="sr-only">
              Hae ajoja
            </label>
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-hiljainen"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <input
              id="history-search"
              type="text"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              placeholder="Hae ajoja"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-12 w-full rounded-lg border border-muste/15 bg-paperi pl-11 pr-11 text-base"
            />
            {query !== "" && (
              <button
                type="button"
                aria-label="Tyhjennä hakusana"
                onClick={() => setQuery("")}
                className="absolute right-0.5 top-0.5 flex h-11 w-11 items-center justify-center text-hiljainen"
              >
                <svg
                  aria-hidden
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  strokeLinecap="round"
                  className="h-[18px] w-[18px]"
                >
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            )}
          </div>

          <button
            type="button"
            aria-label={
              activeFilterCount > 0
                ? `Suodattimet, ${activeFilterCount} käytössä`
                : "Suodattimet"
            }
            aria-expanded={panelOpen}
            aria-controls="history-filters"
            onClick={() => setPanelOpen((open) => !open)}
            className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border ${
              panelOpen
                ? "border-viitta bg-viitta text-paperi"
                : "border-muste/15 bg-paperi text-muste"
            }`}
          >
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              className="h-[22px] w-[22px]"
            >
              <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
              <circle cx="16" cy="7" r="2" />
              <circle cx="8" cy="17" r="2" />
            </svg>
            {activeFilterCount > 0 && !panelOpen && (
              <span
                aria-hidden
                className="luku absolute -right-1.5 -top-1.5 h-5 min-w-5 rounded-full border-2 border-sumu bg-viitta px-1 text-[11px] font-semibold leading-4 text-paperi"
              >
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {panelOpen && (
          <div
            id="history-filters"
            className="mt-3 space-y-4 rounded-xl border border-muste/10 bg-paperi p-4"
          >
            <div>
              <p id="history-purpose" className="text-sm font-medium">
                Tarkoitus
              </p>
              {/* No choice means every purpose, so there is no Kaikki button:
                  tapping the chosen one again clears it. 14px rather than the
                  form's 15px keeps "Yksityisajo" inside a third of a 360px
                  phone even with larger system text. */}
              <div
                role="group"
                aria-labelledby="history-purpose"
                className="mt-2 flex gap-2"
              >
                {PURPOSES.map((option) => {
                  const selected = purpose === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setPurpose(selected ? null : option)}
                      className={`h-12 min-w-0 flex-1 rounded-lg border text-sm font-medium ${
                        selected
                          ? "border-viitta bg-viitta text-paperi"
                          : "border-muste/15 bg-paperi text-muste"
                      }`}
                    >
                      {PURPOSE_LABELS[option]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p id="history-period" className="text-sm font-medium">
                Aikaväli
              </p>
              <div
                role="radiogroup"
                aria-labelledby="history-period"
                className="mt-2 flex flex-wrap gap-2"
              >
                {periodOptions.map((option) => {
                  const selected = periodChoice === option.value;
                  return (
                    <button
                      key={option.label}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setPeriodChoice(option.value)}
                      className={`h-10 rounded-full border px-3.5 text-sm ${
                        typeof option.value === "number" ? "luku" : ""
                      } ${
                        selected
                          ? "border-viitta bg-viitta text-paperi"
                          : "border-muste/15 bg-paperi text-muste"
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>

              {periodChoice === "range" && (
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <Field label="Alkaen" htmlFor="history-from">
                    <DateField
                      id="history-from"
                      value={from}
                      max={to || undefined}
                      onChange={setFrom}
                    />
                  </Field>
                  <Field label="Asti" htmlFor="history-to">
                    <DateField
                      id="history-to"
                      value={to}
                      min={from || undefined}
                      onChange={setTo}
                      placeholder={formatDate(today)}
                    />
                  </Field>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={clearFilters}
                className="h-12 text-[15px] text-viitta underline underline-offset-2"
              >
                Tyhjennä
              </button>
              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                className="h-12 rounded-lg bg-viitta px-5 text-base font-medium text-paperi"
              >
                {matchCount === 0
                  ? "Ei osumia"
                  : `Näytä ${formatTripCount(matchCount)}`}
              </button>
            </div>
          </div>
        )}

        {!panelOpen && activeFilterCount > 0 && (
          <ul
            aria-label="Käytössä olevat suodattimet"
            className="mt-3 flex flex-wrap gap-2"
          >
            {purpose !== null && (
              <li>
                <RemovableChip
                  label={PURPOSE_LABELS[purpose]}
                  onRemove={() => setPurpose(null)}
                />
              </li>
            )}
            {dateLabel && (
              <li>
                <RemovableChip
                  label={dateLabel}
                  onRemove={() => {
                    setPeriodChoice("all");
                    setFrom("");
                    setTo("");
                  }}
                />
              </li>
            )}
          </ul>
        )}
      </div>

      {filtering && (
        <p aria-live="polite" className="luku mt-1 text-sm text-hiljainen">
          {formatTripCount(matchCount)} · {formatNumber(matchKm)} km
        </p>
      )}

      {months.length === 0 ? (
        <div className="mt-4 text-[15px]">
          <p>Ei osumia.</p>
          <button
            type="button"
            onClick={() => {
              setQuery("");
              clearFilters();
            }}
            className="h-12 text-viitta underline underline-offset-2"
          >
            Tyhjennä haku ja suodattimet
          </button>
        </div>
      ) : (
        <ul aria-label="Ajot kuukausittain" className="mt-3 space-y-2">
          {months.map((month) => {
            const open = isOpen(month.key);
            return (
              <li
                key={month.key}
                className="rounded-xl border border-muste/10 bg-paperi"
              >
                <h2
                  className={`sticky z-10 bg-paperi ${
                    open ? "rounded-t-xl border-b border-muste/10" : "rounded-xl"
                  }`}
                  style={{ top: searchBarHeight }}
                >
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => toggleMonth(month.key)}
                    className="flex min-h-13 w-full items-center gap-3 pl-4 pr-3.5 text-left"
                  >
                    <span className="flex-1 text-base font-medium">
                      {month.label}
                    </span>
                    <span className="luku text-[15px]">
                      {formatNumber(month.totalKm)} km
                    </span>
                    <svg
                      aria-hidden
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={`h-5 w-5 shrink-0 text-hiljainen transition-transform ${
                        open ? "rotate-180" : ""
                      }`}
                    >
                      <path d="M6 9l6 6 6-6" />
                    </svg>
                  </button>
                </h2>

                {open && (
                  <ul className="divide-y divide-muste/10 px-4">
                    {month.trips.map((trip) => (
                      <TripRow key={trip.id} trip={trip} />
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function TripRow({ trip }: { trip: TripSummary }) {
  return (
    <li className="flex items-baseline gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-2.5">
          <span className="luku min-w-11 text-sm">
            {trip.periodStartDate
              ? formatDayRange(trip.periodStartDate, trip.tripDate)
              : formatDayMonth(trip.tripDate)}
          </span>
          <span className="text-[15px] font-medium">
            {PURPOSE_LABELS[trip.purpose]}
          </span>
        </p>
        {trip.routeText && (
          <p className="mt-0.5 text-sm text-hiljainen [overflow-wrap:anywhere]">
            {trip.routeText}
          </p>
        )}
      </div>
      <span className="luku text-[15px]">
        {formatNumber(trip.distanceKm)} km
      </span>
    </li>
  );
}

function RemovableChip({
  label,
  onRemove,
}: {
  label: string;
  onRemove: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={`Poista suodatin: ${label}`}
      onClick={onRemove}
      className="inline-flex h-10 items-center gap-1.5 rounded-full border border-viitta/35 bg-viitta/5 pl-3.5 pr-2.5 text-sm text-viitta"
    >
      <span>{label}</span>
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        className="h-4 w-4"
      >
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
  );
}
