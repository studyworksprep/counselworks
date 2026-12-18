import { filterParams, parseFilters, type StudentFilters } from "./student-filters";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function comparisonIds(value?: string | string[]): string[] {
  if (typeof value !== "string" || value.length > 147) return [];
  const ids = value.toLowerCase().split(",");
  if (ids.length < 2 || ids.length > 4 || new Set(ids).size !== ids.length || !ids.every((id) => uuid.test(id))) return [];
  return ids;
}

export function resultsHref(search: string, page: number, filters: StudentFilters) {
  const params = new URLSearchParams({ page: String(page), ...filterParams(filters) });
  if (search) params.set("q", search);
  return `/student-explore?${params}#search-colleges`;
}

export function profileHref(id: string, from = "/student-explore") {
  return `/student-explore/${id}?from=${encodeURIComponent(from)}`;
}

// Rebuild an internal destination from a closed set of pages and parameters.
// Never forward an arbitrary return URL or unlimited chains of nested URLs.
export function researchBackLink(from?: string | string[], allowComparison = true, allowProfile = true): string {
  const fallback = "/student-explore";
  if (typeof from !== "string" || from.length > 4096 || !from.startsWith("/student-")) return fallback;
  const [path, query] = from.split("#")[0].split("?", 2);
  const params = new URLSearchParams(query);
  if (path === "/student-colleges") {
    const tab = params.get("tab");
    return tab && ["list", "counselor", "saved"].includes(tab) ? `${path}?tab=${tab}` : path;
  }
  if (path === fallback) {
    const filters = parseFilters(Object.fromEntries(params));
    if (!params.has("page") && !params.has("q") && !Object.keys(filterParams(filters)).length) return fallback;
    const page = Number(params.get("page"));
    return resultsHref(Array.from(params.get("q") ?? "").slice(0, 150).join(""),
      Number.isSafeInteger(page) && page > 0 ? page : 1, filters);
  }
  if (allowComparison && path === "/student-explore/compare") {
    const ids = comparisonIds(params.get("ids") ?? undefined);
    if (ids.length) {
      const field = parseFilters({ field: params.get("field") ?? undefined }).field;
      const back = researchBackLink(params.get("from") ?? undefined, false);
      return `${path}?ids=${ids.join(",")}&from=${encodeURIComponent(back)}&field=${encodeURIComponent(field ?? "")}`;
    }
  }
  const [, section, id, ...rest] = path.split("/");
  if (!rest.length && uuid.test(id)) {
    if (section === "student-colleges") return path;
    if (section === "student-explore" && allowProfile) {
      const parent = params.get("from");
      return parent ? profileHref(id, researchBackLink(parent, false, false)) : path;
    }
  }
  return fallback;
}
