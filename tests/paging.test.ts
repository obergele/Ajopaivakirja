import { describe, expect, it } from "vitest";
import { fetchAllPages } from "@/lib/paging";

/** A fake source over `rows`, recording every range it was asked for. */
function source(rows: string[]) {
  const requests: [number, number][] = [];
  const fetchPage = async (from: number, to: number) => {
    requests.push([from, to]);
    return rows.slice(from, to + 1);
  };
  return { fetchPage, requests };
}

describe("fetchAllPages", () => {
  it("stops after the first short page", async () => {
    const { fetchPage, requests } = source(["a", "b", "c"]);
    expect(await fetchAllPages(fetchPage, 2)).toEqual(["a", "b", "c"]);
    expect(requests).toEqual([
      [0, 1],
      [2, 3],
    ]);
  });

  it("asks once more when the last page is exactly full", async () => {
    const { fetchPage, requests } = source(["a", "b", "c", "d"]);
    expect(await fetchAllPages(fetchPage, 2)).toEqual(["a", "b", "c", "d"]);
    expect(requests).toEqual([
      [0, 1],
      [2, 3],
      [4, 5],
    ]);
  });

  it("returns nothing for an empty source", async () => {
    const { fetchPage } = source([]);
    expect(await fetchAllPages(fetchPage, 2)).toEqual([]);
  });
});
