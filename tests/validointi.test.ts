import { describe, expect, it } from "vitest";
import {
  kokoaReittiTeksti,
  siistiNimi,
  validoiAjo,
  validoiMassa,
  type AjoSyote,
} from "@/lib/validointi";

function ajo(muutokset: Partial<AjoSyote> = {}): AjoSyote {
  return {
    paivamaara: "2026-03-12",
    lahtoaika: "08:00",
    paluuaika: "10:30",
    kmAlussa: 100000,
    kmLopussa: 100084,
    tarkoitus: "T",
    lahtopaikka: "Kuopio",
    ajoreitti: ["Siilinjärvi", "Maaninka"],
    taukoKotonaTaiVastaanotolla: false,
    vahvistettuPitkaMatka: false,
    ...muutokset,
  };
}

describe("siistiNimi", () => {
  it("trims and collapses whitespace but keeps capitalisation", () => {
    expect(siistiNimi("  Siilinjärvi  ")).toBe("Siilinjärvi");
    expect(siistiNimi("Iisalmi   keskusta")).toBe("Iisalmi keskusta");
    expect(siistiNimi("kuopio")).toBe("kuopio");
  });
});

describe("kokoaReittiTeksti", () => {
  it("joins the start point and destinations with arrows", () => {
    expect(kokoaReittiTeksti("Kuopio", ["Siilinjärvi", "Maaninka"])).toBe(
      "Kuopio → Siilinjärvi → Maaninka",
    );
  });

  it("drops an empty start point", () => {
    expect(kokoaReittiTeksti(null, ["Maaninka"])).toBe("Maaninka");
    expect(kokoaReittiTeksti("  ", ["Maaninka"])).toBe("Maaninka");
  });
});

describe("validoiAjo — happy path", () => {
  it("accepts a complete trip and derives the route text", () => {
    const t = validoiAjo(ajo());
    expect(t.ok).toBe(true);
    if (!t.ok) return;
    expect(t.arvo.matkaKm).toBe(84);
    expect(t.arvo.reittiTeksti).toBe("Kuopio → Siilinjärvi → Maaninka");
    expect(t.arvo.ajoreitti).toEqual(["Siilinjärvi", "Maaninka"]);
  });

  it("drops blank destination rows before saving", () => {
    const t = validoiAjo(ajo({ ajoreitti: ["Maaninka", "  ", ""] }));
    expect(t.ok).toBe(true);
    if (!t.ok) return;
    expect(t.arvo.ajoreitti).toEqual(["Maaninka"]);
  });

  it("stores a cleared start point as null", () => {
    const t = validoiAjo(ajo({ lahtopaikka: "   " }));
    expect(t.ok).toBe(true);
    if (!t.ok) return;
    expect(t.arvo.lahtopaikka).toBeNull();
    expect(t.arvo.reittiTeksti).toBe("Siilinjärvi → Maaninka");
  });
});

describe("validoiAjo — odometer", () => {
  it("rejects an end reading equal to the start reading", () => {
    const t = validoiAjo(ajo({ kmLopussa: 100000 }));
    expect(t.ok).toBe(false);
    if (t.ok) return;
    expect(t.virheet.kmLopussa).toBe(
      "Loppulukeman on oltava suurempi kuin 100000 km.",
    );
  });

  it("rejects an end reading below the start reading", () => {
    const t = validoiAjo(ajo({ kmLopussa: 99999 }));
    expect(t.ok).toBe(false);
    if (t.ok) return;
    expect(t.virheet.kmLopussa).toContain("oltava suurempi kuin 100000 km.");
  });

  it("asks for the end reading when it is missing", () => {
    const t = validoiAjo(ajo({ kmLopussa: null }));
    expect(t.ok).toBe(false);
    if (t.ok) return;
    expect(t.virheet.kmLopussa).toBe("Anna mittarilukema matkan lopussa.");
  });

  it("allows a start reading edited below the current odometer", () => {
    // The human knows their own car; only the pair's ordering is enforced.
    const t = validoiAjo(ajo({ kmAlussa: 99000, kmLopussa: 99100 }));
    expect(t.ok).toBe(true);
  });
});

describe("validoiAjo — long-trip sanity guard", () => {
  it("blocks a trip over 2000 km until it is confirmed", () => {
    const t = validoiAjo(ajo({ kmLopussa: 102500 }));
    expect(t.ok).toBe(false);
    if (t.ok) return;
    expect(t.virheet.matka).toBe("Tarkista lukema — matka on 2500 km.");
  });

  it("accepts the same trip once confirmed", () => {
    const t = validoiAjo(
      ajo({ kmLopussa: 102500, vahvistettuPitkaMatka: true }),
    );
    expect(t.ok).toBe(true);
  });

  it("does not trigger at exactly 2000 km", () => {
    expect(validoiAjo(ajo({ kmLopussa: 102000 })).ok).toBe(true);
  });
});

