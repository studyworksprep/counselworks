import { REGION_OF_STATE, stateCode, type ListFitResult } from "./list-fit";
import { campusSetting, settingLabel } from "./ipeds-locale";
import { programsFor } from "./ipeds-programs";
import type { OfficialFact } from "./official/types";
import { matchedField, REGIONS } from "./student-filters";

type Campus = Pick<ListFitResult,
  "score" | "excludedReasons" | "unverifiedRequirements" | "namedByStudent" | "fieldEvidence"
> & {
  id: string;
  name: string;
  scorecard_id: number | null;
  officialFacts?: readonly OfficialFact[];
  scorecard_synced_at: string | null;
  state_region: string | null;
  institution_type: string | null;
  locale_type: string | null;
  undergraduate_size: number | null;
  net_price_avg: number | null;
  acceptance_rate: number | null;
  graduation_rate: number | null;
};

const contrasts = ["Lower average net price", "Different setting", "Higher admit rate"] as const;
type Contrast = typeof contrasts[number];
type Option<T> = {
  college: T;
  shared: string[];
  differences: Partial<Record<Contrast, string>>;
  similarity: number;
};

const amount = (n: number) => "$" + Math.round(n).toLocaleString("en-US");
const percent = (n: number) => Math.round(n * 100) + "%";
function rate(v: number | null): v is number {
  return v != null && v >= 0 && v <= 1;
}

// A public college’s published average net price reflects in-state students.
// Avoid highlighting a lower price based on a different residency assumption.
function comparablePrice(a: Campus, b: Campus, home: string | null) {
  const states = [a, b].filter((c) => c.institution_type === "Public").map((c) => stateCode(c.state_region));
  return states.every((state) => state && state === (home ?? stateCode(a.state_region)));
}

function differences(a: Campus, b: Campus, home: string | null) {
  const result: Option<Campus>["differences"] = {};
  const price = b.net_price_avg;
  if (price != null && price >= 0 && a.net_price_avg != null && a.net_price_avg - price >= 1000 && comparablePrice(a, b, home)) {
    result["Lower average net price"] = amount(price) + " vs. " + amount(a.net_price_avg);
  }
  const here = campusSetting(a), there = campusSetting(b);
  if (here && there && here !== there) result["Different setting"] = settingLabel(b) + " vs. " + settingLabel(a);
  if (rate(a.acceptance_rate) && rate(b.acceptance_rate) && b.acceptance_rate >= a.acceptance_rate + 0.05 - Number.EPSILON) {
    result["Higher admit rate"] = percent(b.acceptance_rate) + " vs. " + percent(a.acceptance_rate);
  }
  return result;
}

// Require two independent similarities. Even an exceptional price or admit
// rate can't put an otherwise unrelated campus into the results.
function compare<T extends Campus>(a: Campus, b: T, fields: ReadonlySet<string>, home: string | null, field?: string): Option<T> | null {
  const changes = differences(a, b, home);
  if (!Object.keys(changes).length) return null;
  const shared: string[] = [];
  let similarity = 0;
  function add(weight: number, fact: string) {
    similarity += weight;
    shared.push(fact);
  }
  if (field) {
    const title = matchedField(b, { field });
    if (!title) return null;
    add(4, "Both reported programs related to your search. This school listed “" + title + "”.");
  } else if (a.fieldEvidence && a.fieldEvidence === b.fieldEvidence && fields.has(a.fieldEvidence) &&
    programsFor(b.scorecard_id, b.officialFacts).includes(a.fieldEvidence)) {
    add(4, "Both reported a bachelor’s program in “" + a.fieldEvidence + "”.");
  } else if (fields.size) {
    const otherFields = programsFor(b.scorecard_id, b.officialFacts);
    const count = otherFields.filter((title) => fields.has(title)).length;
    // Use the fraction of distinct fields shared by both schools so that
    // simply offering many degrees does not favor a large institution.
    if (count >= 5 && count / (fields.size + otherFields.length - count) >= 0.4) {
      add(3, "Both reported " + count + " of the same bachelor’s programs.");
    }
  }
  const first = a.undergraduate_size, second = b.undergraduate_size;
  if (first && second && first > 0 && second > 0 && Math.min(first, second) >= 0.7 * Math.max(first, second)) {
    add(3, "Similar enrollment · " + second.toLocaleString("en-US") + " vs. " + first.toLocaleString("en-US") + " undergraduates.");
  }
  const state = stateCode(a.state_region);
  const other = stateCode(b.state_region);
  const region = state && REGION_OF_STATE[state];
  if (state && state === other) add(2, "Both are in " + state + ".");
  else if (region && other && region === REGION_OF_STATE[other]) {
    add(1, "Same region · " + REGIONS[region as keyof typeof REGIONS] + ".");
  }
  const setting = campusSetting(a);
  if (setting && setting === campusSetting(b)) add(2, "Same campus setting · " + setting + ".");
  if (a.institution_type && ["Public", "Private nonprofit", "Private for-profit"].includes(a.institution_type) && a.institution_type === b.institution_type) {
    add(2, "Both are " + a.institution_type.toLowerCase() + " institutions.");
  }
  if (rate(a.graduation_rate) && rate(b.graduation_rate)) {
    const gap = Math.abs(a.graduation_rate - b.graduation_rate);
    if (gap <= 0.1) add(gap <= 0.05 ? 4 : 2, "Graduation rates of " + percent(b.graduation_rate) + " and " + percent(a.graduation_rate) + ".");
  }
  if (!changes["Higher admit rate"] && rate(a.acceptance_rate) && rate(b.acceptance_rate) && Math.abs(a.acceptance_rate - b.acceptance_rate) < 0.05) {
    add(2, "Similar admit rates at " + percent(b.acceptance_rate) + " and " + percent(a.acceptance_rate) + ".");
  }
  return shared.length >= 2 && similarity >= 5 ? { college: b, shared, differences: changes, similarity } : null;
}

