import "server-only";
import type { SourceReviewRow } from "@/lib/colleges/official/types";
import { rankingsFor } from "@/lib/colleges/rankings";
import { position } from "@/lib/colleges/rankings/catalog";
import type { RankingDetail } from "@/lib/colleges/rankings/claims";

export type StaffSource = SourceReviewRow & {
  guide?: { title: string; position: string; conflict: boolean };
};

const overall = ["national universities", "national liberal arts colleges"];
const publicGroups = ["public universities", "public national universities"];

// The announcement labels come from free text. Match only recognized pairs,
// never a rank, a substring, or a generic field like engineering with two lists.
function guideTitles(claim: RankingDetail): string[] {
  const category = claim.category.toLowerCase();
  const group = claim.group.toLowerCase().replace(/^all /, "");
  if (claim.program === null) {
    // A paired public + overall announcement can name the overall list simply
    // as Best Colleges. Resolve the group only if this campus has a unique one.
    if (category === "best colleges" && group === "overall") return overall;
    if (overall.includes(group)) {
      if (category === group || category === "best colleges") return [group];
      if (category === "social mobility") return ["social mobility / " + group];
    }
    if (publicGroups.includes(category) && publicGroups.includes(group)) return ["public national universities"];
  } else {
    const field = claim.program.toLowerCase();
    const title = "undergraduate " + field;
    if (["business", "nursing", "computer science"].includes(field) &&
        (category === title || (field === "computer science" && category === field)) &&
        group === title + " programs") return [title];
  }
  return [];
}

// Called only after getCollegeSourceReview authorizes the staff member.
// Project one comparison onto the row, never the catalog or another school.
export function withGuideComparison(row: SourceReviewRow): StaffSource {
  const claim = row.ranking;
  if (row.category !== "ranking" || row.status !== "review" || claim?.provider !== "usnews" ||
      claim.edition !== 2027 || !/^#[1-9]\d{0,3}$/.test(claim.value)) return row;
  const titles = guideTitles(claim);
  if (!titles.length) return row;
  const matches = rankingsFor(row.unitId).rankings.filter(({ current: { method, result } }) =>
    result.unitId === row.unitId && method.provider === "U.S. News & World Report" &&
    method.edition === String(claim.edition) && titles.includes(method.title.toLowerCase()));
  if (matches.length !== 1 || matches[0].current.result.rangeEnd) return row;
  const { current } = matches[0];
  // An omitted tie isn't evidence of a different placement.
  const conflict = claim.value !== "#" + current.result.rank ||
    (claim.tied !== null && claim.tied !== current.result.tied);
  return { ...row, guide: { title: current.method.title, position: position(current), conflict } };
}
