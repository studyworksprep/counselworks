import type { ListProfile } from "../interview/list-profile";
import { catalogPage } from "./catalog";
import { searchColleges } from "./catalog-search";
import { matchesFilters, type StudentFilters } from "./student-filters";
import { compareRanks, type DiscoveryRank } from "./rankings/rank-order";
import type { ListFitResult } from "./list-fit";

type Campus = Parameters<typeof matchesFilters>[0] & { id: string; name: string };
type Fit = Pick<ListFitResult, "score" | "excludedReasons" | "unverifiedRequirements">;

// Only structured, actionable answers participate. A written note, a
// flexible choice or the old direct-entry question cannot certify a match.
export function searchRequirements(list: ListProfile) {
  return Object.values(list.answers).filter((a) => {
    if (a.unsure || a.importance !== "requirement" || !a.options.length || a.options.includes("flexible")) return false;
    switch (a.questionKey) {
      case "LIST_DIRECT_ADMIT": return false;
      case "LIST_COST": return !["compare", "no_limit"].includes(a.options[0]);
      case "LIST_CLASSES": return a.options[0] !== "lecture";
      case "LIST_DISTANCE": return !a.options.some((o) => o === "us" || o === "world");
      case "LIST_ACTIVITIES": return true;
      default: return !!a.criterion;
    }
  }).map((a) => a.questionKey);
}

type Evidence = Pick<ListFitResult["fitComparisons"][number], "questionKey" | "status" | "importance">;
export function requirementStatus(card: Fit & { fitComparisons: Evidence[] }, keys: readonly string[]) {
  if (card.excludedReasons.length) return "conflict";
  if (!keys.length) return null;
  if (card.unverifiedRequirements.length) return "open";
  // An avoided region deliberately earns no positive points when the
  // campus is elsewhere. Unknown locations are checks in the scorer.
  return keys.every((key) => key === "LIST_REGIONS_AVOID" || card.fitComparisons.some((row) =>
    row.importance === "requirement" && row.questionKey === key && row.status === "match")) ? "met" : "open";
}

export function usesRanking(filters: StudentFilters) {
  return filters.order === "rank" || !!filters.group || filters.rankMax != null;
}

/** Keep expensive score calculations on the visible page unless the
 * student's explicit order or requirements affect membership in that page. */
export function exploreSearch<C extends Campus, T extends Fit & { fitComparisons: Evidence[] }>(
  catalog: readonly C[], term: string, page: number, filters: StudentFilters,
  card: (campus: C) => T, rankFor: (unitId: number | null, group?: string) => DiscoveryRank | null,
  requirements: readonly string[],
) {
  const ranked = usesRanking(filters);
  const candidates = searchColleges(catalog, term).filter((c) => matchesFilters(c, filters))
    .map((campus) => ({ campus, rank: ranked ? rankFor(campus.scorecard_id, filters.group) : null }))
    .filter(({ rank }) => (!filters.group || rank) && (filters.rankMax == null || (rank && rank.rank <= filters.rankMax)));

  const order = filters.order;
  const allScores = order === "fit" || !!filters.requirements;
  const rows = candidates.map((row) => ({ ...row, fit: allScores ? card(row.campus) : undefined }))
    .filter(({ fit }) => !filters.requirements || (fit && requirementStatus(fit, requirements) === filters.requirements));
  // Stable sorting retains name-search relevance for ties in Best Fit.
  // Unknown evidence and rankings never alter the personal score.
  if (order) rows.sort((a, b) => {
    if (order === "fit" && a.fit && b.fit) {
      return Number(!!a.fit.excludedReasons.length) - Number(!!b.fit.excludedReasons.length) || b.fit.score - a.fit.score;
    }
    const byName = () => a.campus.name.localeCompare(b.campus.name) || a.campus.id.localeCompare(b.campus.id);
    if (order === "rank") return compareRanks(a.rank, b.rank) || byName();
    if (order === "earnings") {
      const x = a.campus.earnings_median_10yr, y = b.campus.earnings_median_10yr;
      return (x == null || y == null ? Number(x == null) - Number(y == null) : y - x) || byName();
    }
    return byName();
  });
  const matches = catalogPage(rows, page);
  return { ...matches, results: matches.results.map(({ campus, fit }) => fit ?? card(campus)) };
}
