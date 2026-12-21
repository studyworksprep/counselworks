// Public, server-side campus snapshot. See docs/CDS_REFRESH.md for the source
// and the different populations behind I3, H2 and H2A.
import snapshot from "./cds-data.json";

type Filing = { source: string; edition: number };
type Classes = Filing & { counts: readonly number[] };
type Aid = Filing & {
  year?: number;
  estimated?: boolean;
  cohort: number;
  needMet?: number;
  needGrant?: number;
  nonNeedCount?: number;
  nonNeedGrant?: number;
  academic?: boolean;
};
type Campus = { classes?: Classes; aid?: Aid };
const campuses: Record<string, Campus> = snapshot;

export function cdsFor(unitId: number | null | undefined): Campus | undefined {
  return unitId && Object.hasOwn(campuses, unitId) ? campuses[unitId] : undefined;
}

export function editionLabel(year: number) {
  return `${year}–${String(year + 1).slice(-2)}`;
}

const percent = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 });
export function sectionShares(counts: readonly number[]) {
  const total = counts.reduce((sum, n) => sum + n, 0);
  const under20 = counts[0] + counts[1];
  const atLeast50 = counts[5] + counts[6];
  return {
    total, under20, atLeast50,
    small: percent.format(under20 / total), large: percent.format(atLeast50 / total),
  };
}

// Positive evidence only. Judge thresholds before rounding. Schoolwide
// section counts cannot establish a particular major's format or faculty access.
export function classEvidence(classes: Classes, pick: string, required: boolean) {
  const { total, under20, atLeast50, small, large } = sectionShares(classes.counts);
  const source = `CDS, fall ${classes.edition}`;
  if (pick === "mix") {
    const matches = under20 * 5 >= total && atLeast50 * 20 >= total;
    const evidence = `${small} of sections had fewer than 20 students and ${large} had 50 or more (${source}).`;
    return matches
      ? { status: "match" as const, reason: evidence }
      : { status: "verify" as const, reason: `${evidence} Check the mix in your major.` };
  }
  if (pick === "small") {
    const evidence = `${small} of sections had fewer than 20 students (${source}).`;
    if (under20 * 2 > total && !required) return { status: "match" as const, reason: evidence };
    return { status: "verify" as const, reason: `${evidence} Check discussion formats and professor access in your major.` };
  }
  return null;
}

// Only the first-year population is comparable. H2A includes non-academic
// awards, so require separate H14 evidence before suggesting academic merit.
export function aidEvidence(aid: Aid, pick: string, required: boolean, netPrice?: number | null) {
  const source = `CDS ${editionLabel(aid.edition)}`;
  if (pick === "merit" && aid.academic && aid.nonNeedCount) {
    const reason = `The college used academics as a factor in non-need awards (${source}).`;
    return required
      ? { status: "verify" as const, reason: `${reason} Verify eligibility, amounts and deadlines.` }
      : { status: "match" as const, reason: `${reason} Check current eligibility.` };
  }
  if (pick === "need_aid" && aid.needMet != null) {
    const reason = `First-year need-based aid recipients had ${aid.needMet}% of demonstrated need met on average (${source}). Aid can include loans. Check your net price.`;
    // A full average can support a preference. Personal affordability always
    // needs verification. Do not also score net price for the same answer.
    if (required) return { status: "verify" as const, reason };
    if (aid.needMet === 100) return { status: "match" as const, reason };
    if (netPrice != null && netPrice < 20000) {
      return { status: "match" as const, reason: `Average net price $${netPrice.toLocaleString("en-US")}. ${reason}` };
    }
    // A campus average alone cannot rule out a substantial individual award.
    return { status: "verify" as const, reason };
  }
  return null;
}
