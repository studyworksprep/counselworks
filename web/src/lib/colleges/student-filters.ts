import { REGION_OF_STATE } from "./list-fit";
import { campusSetting, citySize } from "./ipeds-locale";
import { firstProgram, programsFor, supplementalMajors } from "./ipeds-programs";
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

// Search includes related programs under their actual titles. The interview
// uses its own, narrower set of program codes to evaluate requirements.
const aliases = new Map<string, string>([
  ["arts", "art"],
  ["communications", "communication"],
  ["theater", "theatre"],
  ["cs", "computer science"],
  ["comp sci", "computer science"],
  ["compsci", "computer science"],
  ["bio", "biology"],
  ["biz", "business"],
  ["econ", "economics"],
  ["poli sci", "political science"],
  ["psych", "psychology"],
  ["pre med", "pre medicine"],
  ["premed", "pre medicine"],
  ["prelaw", "pre law"],
  ["entrepreneurship", "entrepreneurial"],
]);

// Some common searches occur as stray words in very different disciplines.
// Use the NCES code groups for these terms and show the exact reported title.
const groups = new Map<string, string[]>([
  ["art", ["500701", "500702", "5007", "5001", "5004"]],
  ["communication", ["0901", "0907", "0909", "0904", "0999"]],
  ["computer science", ["110701", "110101", "300801", "3016"]],
  ["nursing", ["513801", "5138", "5116"]],
  ["law", ["2200", "2201", "2202", "2299"]],
  ["pre medicine", ["511102"]],
  ["pre law", ["220001"]],
]);

function normalize(title: string) {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function matchedField(c: Pick<Campus, "scorecard_id" | "officialFacts">, filters: StudentFilters): string | null {
  if (!filters.field || c.scorecard_id == null) return null;
  const raw = normalize(filters.field);
  if (!raw) return null;
  const query = aliases.get(raw) ?? raw;
  const group = groups.get(query);
  if (group) {
    // An exact campus major takes precedence over an adjacent CIP match.
    const exact = supplementalMajors(c.scorecard_id, c.officialFacts).find(({ title }) => {
      const label = normalize(title);
      return label === query || label.startsWith(query + " ");
    });
    return exact?.title ?? firstProgram(c.scorecard_id, group);
  }
  const programs = programsFor(c.scorecard_id, c.officialFacts);
  // Program links in profiles and comparisons should round-trip even when
  // one title is a prefix of another at the same school.
  if (programs.includes(filters.field)) return filters.field;
  const terms = query.split(" ");
  let related: string | null = null;
  for (const title of programs) {
    const label = normalize(title);
    if (label === query || label.startsWith(query + " ")) return title;
    if (related) continue;
    // Federal labels sometimes separate words with other descriptors, as
    // in “Electrical, Electronics and Communications Engineering”.
    if (terms.every((term) => (" " + label).includes(" " + term))) related = title;
  }
  return related;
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
  if (filters.size && (c.undergraduate_size == null || sizeBand(c.undergraduate_size) !== filters.size)) return false;

  // A missing measurement cannot satisfy a threshold, even one of zero.
  if (filters.net != null && (c.net_price_avg == null || c.net_price_avg > filters.net)) return false;
  if (filters.grad != null && (c.graduation_rate == null || c.graduation_rate < filters.grad / 100)) return false;
  if (filters.earnings != null && (c.earnings_median_10yr == null || c.earnings_median_10yr < filters.earnings)) return false;
  return !filters.field || matchedField(c, filters) !== null;
}
