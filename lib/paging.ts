/**
 * Supabase caps every response at its "Max rows" setting (1000 by default) and
 * truncates silently past it, so a read that must see every row asks for one
 * page at a time until a page comes back short.
 *
 * `fetchPage` takes an inclusive row range, as PostgREST's `.range()` does, and
 * must read from a stable sort or rows can slip between pages.
 */
export async function fetchAllPages<T>(
  fetchPage: (from: number, to: number) => Promise<T[]>,
  pageSize = 1000,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const page = await fetchPage(from, from + pageSize - 1);
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}
