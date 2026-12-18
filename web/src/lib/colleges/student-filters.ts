import { REGION_OF_STATE } from "./list-fit";
import { fieldsFor } from "./research";

export const REGIONS = {
  new_england: "New England",
  mid_atlantic: "Mid-Atlantic",
  south: "South",
  midwest: "Midwest",
  southwest: "Southwest",
  mountain: "Mountain West",
  west_coast: "West Coast, Alaska & Hawaii",
  territories: "U.S. territories",
};

export const SETTINGS = { city: "City", suburb: "Suburb", town: "Town", rural: "Rural" };
export const SIZES = {
  xs: "Under 2,000",
  small: "2,000–4,999",
  medium: "5,000–14,999",
  large: "15,000–29,999",
  xl: "30,000 or more",
};

export type StudentFilters = {
  field?: string;
  region?: keyof typeof REGIONS;
  setting?: keyof typeof SETTINGS;
  size?: keyof typeof SIZES;
  net?: number;
  grad?: number;
  earnings?: number;
};

type Campus = {
  scorecard_id: number | null;
  state_region: string | null;
  locale_type: string | null;
  undergraduate_size: number | null;
  net_price_avg: number | null;
  graduation_rate: number | null;
  earnings_median_10yr: number | null;
};

function known<T extends Record<string, string>>(options: T, key: string): key is keyof T & string {
  return Object.hasOwn(options, key);
}

export function parseFilters(params: Record<string, string | string[] | undefined>): StudentFilters {
  function first(key: string) {
    const raw = params[key];
    return ((Array.isArray(raw) ? raw[0] : raw) ?? "").trim();
  }

  const filters: StudentFilters = {};
  const field = first("field").slice(0, 100).trim();
  if (field.length >= 2) filters.field = field;
  const region = first("region");
  const setting = first("setting");
  const size = first("size");
  if (known(REGIONS, region)) filters.region = region;
  if (known(SETTINGS, setting)) filters.setting = setting;
  if (known(SIZES, size)) filters.size = size;
  for (const key of ["net", "grad", "earnings"] as const) {
    const value = first(key);
    if (/^\d{1,7}$/.test(value) && Number(value) <= (key === "grad" ? 100 : 1000000)) {
      filters[key] = Number(value);
    }
  }
  return filters;
}

export function filterParams(filters: StudentFilters): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [key, value] of Object.entries(filters)) {
    if (value != null && value !== "") values[key] = String(value);
  }
  return values;
}

// Match historical field labels only. A broader label can suggest a school
// worth checking, but must never clear an interview requirement.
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
  ["pre med", "medical preparatory"],
  ["premed", "medical preparatory"],
  ["entrepreneurship", "entrepreneurial"],
]);

// Some common searches occur as stray words in very different disciplines.
// Use the NCES code groups for these terms and show the exact reported title.
const groups = new Map<string, string[]>([
  ["art", ["5007", "5001", "5004"]],
  ["communication", ["0901", "0907", "0909", "0904", "0999"]],
  ["computer science", ["1107", "1101", "3008", "3016"]],
  ["nursing", ["5138", "5116"]],
  ["law", ["2200", "2201", "2202", "2299"]],
]);

function normalize(title: string) {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function matchedField(c: Pick<Campus, "scorecard_id">, filters: StudentFilters): string | null {
  if (!filters.field || c.scorecard_id == null) return null;
  const raw = normalize(filters.field);
  if (!raw) return null;
  const query = aliases.get(raw) ?? raw;
  const group = groups.get(query);
  if (group) return fieldsFor(c.scorecard_id, group)[0] ?? null;
  const terms = query.split(" ");
  let related: string | null = null;
  for (const title of fieldsFor(c.scorecard_id)) {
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
  if (filters.setting && c.locale_type?.trim().toLowerCase() !== filters.setting) return false;
  if (filters.size && (c.undergraduate_size == null || sizeBand(c.undergraduate_size) !== filters.size)) return false;

  // A missing measurement cannot satisfy a threshold, even one of zero.
  if (filters.net != null && (c.net_price_avg == null || c.net_price_avg > filters.net)) return false;
  if (filters.grad != null && (c.graduation_rate == null || c.graduation_rate < filters.grad / 100)) return false;
  if (filters.earnings != null && (c.earnings_median_10yr == null || c.earnings_median_10yr < filters.earnings)) return false;
  return !filters.field || matchedField(c, filters) !== null;
}
