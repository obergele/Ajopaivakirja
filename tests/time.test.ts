import { describe, expect, it } from "vitest";
import {
  addDays,
  clockInHelsinki,
  daysBetween,
  formatDate,
  formatDayMonth,
  formatDayRange,
  formatDuration,
  formatNumber,
  GROUP_SEPARATOR,
  todayInHelsinki,
  tripInterval,
  yearInHelsinki,
} from "@/lib/time";

describe("addDays", () => {
  it("crosses a month boundary", () => {
    expect(addDays("2026-03-31", 1)).toBe("2026-04-01");
  });

  it("crosses a year boundary", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("knows 2026 is not a leap year", () => {
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
  });

  it("knows 2028 is a leap year", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });

  it("is unaffected by the DST changeover it steps across", () => {
    expect(addDays("2026-03-28", 1)).toBe("2026-03-29");
    expect(addDays("2026-10-24", 1)).toBe("2026-10-25");
  });
});

describe("tripInterval — normal trip", () => {
  it("computes duration inside one day", () => {
    const t = tripInterval("2026-03-12", "08:00", "10:30");
    expect(t.durationMin).toBe(150);
    expect(t.endsNextDay).toBe(false);
    expect(t.endDate).toBe("2026-03-12");
  });

  it("converts Helsinki winter wall clock to UTC (+2)", () => {
    const t = tripInterval("2026-03-12", "08:00", "10:30");
    expect(t.startedAt.toISOString()).toBe("2026-03-12T06:00:00.000Z");
    expect(t.endedAt.toISOString()).toBe("2026-03-12T08:30:00.000Z");
  });

  it("converts Helsinki summer wall clock to UTC (+3)", () => {
    const t = tripInterval("2026-06-15", "08:00", "10:30");
    expect(t.startedAt.toISOString()).toBe("2026-06-15T05:00:00.000Z");
    expect(t.endedAt.toISOString()).toBe("2026-06-15T07:30:00.000Z");
  });
});

describe("tripInterval — crossing midnight", () => {
  it("treats an earlier return time as the next day", () => {
    const t = tripInterval("2026-03-12", "22:30", "01:15");
    expect(t.endsNextDay).toBe(true);
    expect(t.endDate).toBe("2026-03-13");
    expect(t.durationMin).toBe(165);
    expect(formatDuration(t.durationMin)).toBe("2 h 45 min");
  });

  it("treats an identical return time as a full 24 h", () => {
    const t = tripInterval("2026-06-01", "09:00", "09:00");
    expect(t.endsNextDay).toBe(true);
    expect(t.durationMin).toBe(1440);
  });

  it("keeps the start date when the trip ends in the next year", () => {
    const t = tripInterval("2025-12-31", "22:00", "01:30");
    expect(t.endDate).toBe("2026-01-01");
    expect(t.durationMin).toBe(210);
    // The caller stores `tripDate` = the start date, so a New Year's Eve trip
    // is attributed to the old year.
    expect(t.startedAt.toISOString()).toBe("2025-12-31T20:00:00.000Z");
  });
});

describe("tripInterval — DST changeovers", () => {
  // 29.3.2026, 03:00 EET -> 04:00 EEST. One wall-clock hour does not exist.
  it("reports real elapsed time across spring forward", () => {
    const t = tripInterval("2026-03-28", "23:00", "05:00");
    expect(t.endsNextDay).toBe(true);
    expect(t.endDate).toBe("2026-03-29");
    expect(t.startedAt.toISOString()).toBe("2026-03-28T21:00:00.000Z");
    expect(t.endedAt.toISOString()).toBe("2026-03-29T02:00:00.000Z");
    // Wall clock says 6 h; only 5 h actually passed.
    expect(t.durationMin).toBe(300);
  });

  // 25.10.2026, 04:00 EEST -> 03:00 EET. One wall-clock hour happens twice.
  it("reports real elapsed time across fall back", () => {
    const t = tripInterval("2026-10-24", "23:00", "05:00");
    expect(t.endsNextDay).toBe(true);
    expect(t.endDate).toBe("2026-10-25");
    expect(t.startedAt.toISOString()).toBe("2026-10-24T20:00:00.000Z");
    expect(t.endedAt.toISOString()).toBe("2026-10-25T03:00:00.000Z");
    // Wall clock says 6 h; 7 h actually passed.
    expect(t.durationMin).toBe(420);
  });

  it("handles a daytime trip on the spring-forward day itself", () => {
    const t = tripInterval("2026-03-29", "10:00", "16:00");
    expect(t.durationMin).toBe(360);
    expect(t.startedAt.toISOString()).toBe("2026-03-29T07:00:00.000Z");
  });
});