describe("validoiAjo — purpose and the break question", () => {
  it("requires a purpose", () => {
    const t = validoiAjo(ajo({ tarkoitus: null }));
    expect(t.ok).toBe(false);
    if (t.ok) return;
    expect(t.virheet.tarkoitus).toBe("Valitse matkan tarkoitus.");
  });

  it("requires the break answer for Työajo", () => {
    const t = validoiAjo(ajo({ taukoKotonaTaiVastaanotolla: null }));
    expect(t.ok).toBe(false);
    if (t.ok) return;
    expect(t.virheet.tauko).toBe(
      "Vastaa kysymykseen kotona tai vastaanotolla käynnistä.",
    );
  });

  it("keeps a true break answer for Työajo", () => {
    const t = validoiAjo(ajo({ taukoKotonaTaiVastaanotolla: true }));
    expect(t.ok).toBe(true);
    if (!t.ok) return;
    expect(t.arvo.taukoKotonaTaiVastaanotolla).toBe(true);
  });

  it("does not ask the question for Työmatka or Yksityisajo", () => {
    for (const tarkoitus of ["M", "Y"] as const) {
      const t = validoiAjo(
        ajo({ tarkoitus, taukoKotonaTaiVastaanotolla: null }),
      );
      expect(t.ok).toBe(true);
    }
  });

  it("clears a stale break answer when the purpose is no longer Työajo", () => {
    const t = validoiAjo(
      ajo({ tarkoitus: "Y", taukoKotonaTaiVastaanotolla: true }),
    );
    expect(t.ok).toBe(true);
    if (!t.ok) return;
    expect(t.arvo.taukoKotonaTaiVastaanotolla).toBe(false);
  });
});

describe("validoiAjo — times and route", () => {
  it("requires a departure time", () => {
    const t = validoiAjo(ajo({ lahtoaika: "" }));
    expect(t.ok).toBe(false);
    if (t.ok) return;
    expect(t.virheet.lahtoaika).toBe("Anna lähtöaika.");
  });

  it("requires at least one destination", () => {
    const t = validoiAjo(ajo({ ajoreitti: ["   "] }));
    expect(t.ok).toBe(false);
    if (t.ok) return;
    expect(t.virheet.ajoreitti).toBe("Lisää vähintään yksi kohde.");
  });
});

describe("validoiMassa — odometer chaining", () => {
  it("chains three days off the current reading", () => {
    const t = validoiMassa(
      {
        rivit: [
          { paivamaara: "2026-03-10", mittarilukema: 100050 },
          { paivamaara: "2026-03-11", mittarilukema: 100120 },
          { paivamaara: "2026-03-12", mittarilukema: 100200 },
        ],
      },
      100000,
    );
    expect(t.ok).toBe(true);
    if (!t.ok) return;
    expect(t.arvo).toEqual([
      { paivamaara: "2026-03-10", kmAlussa: 100000, kmLopussa: 100050 },
      { paivamaara: "2026-03-11", kmAlussa: 100050, kmLopussa: 100120 },
      { paivamaara: "2026-03-12", kmAlussa: 100120, kmLopussa: 100200 },
    ]);
    const yhteensa = t.arvo.reduce((s, r) => s + (r.kmLopussa - r.kmAlussa), 0);
    expect(yhteensa).toBe(200);
  });

  it("sorts rows by date before chaining", () => {
    const t = validoiMassa(
      {
        rivit: [
          { paivamaara: "2026-03-12", mittarilukema: 100200 },
          { paivamaara: "2026-03-10", mittarilukema: 100050 },
          { paivamaara: "2026-03-11", mittarilukema: 100120 },
        ],
      },
      100000,
    );
    expect(t.ok).toBe(true);
    if (!t.ok) return;
    expect(t.arvo.map((r) => r.paivamaara)).toEqual([
      "2026-03-10",
      "2026-03-11",
      "2026-03-12",
    ]);
    expect(t.arvo[0].kmAlussa).toBe(100000);
  });

  it("rejects a first reading at or below the current odometer", () => {
    const t = validoiMassa(
      { rivit: [{ paivamaara: "2026-03-10", mittarilukema: 100000 }] },
      100000,
    );
    expect(t.ok).toBe(false);
    if (t.ok) return;
    expect(t.virheet["rivit.0.mittarilukema"]).toBe(
      "Mittarilukeman on oltava suurempi kuin edellinen (100000 km).",
    );
  });

  it("rejects readings that do not strictly increase", () => {
    const t = validoiMassa(
      {
        rivit: [
          { paivamaara: "2026-03-10", mittarilukema: 100050 },
          { paivamaara: "2026-03-11", mittarilukema: 100050 },
        ],
      },
      100000,
    );
    expect(t.ok).toBe(false);
    if (t.ok) return;
    expect(t.virheet["rivit.1.mittarilukema"]).toBe(
      "Mittarilukeman on oltava suurempi kuin edellinen (100050 km).",
    );
  });

  it("pins the error to the row index the user sees, not the sorted one", () => {
    const t = validoiMassa(
      {
        rivit: [
          // Displayed second but chronologically first; it is the bad one.
          { paivamaara: "2026-03-12", mittarilukema: 100200 },
          { paivamaara: "2026-03-10", mittarilukema: 99000 },
        ],
      },
      100000,
    );
    expect(t.ok).toBe(false);
    if (t.ok) return;
    expect(t.virheet["rivit.1.mittarilukema"]).toBe(
      "Mittarilukeman on oltava suurempi kuin edellinen (100000 km).",
    );
    expect(t.virheet["rivit.0.mittarilukema"]).toBeUndefined();
  });

  it("requires a reading on every row", () => {
    const t = validoiMassa(
      {
        rivit: [
          { paivamaara: "2026-03-10", mittarilukema: 100050 },
          { paivamaara: "2026-03-11", mittarilukema: null },
        ],
      },
      100000,
    );
    expect(t.ok).toBe(false);
    if (t.ok) return;
    expect(t.virheet["rivit.1.mittarilukema"]).toBe("Anna mittarilukema.");
  });

  it("requires at least one day", () => {
    const t = validoiMassa({ rivit: [] }, 100000);
    expect(t.ok).toBe(false);
    if (t.ok) return;
    expect(t.virheet.lomake).toBe("Lisää vähintään yksi päivä.");
  });
});
