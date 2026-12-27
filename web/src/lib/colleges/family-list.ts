import { ROUND_SHORT_LABELS } from "../constants/applications";
import { COLLEGE_BALANCE_CATEGORIES, COLLEGE_LIST_STATUS_LABELS } from "../constants/colleges";
import { humanizeToken } from "../utils";
import type { CollegeListRow } from "./list-columns";
import { displayCategory } from "./list-guidance";

/**
 * Family College Lists: one list per child, from the rows
 * getParentCollegeLists already limits to the parent's own children. The
 * student's private interest and questions are never read for a parent, so
 * their fields stay empty here.
 */

export interface FamilyCollege {
  id: string;
  name: string;
  city: string | null;
  state_region: string | null;
  acceptance_rate: number | null;
  sat_avg: number | null;
  act_avg: number | null;
  undergraduate_size: number | null;
  tuition_in_state: number | null;
  tuition_out_state: number | null;
  net_price_avg: number | null;
  graduation_rate: number | null;
  retention_rate: number | null;
  earnings_median_10yr: number | null;
  institution_type: string | null;
  locale_type: string | null;
  usnews_national_rank: number | null;
  usnews_liberal_arts_rank: number | null;
}

export interface FamilyCollegeSource {
  id: string;
  student_id: string;
  category: string | null;
  round_type: string | null;
  intended_major: string | null;
  status: string;
  colleges: FamilyCollege | FamilyCollege[] | null;
}

export interface FamilyListEntry {
  row: CollegeListRow;
  college: FamilyCollege;
}

function rankLabel(c: FamilyCollege): string | null {
  if (c.usnews_national_rank) return `#${c.usnews_national_rank} National`;
  return c.usnews_liberal_arts_rank ? `#${c.usnews_liberal_arts_rank} Liberal Arts` : null;
}

export function familyListEntry(item: FamilyCollegeSource): FamilyListEntry | null {
  const c = Array.isArray(item.colleges) ? item.colleges[0] : item.colleges;
  if (!c) return null;
  return {
    college: c,
    row: {
      id: item.id, collegeId: c.id, name: c.name,
      category: displayCategory(item.category),
      round: item.round_type ? ROUND_SHORT_LABELS[item.round_type] ?? item.round_type.toUpperCase() : null,
      roundValue: item.round_type,
      status: COLLEGE_LIST_STATUS_LABELS[item.status] ?? humanizeToken(item.status),
      major: item.intended_major,
      location: [c.city, c.state_region].filter(Boolean).join(", ") || null,
      type: c.institution_type ? humanizeToken(c.institution_type) : null,
      setting: c.locale_type ? humanizeToken(c.locale_type) : null,
      undergrads: c.undergraduate_size, admitRate: c.acceptance_rate, sat: c.sat_avg, act: c.act_avg,
      netPrice: c.net_price_avg, tuitionIn: c.tuition_in_state, tuitionOut: c.tuition_out_state,
      gradRate: c.graduation_rate, retention: c.retention_rate, earnings: c.earnings_median_10yr,
      rank: c.usnews_national_rank ?? c.usnews_liberal_arts_rank, rankLabel: rankLabel(c),
      interest: null, questions: "", application: null, position: null,
    },
  };
}

export interface FamilyListSummary {
  total: number;
  /** Being applied to, or already applied. */
  applying: number;
  netPrice: { low: number; high: number; known: number } | null;
  /** Colleges per balance category, in the shared category order. */
  counts: Record<string, number>;
}

export function summarizeFamilyList(
  items: readonly { status: string }[],
  rows: readonly CollegeListRow[]
): FamilyListSummary {
  const prices = rows.map((row) => row.netPrice).filter((price) => price != null);
  return {
    total: rows.length,
    applying: items.filter((item) => item.status === "applying" || item.status === "applied").length,
    netPrice: prices.length
      ? { low: Math.min(...prices), high: Math.max(...prices), known: prices.length }
      : null,
    counts: Object.fromEntries(COLLEGE_BALANCE_CATEGORIES
      .map((c) => [c.value, rows.filter((row) => row.category === c.value).length] as const)
      .filter(([, count]) => count > 0)),
  };
}
