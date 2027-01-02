import { catalogPage, CATALOG_PAGE_SIZE } from "./catalog";
import { searchColleges } from "./catalog-search";
import { cdsFor, sectionShares } from "./cds";
import { fieldMatch } from "./field-match";
import { discoveryRank, rankingOptions } from "./rankings/discovery";
import { compareRanks } from "./rankings/rank-order";
import { matchesFilters, parseFilters, type StudentFilters } from "./student-filters";

type Campus = Parameters<typeof matchesFilters>[0] & {
  id: string;
  name: string;
  city: string | null;
  institution_type: string | null;
  acceptance_rate: number | null;
  sat_avg: number | null;
  act_avg: number | null;
  tuition_out_state: number | null;
};

export type CollegeDiscoveryFilters = Pick<StudentFilters, "field" | "major" | "small" | "need" | "merit" | "net" | "group" | "rankMax"> & {
  search?: string;
  state?: string;
  institution_type?: string;
  locale_type?: string;
  acceptance_rate_min?: number;
  acceptance_rate_max?: number;
  sat_min?: number;
  sat_max?: number;
  act_min?: number;
  act_max?: number;
  tuition_max?: number;
  enrollment_min?: number;
  enrollment_max?: number;
  graduation_rate_min?: number;
};

const sortLabels = {
  relevance: "Best name match",
  name: "Name (A–Z)",
  rank_asc: "U.S. News (best in each category first)",
  acceptance_rate_asc: "Acceptance rate (low to high)",
  acceptance_rate_desc: "Acceptance rate (high to low)",
  sat_desc: "SAT average (high to low)",
  tuition_asc: "Out-of-state tuition (low to high)",
  net_asc: "Average net price (low to high)",
  graduation_desc: "Graduation rate (high to low)",
  earnings_desc: "10-year earnings (high to low)",
};
type Sort = keyof typeof sortLabels;

export type StaffSearchParams = Record<string, string | string[] | undefined>;

function parseStaffSearch(params: StaffSearchParams, groups: Record<string, string>) {
  function first(key: string) {
    const raw = params[key];
    return ((Array.isArray(raw) ? raw[0] : raw) ?? "").trim();
  }
  function integer(key: string, max = 10_000_000) {
    const raw = first(key);
    if (/^\d{1,8}$/.test(raw) && Number(raw) <= max) return Number(raw);
  }
  const { field, major, small, need, merit, net } = params;
  const group = first("group") || "overall";
  const validGroup = Object.hasOwn(groups, group);
  const rankMax = first("rankMax") || first("usnews_rank_max");
  const filters: CollegeDiscoveryFilters = parseFilters({
    field, major, small, need, merit, net,
    group: validGroup ? first("group") : undefined,
    rankMax: validGroup ? rankMax : undefined,
  });
  for (const key of ["search", "state", "institution_type", "locale_type"] as const) {
    const text = first(key).slice(0, 120);
    if (text) filters[key] = text;
  }
  for (const key of ["sat_min", "sat_max", "act_min", "act_max", "enrollment_min", "enrollment_max", "tuition_max"] as const) {
    const value = integer(key, key.startsWith("sat") ? 1600 : key.startsWith("act") ? 36 : undefined);
    if (value != null) filters[key] = value;
  }
  // Keep the original staff URLs in fractional units, including zero.
  for (const key of ["acceptance_rate_min", "acceptance_rate_max", "graduation_rate_min"] as const) {
    const raw = first(key);
    if (/^(?:0?\.\d+|0|1(?:\.0+)?)$/.test(raw)) filters[key] = Number(raw);
  }
  const rankingUnavailable = !validGroup && !!(first("group") || rankMax || first("sort") === "rank_asc");
  const sortOptions = Object.entries(sortLabels)
    .filter(([key]) => (key !== "rank_asc" || Object.hasOwn(groups, "overall")) && (key !== "relevance" || filters.search))
    .map(([value, label]) => ({ value, label }));
  const requested = rankingUnavailable && first("sort") === "rank_asc" ? "" : first("sort");
  const sort = (sortOptions.find(({ value }) => value === requested) ?? sortOptions[0]).value as Sort;
  return { filters, sortOptions, sort, rankingUnavailable, page: integer("page") || 1 };
}

