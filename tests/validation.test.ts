import { describe, expect, it } from "vitest";
import {
  buildRouteText,
  cleanName,
  countDays,
  isCommuteRoute,
  isRouteUntouched,
  reverseRoute,
  routeForPurposeChange,
  validatePrivatePeriod,
  validateTrip,
  type Commute,
  type TripInput,
} from "@/lib/validation";

const COMMUTE: Commute = { origin: "Koti", destination: "Työpaikka" };

function trip(overrides: Partial<TripInput> = {}): TripInput {
  return {
    tripDate: "2026-03-12",
    departureTime: "08:00",
    returnTime: "10:30",
    odometerStart: 100000,
    odometerEnd: 100084,
    purpose: "T",
    origin: "Kuopio",
    route: ["Siilinjärvi", "Maaninka"],
    breakAtHomeOrPractice: false,
    longDistanceConfirmed: false,
    ...overrides,
  };
}

describe("cleanName", () => {
  it("trims and collapses whitespace but keeps capitalisation", () => {
    expect(cleanName("  Siilinjärvi  ")).toBe("Siilinjärvi");
    expect(cleanName("Iisalmi   keskusta")).toBe("Iisalmi keskusta");
    expect(cleanName("kuopio")).toBe("kuopio");
  });
});

describe("buildRouteText", () => {
  it("joins the origin and destinations with arrows", () => {
    expect(buildRouteText("Kuopio", ["Siilinjärvi", "Maaninka"])).toBe(
      "Kuopio → Siilinjärvi → Maaninka",
    );
  });

  it("drops an empty origin", () => {
    expect(buildRouteText(null, ["Maaninka"])).toBe("Maaninka");
    expect(buildRouteText("  ", ["Maaninka"])).toBe("Maaninka");
  });
});

describe("the Työmatka commute, coming and going", () => {
  it("recognises the commute in both directions", () => {
    expect(isCommuteRoute("Koti", ["Työpaikka"], COMMUTE)).toBe(true);
    expect(isCommuteRoute("Työpaikka", ["Koti"], COMMUTE)).toBe(true);
  });

  it("does not recognise anything else as the commute", () => {
    expect(isCommuteRoute("Kuopio", ["Työpaikka"], COMMUTE)).toBe(false);
    expect(isCommuteRoute("Koti", ["Työpaikka", "Kuopio"], COMMUTE)).toBe(
      false,
    );
    expect(isCommuteRoute("", [""], COMMUTE)).toBe(false);
  });

  it("still recognises it after a reverse", () => {
    const back = reverseRoute("Koti", ["Työpaikka"]);
    expect(isCommuteRoute(back.origin, back.route, COMMUTE)).toBe(true);
  });

  it("treats a blank route as untouched", () => {
    expect(isRouteUntouched("", [""], "")).toBe(true);
    expect(isRouteUntouched("", ["", ""], "")).toBe(true);
  });

  it("treats the page-load origin suggestion as untouched", () => {
    expect(isRouteUntouched("Maaninka", [""], "Maaninka")).toBe(true);
  });

  it("treats a typed destination as touched", () => {
    expect(isRouteUntouched("Maaninka", ["Iisalmi"], "Maaninka")).toBe(false);
  });

  it("treats a hand-changed origin as touched", () => {
    expect(isRouteUntouched("Iisalmi", [""], "Maaninka")).toBe(false);
  });

  // Switching away from Työmatka clears the commute but must not eat a route
  // the user typed while Työmatka happened to be selected.
  it("distinguishes the commute from a real route typed under M", () => {
    expect(isCommuteRoute("Koti", ["Työpaikka"], COMMUTE)).toBe(true);
    expect(isCommuteRoute("Koti", ["Kuopio"], COMMUTE)).toBe(false);
  });
});

