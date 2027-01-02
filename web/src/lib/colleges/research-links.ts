import { filterParams, parseFilters, type StudentFilters } from "./filter-params";
import type { BalanceFocus } from "./list-guidance";

import { studentWorkspacePath } from "./workspace";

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

export function parseBalanceFocus(value?: string | string[]): BalanceFocus | undefined {
  return value === "broader" || value === "middle" ? value : undefined;
}

export function balanceHref(focus: BalanceFocus) {
  return `/student-explore?balance=${focus}#list-recommendations`;
}

export function profileHref(id: string, from = "/student-explore") {
  return `/student-explore/${id}?from=${encodeURIComponent(from)}`;
}

// A profile can come from filtered results, a comparison, or another
// school's similar panel. Only inspect the already validated return link.
export function researchProgram(back: string) {
  const origin = "https://counselworks.io";
  const params = new URL(back, origin).searchParams;
  const parent = new URL(params.get("from") || "/", origin).searchParams;
  const field = params.get("field") ?? parent.get("field") ?? undefined;
  const major = params.get("major") ?? (field === parent.get("field") ? parent.get("major") : null);
  return parseFilters({ field, major: major ?? undefined });
}

export function researchField(back: string) {
  return researchProgram(back).field;
}

export function similarHref(id: string, from: string) {
  return profileHref(id, from) + "&similar=1#similar-colleges";
}

export function pairHref(source: string, alternative: string, from: string) {
  const params = new URLSearchParams({ ids: [source, alternative].join(","), from });
  return "/student-explore/compare?" + params;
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
  if (path === "/student-applications") return path;
  // A college workspace, at its home under My Applications. Links made
  // before it moved there (from /student-colleges/<id>) still return to it.
  const workspace = /^\/student-(?:colleges|applications\/college)\/([^/]+)$/.exec(path);
  if (workspace && uuid.test(workspace[1])) return studentWorkspacePath(workspace[1]);
  if (path === fallback) {
    const filters = parseFilters(Object.fromEntries(params));
    if (!params.has("page") && !params.has("q") && !Object.keys(filterParams(filters)).length) {
      const values = params.getAll("balance");
      const focus = values.length === 1 ? parseBalanceFocus(values[0]) : undefined;
      return focus ? balanceHref(focus) : fallback;
    }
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
    if (section === "student-explore" && allowProfile) {
      const parent = params.get("from");
      const back = researchBackLink(parent ?? undefined, false, false);
      if (params.get("similar") === "1") {
        // Retain the original search across repeated discoveries, without
        // allowing a chain of nested profile or comparison destinations.
        if (parent?.startsWith("/student-explore/") && parent.length <= 4096) {
          const prior = new URLSearchParams(parent.split("#")[0].split("?")[1]);
          return similarHref(id, researchBackLink(prior.get("from") ?? undefined, false, false));
        }
        return similarHref(id, back);
      }
      return parent ? profileHref(id, back) : path;
    }
  }
  return fallback;
}
