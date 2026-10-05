import { describe, expect, it } from "vitest";
import {
  filterTrips,
  formatTripCount,
  groupByMonth,
  isFiltering,
  NO_FILTER,
  periodLabel,
  type HistoryFilter,
} from "@/lib/history";
import type { TripSummary } from "@/lib/queries";

function trip(overrides: Partial<TripSummary> = {}): TripSummary {
  return {
    id: "1",
    tripDate: "2026-03-12",
    periodStartDate: null,
    purpose: "T",
    distanceKm: 84,
    routeText: "Kuopio → Siilinjärvi → Maaninka",
    ...overrides,
  };
}

function filter(overrides: Partial<HistoryFilter> = {}): HistoryFilter {
  return { ...NO_FILTER, ...overrides };
}

const ids = (trips: TripSummary[]) => trips.map((t) => t.id);

describe("filterTrips — no filter", () => {
  it("returns every trip in the order given", () => {
    const trips = [trip({ id: "b" }), trip({ id: "a" }), trip({ id: "c" })];
    expect(ids(filterTrips(trips, NO_FILTER))).toEqual(["b", "a", "c"]);
  });

  it("treats a whitespace-only query as no query", () => {
    const trips = [trip({ id: "a" })];
    expect(ids(filterTrips(trips, filter({ query: "   " })))).toEqual(["a"]);
  });
});

describe("filterTrips — text search", () => {
  const maaninka = trip({ id: "maaninka" });
  const commute = trip({
    id: "commute",
    tripDate: "2026-03-13",
    purpose: "M",
    distanceKm: 23,
    routeText: "Koti → Työpaikka",
  });
  const weekend = trip({
    id: "weekend",
    tripDate: "2026-08-02",
    periodStartDate: "2026-07-31",
    purpose: "Y",
    distanceKm: 381,
    routeText: null,
  });
  const all = [maaninka, commute, weekend];

  it("matches a place in the route regardless of case", () => {
    expect(ids(filterTrips(all, filter({ query: "MAANINKA" })))).toEqual([
      "maaninka",
    ]);
  });

  it("requires every word to match", () => {
    const kuopioOnly = trip({ id: "kuopio", routeText: "Koti → Kuopio" });
    const trips = [maaninka, kuopioOnly];
    expect(ids(filterTrips(trips, filter({ query: "kuopio maaninka" })))).toEqual(
      ["maaninka"],
    );
  });

  it("matches the full date and its month-and-year tail", () => {
    expect(ids(filterTrips(all, filter({ query: "12.3.2026" })))).toEqual([
      "maaninka",
    ]);
    expect(ids(filterTrips(all, filter({ query: "3.2026" })))).toEqual([
      "maaninka",
      "commute",
    ]);
  });

  it("matches the purpose by its Finnish name", () => {
    expect(ids(filterTrips(all, filter({ query: "työmatka" })))).toEqual([
      "commute",
    ]);
  });

  it("matches a period by its first day as well as its last", () => {
    expect(ids(filterTrips(all, filter({ query: "31.7.2026" })))).toEqual([
      "weekend",
    ]);
    expect(ids(filterTrips(all, filter({ query: "2.8.2026" })))).toEqual([
      "weekend",
    ]);
  });

  it("matches the month name the trip is listed under", () => {
    expect(ids(filterTrips(all, filter({ query: "elokuu" })))).toEqual([
      "weekend",
    ]);
  });

  it("matches the distance", () => {
    expect(ids(filterTrips(all, filter({ query: "381" })))).toEqual([
      "weekend",
    ]);
  });
});

describe("filterTrips — purpose", () => {
  it("keeps only the chosen purpose", () => {
    const trips = [
      trip({ id: "t", purpose: "T" }),
      trip({ id: "m", purpose: "M" }),
      trip({ id: "y", purpose: "Y" }),
    ];
    expect(ids(filterTrips(trips, filter({ purpose: "M" })))).toEqual(["m"]);
  });
});

describe("filterTrips — year", () => {
  // Christmas holiday entered as one period ending in the new year.
  const christmas = trip({
    id: "christmas",
    tripDate: "2026-01-06",
    periodStartDate: "2025-12-20",
    purpose: "Y",
    routeText: null,
  });
  const december = trip({ id: "december", tripDate: "2025-12-15" });

  it("counts a period in the year of its last day, as Tilastot does", () => {
    const trips = [christmas, december];
    expect(
      ids(filterTrips(trips, filter({ period: { kind: "year", year: 2026 } }))),
    ).toEqual(["christmas"]);
    expect(
      ids(filterTrips(trips, filter({ period: { kind: "year", year: 2025 } }))),
    ).toEqual(["december"]);
  });
});