/** The full catalog is considered only on request. Fit can refine the order
 * among comparable schools, never override a known requirement conflict.
 * A field from search stays in effect when it matches the starting school. */
export function similarColleges<T extends Campus>(source: Campus, candidates: readonly T[], field?: string, homeState?: string | null) {
  const home = stateCode(homeState);
  const activeField = field && matchedField(source, { field }) ? field : undefined;
  const fields = new Set(programsFor(source.scorecard_id, source.officialFacts));
  const options: Option<T>[] = [];
  for (const college of candidates) {
    if (college.id === source.id || !college.scorecard_synced_at || college.excludedReasons.length || college.namedByStudent) continue;
    const option = compare(source, college, fields, home, activeField);
    if (option) options.push(option);
  }
  const strength = (o: Option<T>) => o.similarity + Math.max(-4, Math.min(4, o.college.score / 8));
  options.sort((a, b) =>
    a.college.unverifiedRequirements.length - b.college.unverifiedRequirements.length ||
    strength(b) - strength(a) ||
    a.college.name.localeCompare(b.college.name, "en") || a.college.id.localeCompare(b.college.id)
  );

  // Don't trade a substantially better peer or fewer unresolved requirements
  // just to show a third kind of difference.
  const cutoff = options[2];
  const peers = cutoff ? options.filter((o) =>
    o.college.unverifiedRequirements.length < cutoff.college.unverifiedRequirements.length ||
    (o.college.unverifiedRequirements.length === cutoff.college.unverifiedRequirements.length &&
      strength(o) >= strength(cutoff) - 3)
  ) : options;
  // Fill the best-verified group before considering the next. Within a
  // group, reserve a rare contrast for a campus that can illustrate it.
  const selected = new Map<string, { college: T; label: Contrast; difference: string; shared: string[] }>();
  const available = new Set<Contrast>(contrasts);
  for (const count of new Set(peers.map((o) => o.college.unverifiedRequirements.length))) {
    const group = peers.filter((o) => o.college.unverifiedRequirements.length === count);
    const byContrast = [...available].map((label) => ({
      label, choices: group.filter((o) => o.differences[label]),
    })).sort((a, b) => a.choices.length - b.choices.length);
    function pick(option: Option<T>, label: Contrast) {
      available.delete(label);
      selected.set(option.college.id, {
        college: option.college, label, difference: option.differences[label]!, shared: option.shared,
      });
    }
    for (const { label, choices } of byContrast) {
      if (selected.size >= 3) break;
      const choice = choices.find((o) => !selected.has(o.college.id));
      if (choice) pick(choice, label);
    }
    for (const option of group) {
      if (selected.size >= 3) break;
      if (!selected.has(option.college.id)) pick(option, contrasts.find((label) => option.differences[label])!);
    }
  }
  return [...selected.values()].sort((a, b) =>
    a.college.unverifiedRequirements.length - b.college.unverifiedRequirements.length ||
    contrasts.indexOf(a.label) - contrasts.indexOf(b.label)
  );
}
