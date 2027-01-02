/**
 * Catalog reads must order by a stable unique key last, e.g. name, id.
 * PostgREST can return fewer rows than requested. Count once and advance by
 * the rows actually returned so a lower project limit cannot hide schools.
 */
export async function readCollegeCatalog<T>(
  fetchPage: (from: number, to: number, options: { count?: "exact" }) => PromiseLike<{
    data: T[] | null;
    count: number | null;
    error: unknown;
  }>,
): Promise<T[]> {
  const rows: T[] = [];
  let total: number | null = null;
  do {
    const { data, count, error } = await fetchPage(rows.length, rows.length + 999, total === null ? { count: "exact" } : {});
    total ??= count;
    if (error || !data || total === null || (!data.length && rows.length < total)) {
      throw new Error("Unable to load the complete college catalog");
    }
    rows.push(...data);
  } while (rows.length < total);
  return rows;
}

export const CATALOG_PAGE_SIZE = 20;

export function catalogPage<T>(rows: readonly T[], requested: number) {
  const size = CATALOG_PAGE_SIZE;
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const page = Number.isSafeInteger(requested) ? Math.max(1, Math.min(requested, pages)) : 1;
  const offset = (page - 1) * size;
  return { results: rows.slice(offset, offset + size), total: rows.length, page, pages, offset };
}
