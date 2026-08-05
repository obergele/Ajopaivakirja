import { describe, expect, it } from "vitest";
import {
  buildRouteText,
  cleanName,
  isCommuteRoute,
  isRouteUntouched,
  reverseRoute,
  routeForPurposeChange,
  validateBulk,
  validateTrip,
  type TripInput,
} from "@/lib/validation";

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
    expect(isCommuteRoute("Koti", ["Työpaikka"])).toBe(true);
    expect(isCommuteRoute("Työpaikka", ["Koti"])).toBe(true);
  });

  it("does not recognise anything else as the commute", () => {
    expect(isCommuteRoute("Kuopio", ["Työpaikka"])).toBe(false);
    expect(isCommuteRoute("Koti", ["Työpaikka", "Kuopio"])).toBe(false);
    expect(isCommuteRoute("", [""])).toBe(false);
  });

  it("still recognises it after a reverse", () => {
    const back = reverseRoute("Koti", ["Työpaikka"]);
    expect(isCommuteRoute(back.origin, back.route)).toBe(true);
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
    expect(isCommuteRoute("Koti", ["Työpaikka"])).toBe(true);
    expect(isCommuteRoute("Koti", ["Kuopio"])).toBe(false);
  });
});

describe("routeForPurposeChange", () => {
  const SUGGESTED = "Maaninka";
  const COMMUTE = { origin: "Koti", route: ["Työpaikka"] };

  it("fills in the commute when Työmatka is chosen on a blank route", () => {
    expect(routeForPurposeChange(null, "M", "", [""], "")).toEqual(COMMUTE);
  });

  it("fills it in over the page-load start-point suggestion", () => {
    expect(
      routeForPurposeChange("T", "M", SUGGESTED, [""], SUGGESTED),
    ).toEqual(COMMUTE);
  });

  it("leaves a hand-typed route alone when Työmatka is chosen", () => {
    expect(
      routeForPurposeChange("T", "M", "Kuopio", ["Iisalmi"], SUGGESTED),
    ).toBeNull();
  });

  it("restores the suggestion when leaving Työmatka", () => {
    for (const next of ["T", "Y"] as const) {
      expect(
        routeForPurposeChange("M", next, "Koti", ["Työpaikka"], SUGGESTED),
      ).toEqual({ origin: SUGGESTED, route: [""] });
    }
  });

  it("restores it from a reversed commute too", () => {
    expect(
      routeForPurposeChange("M", "T", "Työpaikka", ["Koti"], SUGGESTED),
    ).toEqual({ origin: SUGGESTED, route: [""] });
  });

  it("keeps a route typed while Työmatka was selected", () => {
    expect(
      routeForPurposeChange("M", "T", "Kuopio", ["Iisalmi"], SUGGESTED),
    ).toBeNull();
  });

  it("does nothing when the commute is not involved", () => {
    expect(
      routeForPurposeChange("T", "Y", SUGGESTED, [""], SUGGESTED),
    ).toBeNull();
  });

  it("does nothing when re-selecting Työmatka", () => {
    expect(
      routeForPurposeChange("M", "M", "Koti", ["Työpaikka"], SUGGESTED),
    ).toBeNull();
  });

  it("survives a there-and-back-again round trip", () => {
    const there = routeForPurposeChange("T", "M", SUGGESTED, [""], SUGGESTED)!;
    expect(there).toEqual(COMMUTE);
    const back = routeForPurposeChange(
      "M",
      "T",
      there.origin,
      there.route,
      SUGGESTED,
    )!;
    expect(back).toEqual({ origin: SUGGESTED, route: [""] });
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

describe("validateBulk — odometer chaining", () => {
  it("chains three days off the current reading", () => {
    const r = validateBulk(
      {
        rows: [
          { date: "2026-03-10", odometer: 100050 },
          { date: "2026-03-11", odometer: 100120 },
          { date: "2026-03-12", odometer: 100200 },
        ],
      },
      100000,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value).toEqual([
      { tripDate: "2026-03-10", odometerStart: 100000, odometerEnd: 100050 },
      { tripDate: "2026-03-11", odometerStart: 100050, odometerEnd: 100120 },
      { tripDate: "2026-03-12", odometerStart: 100120, odometerEnd: 100200 },
    ]);
    const total = r.value.reduce(
      (sum, row) => sum + (row.odometerEnd - row.odometerStart),
      0,
    );
    expect(total).toBe(200);
  });

  it("sorts rows by date before chaining", () => {
    const r = validateBulk(
      {
        rows: [
          { date: "2026-03-12", odometer: 100200 },
          { date: "2026-03-10", odometer: 100050 },
          { date: "2026-03-11", odometer: 100120 },
        ],
      },
      100000,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value.map((row) => row.tripDate)).toEqual([
      "2026-03-10",
      "2026-03-11",
      "2026-03-12",
    ]);
    expect(r.value[0].odometerStart).toBe(100000);
  });

  it("rejects a first reading at or below the current odometer", () => {
    const r = validateBulk(
      { rows: [{ date: "2026-03-10", odometer: 100000 }] },
      100000,
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors["rows.0.odometer"]).toBe(
      "Mittarilukeman on oltava suurempi kuin edellinen (100000 km).",
    );
  });

  it("rejects readings that do not strictly increase", () => {
    const r = validateBulk(
      {
        rows: [
          { date: "2026-03-10", odometer: 100050 },
          { date: "2026-03-11", odometer: 100050 },
        ],
      },
      100000,
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors["rows.1.odometer"]).toBe(
      "Mittarilukeman on oltava suurempi kuin edellinen (100050 km).",
    );
  });

  it("pins the error to the row index the user sees, not the sorted one", () => {
    const r = validateBulk(
      {
        rows: [
          // Displayed second but chronologically first; it is the bad one.
          { date: "2026-03-12", odometer: 100200 },
          { date: "2026-03-10", odometer: 99000 },
        ],
      },
      100000,
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors["rows.1.odometer"]).toBe(
      "Mittarilukeman on oltava suurempi kuin edellinen (100000 km).",
    );
    expect(r.errors["rows.0.odometer"]).toBeUndefined();
  });

  it("requires a reading on every row", () => {
    const r = validateBulk(
      {
        rows: [
          { date: "2026-03-10", odometer: 100050 },
          { date: "2026-03-11", odometer: null },
        ],
      },
      100000,
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors["rows.1.odometer"]).toBe("Anna mittarilukema.");
  });

  it("requires at least one day", () => {
    const r = validateBulk({ rows: [] }, 100000);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errors.form).toBe("Lisää vähintään yksi päivä.");
  });
});