describe("routeForPurposeChange", () => {
  const SUGGESTED = "Maaninka";
  const FILLED = { origin: "Koti", route: ["Työpaikka"] };

  it("fills in the commute when Työmatka is chosen on a blank route", () => {
    expect(routeForPurposeChange(null, "M", "", [""], "", COMMUTE)).toEqual(
      FILLED,
    );
  });

  it("fills it in over the page-load start-point suggestion", () => {
    expect(
      routeForPurposeChange("T", "M", SUGGESTED, [""], SUGGESTED, COMMUTE),
    ).toEqual(FILLED);
  });

  it("leaves a hand-typed route alone when Työmatka is chosen", () => {
    expect(
      routeForPurposeChange(
        "T",
        "M",
        "Kuopio",
        ["Iisalmi"],
        SUGGESTED,
        COMMUTE,
      ),
    ).toBeNull();
  });

  it("restores the suggestion when leaving Työmatka", () => {
    for (const next of ["T", "Y"] as const) {
      expect(
        routeForPurposeChange(
          "M",
          next,
          "Koti",
          ["Työpaikka"],
          SUGGESTED,
          COMMUTE,
        ),
      ).toEqual({ origin: SUGGESTED, route: [""] });
    }
  });

  it("restores it from a reversed commute too", () => {
    expect(
      routeForPurposeChange(
        "M",
        "T",
        "Työpaikka",
        ["Koti"],
        SUGGESTED,
        COMMUTE,
      ),
    ).toEqual({ origin: SUGGESTED, route: [""] });
  });

  it("keeps a route typed while Työmatka was selected", () => {
    expect(
      routeForPurposeChange(
        "M",
        "T",
        "Kuopio",
        ["Iisalmi"],
        SUGGESTED,
        COMMUTE,
      ),
    ).toBeNull();
  });

  it("does nothing when the commute is not involved", () => {
    expect(
      routeForPurposeChange("T", "Y", SUGGESTED, [""], SUGGESTED, COMMUTE),
    ).toBeNull();
  });

  it("does nothing when re-selecting Työmatka", () => {
    expect(
      routeForPurposeChange(
        "M",
        "M",
        "Koti",
        ["Työpaikka"],
        SUGGESTED,
        COMMUTE,
      ),
    ).toBeNull();
  });

  it("survives a there-and-back-again round trip", () => {
    const there = routeForPurposeChange(
      "T",
      "M",
      SUGGESTED,
      [""],
      SUGGESTED,
      COMMUTE,
    )!;
    expect(there).toEqual(FILLED);
    const back = routeForPurposeChange(
      "M",
      "T",
      there.origin,
      there.route,
      SUGGESTED,
      COMMUTE,
    )!;
    expect(back).toEqual({ origin: SUGGESTED, route: [""] });
  });

  // No COMMUTE_DESTINATION: Työmatka is chosen like any other purpose and the
  // route fields are never touched, in either direction.
  it("does nothing at all when no commute is configured", () => {
    expect(routeForPurposeChange(null, "M", "", [""], "", null)).toBeNull();
    expect(
      routeForPurposeChange("M", "T", "Koti", ["Työpaikka"], SUGGESTED, null),
    ).toBeNull();
    expect(isCommuteRoute("Koti", ["Työpaikka"], null)).toBe(false);
  });
});

describe("reverseRoute", () => {
  it("swaps the two ends of a commute", () => {
    expect(reverseRoute("Koti", ["Työpaikka"])).toEqual({
      origin: "Työpaikka",
      route: ["Koti"],
    });
  });

  it("round-trips back to where it started", () => {
    const there = reverseRoute("Koti", ["Työpaikka"]);
    expect(reverseRoute(there.origin, there.route)).toEqual({
      origin: "Koti",
      route: ["Työpaikka"],
    });
  });

  it("reverses a multi-stop route into the real return leg", () => {
    expect(reverseRoute("Kuopio", ["Siilinjärvi", "Maaninka"])).toEqual({
      origin: "Maaninka",
      route: ["Siilinjärvi", "Kuopio"],
    });
  });

  it("round-trips a multi-stop route too", () => {
    const there = reverseRoute("Kuopio", ["Siilinjärvi", "Maaninka"]);
    expect(reverseRoute(there.origin, there.route)).toEqual({
      origin: "Kuopio",
      route: ["Siilinjärvi", "Maaninka"],
    });
  });

  it("survives an empty route without losing the origin", () => {
    expect(reverseRoute("Koti", [])).toEqual({
      origin: "",
      route: ["Koti"],
    });
  });

  it("produces a route text that reads as the reverse", () => {
    const there = reverseRoute("Kuopio", ["Siilinjärvi", "Maaninka"]);
    expect(buildRouteText(there.origin, there.route)).toBe(
      "Maaninka → Siilinjärvi → Kuopio",
    );
  });
});

