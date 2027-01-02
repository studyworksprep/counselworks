// Shared by navigation and the client-side college plan. Keep catalog data out of this module.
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

export const SETTINGS = {
  city: "City (all sizes)", large_city: "Large city", midsize_city: "Midsize city", small_city: "Small city",
  suburb: "Suburb", town: "Town", rural: "Rural",
};
export const SIZES = {
  xs: "Under 2,000",
  small: "2,000–4,999",
  medium: "5,000–14,999",
  midrange: "5,000–20,000",
  large: "15,000–29,999",
  xl: "30,000 or more",
};

export type StudentFilters = {
  field?: string;
  major?: "exact";
  small?: number;
  need?: number;
  merit?: "yes";
  group?: string;
  rankMax?: number;
  order?: "fit" | "rank" | "name" | "earnings";
  requirements?: "met" | "open" | "conflict";
  region?: keyof typeof REGIONS;
  setting?: keyof typeof SETTINGS;
  size?: keyof typeof SIZES;
  net?: number;
  grad?: number;
  earnings?: number;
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
  if (filters.field && first("major") === "exact") filters.major = "exact";
  if (first("merit") === "yes") filters.merit = "yes";
  const order = first("order");
  if (order === "fit" || order === "rank" || order === "name" || order === "earnings") filters.order = order;
  const requirements = first("requirements");
  if (requirements === "met" || requirements === "open" || requirements === "conflict") filters.requirements = requirements;
  const group = first("group");
  if (/^usnews-[a-z0-9-]{1,120}$/.test(group) || group === "overall") filters.group = group;
  const rankMax = first("rankMax");
  if (/^[1-9][0-9]{0,3}$/.test(rankMax)) filters.rankMax = Number(rankMax);
  const region = first("region");
  const setting = first("setting");
  const size = first("size");
  if (known(REGIONS, region)) filters.region = region;
  if (known(SETTINGS, setting)) filters.setting = setting;
  if (known(SIZES, size)) filters.size = size;
  for (const key of ["net", "grad", "earnings", "small", "need"] as const) {
    const value = first(key);
    if (/^\d{1,7}$/.test(value) && Number(value) <= (key === "net" || key === "earnings" ? 1000000 : 100)) {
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
