import { COLLEGE_LIST_CATEGORY_VALUES } from "../constants/colleges";
import { classifyAdmissionOdds, computeListBalance, REACH_HEAVY_WARNING, type AdmissionOdds } from "./recommendation";

export const ADMIT_RATE_RANGES = {
  broader: "above 60%",
  middle: "from 25% to 60%",
} as const;
export type BalanceFocus = keyof typeof ADMIT_RATE_RANGES;

/** Keep unknown values visible without turning them into a Target. */
export function displayCategory(category: string | null) {
  return category && COLLEGE_LIST_CATEGORY_VALUES.has(category) ? category : "unclassified";
}

function assignedGroup(category: string | null): AdmissionOdds | null {
  switch (category) {
    case "reach": case "far_reach": return "reach";
    case "target": return "target";
    case "likely": case "safety": return "likely";
    default: return null;
  }
}

/** Use the counselor's categories and the existing balance thresholds.
 * A missing category can change both the gap and the denominator. */
export function listGuidance(active: readonly { category: string | null }[]) {
  const balance = computeListBalance(active.map((row) => assignedGroup(row.category)));
  const { reach, target, likely, unclassified, warnings } = balance;
  if (unclassified) return {
    message: "Some colleges still need a category. Review them with your counselor to see how your list balances out.",
    focus: null,
  };
  if (!warnings.length) return null;

  // Start with the smaller group. Prioritize broader options in a tie.
  const focus: BalanceFocus = likely <= target ? "broader" : "middle";
  const summary = warnings.includes(REACH_HEAVY_WARNING)
    ? `${reach} of your ${active.length} colleges are in Reach or Far Reach. ` : "";
  const targets = target ? `${target} target ${target === 1 ? "school" : "schools"} and ` : "";
  const gap = !likely ? `You have ${targets}no likely or safety schools. `
    : !target ? "You have no target schools. " : "";
  const group = focus === "broader" ? "likely or safety" : "target";
  const next = gap
    ? "Pick a college you’d be excited to attend and ask your counselor where it fits."
    : `Ask your counselor about ${group} schools you’d be excited to attend.`;
  return {
    message: summary + gap + next,
    focus,
  };
}

/** Use only the schoolwide rate bands from the existing classifier. No
 * scores, personal odds or category assignments enter this filter. */
export function inAdmitRateRange(rate: number | null, focus: BalanceFocus) {
  if (rate == null || !Number.isFinite(rate) || rate < 0 || rate > 1) return false;
  return classifyAdmissionOdds(null, { acceptance_rate: rate }) === (focus === "broader" ? "likely" : "target");
}