describe("filterTrips — date range", () => {
  const weekend = trip({
    id: "weekend",
    tripDate: "2026-08-02",
    periodStartDate: "2026-07-31",
    purpose: "Y",
    routeText: null,
  });
  const july = trip({ id: "july", tripDate: "2026-07-15" });
  const lastOfAugust = trip({ id: "aug31", tripDate: "2026-08-31" });
  const september = trip({ id: "sep", tripDate: "2026-09-01" });
  const trips = [september, lastOfAugust, weekend, july];

  it("includes a period that starts before the range and ends inside it", () => {
    const august = filter({
      period: { kind: "range", from: "2026-08-01", to: "2026-08-31" },
    });
    expect(ids(filterTrips(trips, august))).toEqual(["aug31", "weekend"]);
  });

  it("includes a period that starts inside the range and ends after it", () => {
    const july31 = filter({
      period: { kind: "range", from: "2026-07-20", to: "2026-07-31" },
    });
    expect(ids(filterTrips(trips, july31))).toEqual(["weekend"]);
  });

  it("leaves the end open when only a start is given", () => {
    const fromAugust = filter({
      period: { kind: "range", from: "2026-08-01", to: "" },
    });
    expect(ids(filterTrips(trips, fromAugust))).toEqual([
      "sep",
      "aug31",
      "weekend",
    ]);
  });

  it("leaves the start open when only an end is given", () => {
    const untilJuly = filter({
      period: { kind: "range", from: "", to: "2026-07-15" },
    });
    expect(ids(filterTrips(trips, untilJuly))).toEqual(["july"]);
  });
});

describe("groupByMonth", () => {
  it("groups by month, newest first, with a Finnish label and km total", () => {
    const groups = groupByMonth([
      trip({ id: "a", tripDate: "2026-10-05", distanceKm: 23 }),
      trip({ id: "b", tripDate: "2026-10-01", distanceKm: 64 }),
      trip({ id: "c", tripDate: "2026-09-30", distanceKm: 1000 }),
    ]);

    expect(groups.map((g) => [g.key, g.label, g.totalKm, ids(g.trips)])).toEqual(
      [
        ["2026-10", "Lokakuu 2026", 87, ["a", "b"]],
        ["2026-09", "Syyskuu 2026", 1000, ["c"]],
      ],
    );
  });

  it("files a period under the month of its last day", () => {
    const groups = groupByMonth([
      trip({
        id: "christmas",
        tripDate: "2026-01-06",
        periodStartDate: "2025-12-20",
      }),
    ]);
    expect(groups.map((g) => g.label)).toEqual(["Tammikuu 2026"]);
  });

  it("returns nothing for no trips", () => {
    expect(groupByMonth([])).toEqual([]);
  });
});

describe("isFiltering", () => {
  it.each<[string, Partial<HistoryFilter>, boolean]>([
    ["nothing set", {}, false],
    ["whitespace query", { query: "  " }, false],
    ["empty range", { period: { kind: "range", from: "", to: "" } }, false],
    ["query", { query: "kuopio" }, true],
    ["purpose", { purpose: "Y" }, true],
    ["year", { period: { kind: "year", year: 2026 } }, true],
    ["range start only", { period: { kind: "range", from: "2026-01-01", to: "" } }, true],
  ])("%s → %s", (_name, overrides, expected) => {
    expect(isFiltering(filter(overrides))).toBe(expected);
  });
});

describe("periodLabel", () => {
  it.each<[HistoryFilter["period"], string | null]>([
    [{ kind: "all" }, null],
    [{ kind: "range", from: "", to: "" }, null],
    [{ kind: "year", year: 2025 }, "2025"],
    [{ kind: "range", from: "2026-06-01", to: "2026-09-30" }, "1.6.2026–30.9.2026"],
    [{ kind: "range", from: "2026-06-01", to: "" }, "1.6.2026 alkaen"],
    [{ kind: "range", from: "", to: "2026-09-30" }, "30.9.2026 asti"],
  ])("%j → %s", (period, expected) => {
    expect(periodLabel(period)).toBe(expected);
  });
});

describe("formatTripCount", () => {
  it("uses the singular for one trip", () => {
    expect(formatTripCount(1)).toBe("1 ajo");
  });

  it("uses the partitive for none or several", () => {
    expect(formatTripCount(0)).toBe("0 ajoa");
    expect(formatTripCount(38)).toBe("38 ajoa");
  });

  it("groups thousands", () => {
    expect(formatTripCount(1234)).toBe("1 234 ajoa");
  });
});