describe("validateTrip — happy path", () => {
  it("accepts a complete trip and derives the route text", () => {
    const r = validateTrip(trip());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.distanceKm).toBe(84);
    expect(r.value.routeText).toBe("Kuopio → Siilinjärvi → Maaninka");
    expect(r.value.route).toEqual(["Siilinjärvi", "Maaninka"]);
  });

  it("drops blank destination rows before saving", () => {
    const r = validateTrip(trip({ route: ["Maaninka", "  ", ""] }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.route).toEqual(["Maaninka"]);
  });

  it("stores a cleared origin as null", () => {
    const r = validateTrip(trip({ origin: "   " }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.origin).toBeNull();
    expect(r.value.routeText).toBe("Siilinjärvi → Maaninka");
  });
});

describe("validateTrip — odometer", () => {
  it("rejects an end reading equal to the start reading", () => {
    const r = validateTrip(trip({ odometerEnd: 100000 }));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.odometerEnd).toBe(
      "Loppulukeman on oltava suurempi kuin 100000 km.",
    );
  });

  it("rejects an end reading below the start reading", () => {
    const r = validateTrip(trip({ odometerEnd: 99999 }));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.odometerEnd).toContain("oltava suurempi kuin 100000 km.");
  });

  it("asks for the end reading when it is missing", () => {
    const r = validateTrip(trip({ odometerEnd: null }));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.odometerEnd).toBe("Anna mittarilukema matkan lopussa.");
  });

  it("allows a start reading edited below the current odometer", () => {
    // The human knows their own car; only the pair's ordering is enforced.
    const r = validateTrip(trip({ odometerStart: 99000, odometerEnd: 99100 }));
    expect(r.ok).toBe(true);
  });
});

describe("validateTrip — long-trip sanity guard", () => {
  it("blocks a trip over 2000 km until it is confirmed", () => {
    const r = validateTrip(trip({ odometerEnd: 102500 }));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.distance).toBe("Tarkista lukema — matka on 2500 km.");
  });

  it("accepts the same trip once confirmed", () => {
    const r = validateTrip(
      trip({ odometerEnd: 102500, longDistanceConfirmed: true }),
    );
    expect(r.ok).toBe(true);
  });

  it("does not trigger at exactly 2000 km", () => {
    expect(validateTrip(trip({ odometerEnd: 102000 })).ok).toBe(true);
  });
});

describe("validateTrip — purpose and the break question", () => {
  it("requires a purpose", () => {
    const r = validateTrip(trip({ purpose: null }));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.purpose).toBe("Valitse matkan tarkoitus.");
  });

  it("requires the break answer for Työajo", () => {
    const r = validateTrip(trip({ breakAtHomeOrPractice: null }));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.break).toBe(
      "Vastaa kysymykseen kotona tai vastaanotolla käynnistä.",
    );
  });

  it("keeps a true break answer for Työajo", () => {
    const r = validateTrip(trip({ breakAtHomeOrPractice: true }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.breakAtHomeOrPractice).toBe(true);
  });

  it("does not ask the question for Työmatka or Yksityisajo", () => {
    for (const purpose of ["M", "Y"] as const) {
      const r = validateTrip(trip({ purpose, breakAtHomeOrPractice: null }));
      expect(r.ok).toBe(true);
    }
  });

  it("clears a stale break answer when the purpose is no longer Työajo", () => {
    const r = validateTrip(
      trip({ purpose: "Y", breakAtHomeOrPractice: true }),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.breakAtHomeOrPractice).toBe(false);
  });
});