describe("the >6 h boundary the SQL counter tests against", () => {
  it("a trip of exactly 6 h is 360 minutes, which does not count", () => {
    expect(tripInterval("2026-05-04", "08:00", "14:00").durationMin).toBe(360);
  });

  it("a trip of 6 h 1 min is 361 minutes, which does count", () => {
    expect(tripInterval("2026-05-04", "08:00", "14:01").durationMin).toBe(361);
  });
});

describe("formatting is pinned to Helsinki, never the runtime zone", () => {
  it("reads the Helsinki date from a late-evening UTC instant", () => {
    // 22:30 UTC is already the next day in Helsinki.
    const instant = new Date("2026-03-12T22:30:00.000Z");
    expect(todayInHelsinki(instant)).toBe("2026-03-13");
    expect(clockInHelsinki(instant)).toBe("00:30");
  });

  it("reads the Helsinki year across New Year", () => {
    expect(yearInHelsinki(new Date("2025-12-31T22:30:00.000Z"))).toBe(2026);
    expect(yearInHelsinki(new Date("2025-12-31T21:30:00.000Z"))).toBe(2025);
  });
});

describe("display helpers", () => {
  it("formats durations", () => {
    expect(formatDuration(165)).toBe("2 h 45 min");
    expect(formatDuration(45)).toBe("0 h 45 min");
    expect(formatDuration(360)).toBe("6 h 0 min");
  });

  it("formats dates", () => {
    expect(formatDayMonth("2026-03-12")).toBe("12.3.");
    expect(formatDayMonth("2026-01-05")).toBe("5.1.");
    expect(formatDate("2026-03-12")).toBe("12.3.2026");
  });

  it("counts whole days between dates", () => {
    expect(daysBetween("2026-08-01", "2026-08-02")).toBe(1);
    expect(daysBetween("2026-08-02", "2026-08-02")).toBe(0);
    expect(daysBetween("2025-12-31", "2026-01-01")).toBe(1);
    expect(daysBetween("2026-03-28", "2026-03-30")).toBe(2);
  });

  it("collapses a day range the way Finnish writes it", () => {
    expect(formatDayRange("2026-08-01", "2026-08-02")).toBe("1.–2.8.");
    expect(formatDayRange("2026-07-31", "2026-08-02")).toBe("31.7.–2.8.");
    expect(formatDayRange("2026-08-02", "2026-08-02")).toBe("2.8.");
    expect(formatDayRange("2025-12-30", "2026-01-02")).toBe("30.12.–2.1.");
  });

  it("groups thousands with a non-breaking space", () => {
    expect(GROUP_SEPARATOR.charCodeAt(0)).toBe(160);
    expect(formatNumber(100084)).toBe(`100${GROUP_SEPARATOR}084`);
    expect(formatNumber(999)).toBe("999");
    expect(formatNumber(1000)).toBe(`1${GROUP_SEPARATOR}000`);
    expect(formatNumber(1234567)).toBe(
      `1${GROUP_SEPARATOR}234${GROUP_SEPARATOR}567`,
    );
  });
});
