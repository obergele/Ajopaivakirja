import { describe, expect, it } from "vitest";
import {
  kelloHelsingissa,
  laskeAjanjakso,
  lisaaPaivia,
  muotoileKesto,
  muotoileLuku,
  muotoilePaiva,
  tanaanHelsingissa,
  vuosiHelsingissa,
} from "@/lib/aika";

/** Thousands separator used by `muotoileLuku`, spelled out so it is visible. */
const NBSP = " ";

describe("lisaaPaivia", () => {
  it("crosses a month boundary", () => {
    expect(lisaaPaivia("2026-03-31", 1)).toBe("2026-04-01");
  });

  it("crosses a year boundary", () => {
    expect(lisaaPaivia("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("knows 2026 is not a leap year", () => {
    expect(lisaaPaivia("2026-02-28", 1)).toBe("2026-03-01");
  });

  it("knows 2028 is a leap year", () => {
    expect(lisaaPaivia("2028-02-28", 1)).toBe("2028-02-29");
  });

  it("is unaffected by the DST changeover it steps across", () => {
    expect(lisaaPaivia("2026-03-28", 1)).toBe("2026-03-29");
    expect(lisaaPaivia("2026-10-24", 1)).toBe("2026-10-25");
  });
});

describe("laskeAjanjakso — normal trip", () => {
  it("computes duration inside one day", () => {
    const j = laskeAjanjakso("2026-03-12", "08:00", "10:30");
    expect(j.kestoMin).toBe(150);
    expect(j.seuraavanaPaivana).toBe(false);
    expect(j.loppuPaiva).toBe("2026-03-12");
  });

  it("converts Helsinki winter wall clock to UTC (+2)", () => {
    const j = laskeAjanjakso("2026-03-12", "08:00", "10:30");
    expect(j.alkoiAt.toISOString()).toBe("2026-03-12T06:00:00.000Z");
    expect(j.paattyiAt.toISOString()).toBe("2026-03-12T08:30:00.000Z");
  });

  it("converts Helsinki summer wall clock to UTC (+3)", () => {
    const j = laskeAjanjakso("2026-06-15", "08:00", "10:30");
    expect(j.alkoiAt.toISOString()).toBe("2026-06-15T05:00:00.000Z");
    expect(j.paattyiAt.toISOString()).toBe("2026-06-15T07:30:00.000Z");
  });
});

describe("laskeAjanjakso — crossing midnight", () => {
  it("treats an earlier return time as the next day", () => {
    const j = laskeAjanjakso("2026-03-12", "22:30", "01:15");
    expect(j.seuraavanaPaivana).toBe(true);
    expect(j.loppuPaiva).toBe("2026-03-13");
    expect(j.kestoMin).toBe(165);
    expect(muotoileKesto(j.kestoMin)).toBe("2 h 45 min");
  });

  it("treats an identical return time as a full 24 h", () => {
    const j = laskeAjanjakso("2026-06-01", "09:00", "09:00");
    expect(j.seuraavanaPaivana).toBe(true);
    expect(j.kestoMin).toBe(1440);
  });

  it("keeps the start date when the trip ends in the next year", () => {
    const j = laskeAjanjakso("2025-12-31", "22:00", "01:30");
    expect(j.loppuPaiva).toBe("2026-01-01");
    expect(j.kestoMin).toBe(210);
    // The caller stores `paivamaara` = the start date, so a New Year's Eve
    // trip is attributed to the old year.
    expect(j.alkoiAt.toISOString()).toBe("2025-12-31T20:00:00.000Z");
  });
});

describe("laskeAjanjakso — DST changeovers", () => {
  // 29.3.2026, 03:00 EET -> 04:00 EEST. One wall-clock hour does not exist.
  it("reports real elapsed time across spring forward", () => {
    const j = laskeAjanjakso("2026-03-28", "23:00", "05:00");
    expect(j.seuraavanaPaivana).toBe(true);
    expect(j.loppuPaiva).toBe("2026-03-29");
    expect(j.alkoiAt.toISOString()).toBe("2026-03-28T21:00:00.000Z");
    expect(j.paattyiAt.toISOString()).toBe("2026-03-29T02:00:00.000Z");
    // Wall clock says 6 h; only 5 h actually passed.
    expect(j.kestoMin).toBe(300);
  });

  // 25.10.2026, 04:00 EEST -> 03:00 EET. One wall-clock hour happens twice.
  it("reports real elapsed time across fall back", () => {
    const j = laskeAjanjakso("2026-10-24", "23:00", "05:00");
    expect(j.seuraavanaPaivana).toBe(true);
    expect(j.loppuPaiva).toBe("2026-10-25");
    expect(j.alkoiAt.toISOString()).toBe("2026-10-24T20:00:00.000Z");
    expect(j.paattyiAt.toISOString()).toBe("2026-10-25T03:00:00.000Z");
    // Wall clock says 6 h; 7 h actually passed.
    expect(j.kestoMin).toBe(420);
  });

  it("handles a daytime trip on the spring-forward day itself", () => {
    const j = laskeAjanjakso("2026-03-29", "10:00", "16:00");
    expect(j.kestoMin).toBe(360);
    expect(j.alkoiAt.toISOString()).toBe("2026-03-29T07:00:00.000Z");
  });
});

describe("the >6 h boundary the SQL counter tests against", () => {
  it("a trip of exactly 6 h is 360 minutes, which does not count", () => {
    expect(laskeAjanjakso("2026-05-04", "08:00", "14:00").kestoMin).toBe(360);
  });

  it("a trip of 6 h 1 min is 361 minutes, which does count", () => {
    expect(laskeAjanjakso("2026-05-04", "08:00", "14:01").kestoMin).toBe(361);
  });
});

describe("formatting is pinned to Helsinki, never the runtime zone", () => {
  it("reads the Helsinki date from a late-evening UTC instant", () => {
    // 22:30 UTC is already the next day in Helsinki.
    const hetki = new Date("2026-03-12T22:30:00.000Z");
    expect(tanaanHelsingissa(hetki)).toBe("2026-03-13");
    expect(kelloHelsingissa(hetki)).toBe("00:30");
  });

  it("reads the Helsinki year across New Year", () => {
    expect(vuosiHelsingissa(new Date("2025-12-31T22:30:00.000Z"))).toBe(2026);
    expect(vuosiHelsingissa(new Date("2025-12-31T21:30:00.000Z"))).toBe(2025);
  });
});

describe("display helpers", () => {
  it("formats durations", () => {
    expect(muotoileKesto(165)).toBe("2 h 45 min");
    expect(muotoileKesto(45)).toBe("0 h 45 min");
    expect(muotoileKesto(360)).toBe("6 h 0 min");
  });

  it("formats a trip-list date", () => {
    expect(muotoilePaiva("2026-03-12")).toBe("12.3.");
    expect(muotoilePaiva("2026-01-05")).toBe("5.1.");
  });

  it("groups thousands with a non-breaking space", () => {
    expect(muotoileLuku(100084)).toBe(`100${NBSP}084`);
    expect(muotoileLuku(999)).toBe("999");
    expect(muotoileLuku(1000)).toBe(`1${NBSP}000`);
    expect(muotoileLuku(1234567)).toBe(`1${NBSP}234${NBSP}567`);
  });
});
