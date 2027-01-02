import { REGION_OF_STATE } from "./list-fit";
import { campusSetting, citySize } from "./ipeds-locale";
import { fieldMatch } from "./field-match";
import { cdsFor, sectionShares } from "./cds";
import { hasMeritOpportunity } from "./opportunities";
import type { OfficialFact } from "./official/types";
import type { StudentFilters } from "./filter-params";

export { filterParams, parseFilters, REGIONS, SETTINGS, SIZES, type StudentFilters } from "./filter-params";

type Campus = {
  scorecard_id: number | null;
  officialFacts?: readonly OfficialFact[];
  state_region: string | null;
  locale_type: string | null;
  undergraduate_size: number | null;
  net_price_avg: number | null;
  graduation_rate: number | null;
  earnings_median_10yr: number | null;
};

export function matchedField(c: Pick<Campus, "scorecard_id" | "officialFacts">, filters: StudentFilters): string | null {
  const match = fieldMatch(c, filters.field);
  return match && (filters.major !== "exact" || match.exact) ? match.title : null;
}

function sizeBand(count: number) {
  return count < 2000 ? "xs" : count < 5000 ? "small" : count < 15000 ? "medium" : count < 30000 ? "large" : "xl";
}

export function matchesFilters(c: Campus, filters: StudentFilters): boolean {
  if (filters.region) {
    const state = c.state_region?.trim().toUpperCase() ?? "";
    const region = ["AS", "GU", "MP", "PR", "VI"].includes(state) ? "territories" : REGION_OF_STATE[state];
    if (region !== filters.region) return false;
  }
  if (filters.setting && filters.setting !== campusSetting(c) && filters.setting !== citySize(c)) return false;
  if (filters.size) {
    const n = c.undergraduate_size;
    if (n == null || (filters.size === "midrange" ? n < 5000 || n > 20000 : sizeBand(n) !== filters.size)) return false;
  }

  // A missing measurement cannot satisfy a threshold, even one of zero.
  if (filters.net != null && (c.net_price_avg == null || c.net_price_avg > filters.net)) return false;
  if (filters.grad != null && (c.graduation_rate == null || c.graduation_rate < filters.grad / 100)) return false;
  if (filters.earnings != null && (c.earnings_median_10yr == null || c.earnings_median_10yr < filters.earnings)) return false;
  if (filters.small != null || filters.need != null || filters.merit) {
    const { classes, aid } = cdsFor(c.scorecard_id) ?? {};
    if (filters.small != null) {
      if (!classes) return false;
      const { total, under20 } = sectionShares(classes.counts);
      if (!total || under20 * 100 < filters.small * total) return false;
    }
    if (filters.need != null && (aid?.needMet == null || aid.needMet < filters.need)) return false;
    if (filters.merit && !(aid?.academic && (aid.nonNeedCount ?? 0) > 0)
      && !(c.scorecard_id && hasMeritOpportunity(c.scorecard_id, c.officialFacts ?? []))) return false;
  }
  return !filters.field || matchedField(c, filters) !== null;
}
