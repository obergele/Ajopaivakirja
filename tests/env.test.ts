import { afterEach, describe, expect, it, vi } from "vitest";
import { commuteRoute } from "@/lib/env";

describe("commuteRoute", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("is off when no destination is configured", () => {
    vi.stubEnv("COMMUTE_DESTINATION", "");
    expect(commuteRoute()).toBeNull();
  });

  it("is off when the destination is only whitespace", () => {
    vi.stubEnv("COMMUTE_DESTINATION", "   ");
    expect(commuteRoute()).toBeNull();
  });

  it("starts from Koti unless told otherwise", () => {
    vi.stubEnv("COMMUTE_DESTINATION", "Työpaikka");
    vi.stubEnv("COMMUTE_ORIGIN", "");
    expect(commuteRoute()).toEqual({
      origin: "Koti",
      destination: "Työpaikka",
    });
  });

  it("cleans both names the way typed places are cleaned", () => {
    vi.stubEnv("COMMUTE_DESTINATION", "  Toimisto   B ");
    vi.stubEnv("COMMUTE_ORIGIN", " Mökki ");
    expect(commuteRoute()).toEqual({
      origin: "Mökki",
      destination: "Toimisto B",
    });
  });
});