function within(value: number | null, min?: number, max?: number) {
  if (min == null && max == null) return true;
  return value != null && (min == null || value >= min) && (max == null || value <= max);
}

function matches(c: Campus, f: CollegeDiscoveryFilters) {
  return (!f.state || c.state_region === f.state)
    && (!f.institution_type || c.institution_type === f.institution_type)
    && (!f.locale_type || c.locale_type === f.locale_type)
    && within(c.acceptance_rate, f.acceptance_rate_min, f.acceptance_rate_max)
    && within(c.sat_avg, f.sat_min, f.sat_max)
    && within(c.act_avg, f.act_min, f.act_max)
    && within(c.tuition_out_state, undefined, f.tuition_max)
    && within(c.undergraduate_size, f.enrollment_min, f.enrollment_max)
    && within(c.graduation_rate, f.graduation_rate_min)
    && matchesFilters(c, f);
}

function numeric(a: number | null, b: number | null, descending = false) {
  if (a == null || b == null) return Number(a == null) - Number(b == null);
  return descending ? b - a : a - b;
}

function compare(a: Campus, b: Campus, sort: Sort) {
  switch (sort) {
    case "acceptance_rate_asc": return numeric(a.acceptance_rate, b.acceptance_rate);
    case "acceptance_rate_desc": return numeric(a.acceptance_rate, b.acceptance_rate, true);
    case "sat_desc": return numeric(a.sat_avg, b.sat_avg, true);
    case "tuition_asc": return numeric(a.tuition_out_state, b.tuition_out_state);
    case "net_asc": return numeric(a.net_price_avg, b.net_price_avg);
    case "graduation_desc": return numeric(a.graduation_rate, b.graduation_rate, true);
    case "earnings_desc": return numeric(a.earnings_median_10yr, b.earnings_median_10yr, true);
    default: return 0;
  }
}

export function staffDiscovery(catalog: readonly Campus[], params: StaffSearchParams) {
  const groups = rankingOptions();
  const { filters, sort, sortOptions, page, rankingUnavailable } = parseStaffSearch(params, groups);
  const states = [...new Set(catalog.flatMap((c) => c.state_region ? [c.state_region] : []))].sort();
  const matchesAll = searchColleges(catalog, filters.search ?? "")
    .filter((c) => matches(c, filters))
    .map((campus) => ({ campus, rank: discoveryRank(campus.scorecard_id, filters.group) }))
    .filter(({ rank }) => (!filters.group || rank) && within(rank?.rank ?? null, undefined, filters.rankMax));

  // Preserve search relevance unless an explicit order is selected. Every
  // other order has a unique tie-breaker, including ties at a rank cutoff.
  if (sort !== "relevance") {
    matchesAll.sort((a, b) => {
      const order = sort === "rank_asc" ? compareRanks(a.rank, b.rank) : compare(a.campus, b.campus, sort);
      return order || a.campus.name.localeCompare(b.campus.name) || a.campus.id.localeCompare(b.campus.id);
    });
  }
  const { results, total, page: current } = catalogPage(matchesAll, page);
  // Publish only the displayed page. Keep full source records on the server.
  const colleges = results.map(({ campus: c, rank }) => {
    const cds = cdsFor(c.scorecard_id);
    return {
      id: c.id, name: c.name, city: c.city, state_region: c.state_region, institution_type: c.institution_type,
      acceptance_rate: c.acceptance_rate, sat_avg: c.sat_avg, act_avg: c.act_avg,
      tuition_out_state: c.tuition_out_state, net_price_avg: c.net_price_avg,
      graduation_rate: c.graduation_rate, undergraduate_size: c.undergraduate_size,
      earnings_median_10yr: c.earnings_median_10yr,
      rankLabel: rank?.label ?? null,
      program: fieldMatch(c, filters.field),
      small: filters.small != null && cds?.classes ? sectionShares(cds.classes.counts).small : null,
      need: filters.need != null ? cds?.aid?.needMet : null,
    };
  });
  return { colleges, filters, sort, sortOptions, groups, states, total, page: current, pageSize: CATALOG_PAGE_SIZE, rankingUnavailable };
}

export type StaffDiscovery = ReturnType<typeof staffDiscovery>;