describe("validateTrip — times and route", () => {
  it("requires a departure time", () => {
    const r = validateTrip(trip({ departureTime: "" }));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.departureTime).toBe("Anna lähtöaika.");
  });

  it("requires at least one destination", () => {
    const r = validateTrip(trip({ route: ["   "] }));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.route).toBe("Lisää vähintään yksi kohde.");
  });
});

describe("countDays", () => {
  it("counts a single day as one", () => {
    expect(countDays("2026-08-02", "2026-08-02")).toBe(1);
  });

  it("counts a weekend as two", () => {
    expect(countDays("2026-08-01", "2026-08-02")).toBe(2);
  });

  it("counts across a month boundary", () => {
    expect(countDays("2026-07-31", "2026-08-02")).toBe(3);
  });

  it("counts across a year boundary", () => {
    expect(countDays("2025-12-30", "2026-01-02")).toBe(4);
  });

  it("is unaffected by the DST changeovers it spans", () => {
    expect(countDays("2026-03-28", "2026-03-30")).toBe(3);
    expect(countDays("2026-10-24", "2026-10-26")).toBe(3);
  });
});

describe("validatePrivatePeriod", () => {
  it("records the whole period as one entry", () => {
    const r = validatePrivatePeriod(
      { startDate: "2026-08-01", endDate: "2026-08-02", odometer: 126590 },
      125590,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value).toEqual({
      periodStartDate: "2026-08-01",
      tripDate: "2026-08-02",
      odometerStart: 125590,
      odometerEnd: 126590,
      days: 2,
      distanceKm: 1000,
    });
  });

  it("does not split the distance across the days", () => {
    const r = validatePrivatePeriod(
      { startDate: "2026-08-01", endDate: "2026-08-07", odometer: 126590 },
      125590,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    // Seven days, still one figure: nobody recorded the daily breakdown.
    expect(r.value.days).toBe(7);
    expect(r.value.distanceKm).toBe(1000);
  });

  it("accepts a period of a single day", () => {
    const r = validatePrivatePeriod(
      { startDate: "2026-08-02", endDate: "2026-08-02", odometer: 125690 },
      125590,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.days).toBe(1);
    expect(r.value.distanceKm).toBe(100);
  });

  it("stores the last day as trip_date, so the year grouping is unchanged", () => {
    const r = validatePrivatePeriod(
      { startDate: "2025-12-30", endDate: "2026-01-02", odometer: 126000 },
      125590,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.tripDate).toBe("2026-01-02");
    expect(r.value.periodStartDate).toBe("2025-12-30");
  });

  it("rejects a reading at or below the current odometer", () => {
    for (const reading of [125590, 125000]) {
      const r = validatePrivatePeriod(
        { startDate: "2026-08-01", endDate: "2026-08-02", odometer: reading },
        125590,
      );
      expect(r.ok).toBe(false);
      if (r.ok) return;
      expect(r.errors.odometer).toBe(
        "Mittarilukeman on oltava suurempi kuin edellinen (125590 km).",
      );
    }
  });

  it("requires a reading", () => {
    const r = validatePrivatePeriod(
      { startDate: "2026-08-01", endDate: "2026-08-02", odometer: null },
      125590,
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.odometer).toBe("Anna mittarilukema.");
  });

  it("rejects a period that ends before it starts", () => {
    const r = validatePrivatePeriod(
      { startDate: "2026-08-05", endDate: "2026-08-02", odometer: 126590 },
      125590,
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.startDate).toBe(
      "Jakson alku ei voi olla sen loppua myöhemmin.",
    );
  });

  it("requires both dates", () => {
    const r = validatePrivatePeriod(
      { startDate: "", endDate: "", odometer: 126590 },
      125590,
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.startDate).toBe("Anna päivämäärä.");
    expect(r.errors.endDate).toBe("Anna päivämäärä.");
  });
});

