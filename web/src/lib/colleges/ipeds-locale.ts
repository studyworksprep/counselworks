import type { ListFitStatus } from "./list-fit";
import snapshot from "./ipeds-offerings.json";

type Campus = { scorecard_id?: number | null; locale_type?: string | null };
type Setting = "city" | "suburb" | "town" | "rural";
type CitySize = "large_city" | "midsize_city" | "small_city";
type Locale = { setting: Setting; label: string; citySize?: CitySize };

const bySchool: Record<string, number> = snapshot.locales;

// NCES EDGE locale codes. City size measures the principal city. Suburban
// size measures the surrounding urban area. Town and rural codes measure
// proximity to urban areas, never whether a college dominates the community.
const codes: Partial<Record<number, Locale>> = {
  11: { setting: "city", label: "Large city", citySize: "large_city" },
  12: { setting: "city", label: "Midsize city", citySize: "midsize_city" },
  13: { setting: "city", label: "Small city", citySize: "small_city" },
  21: { setting: "suburb", label: "Suburb in a large urban area" },
  22: { setting: "suburb", label: "Suburb in a midsize urban area" },
  23: { setting: "suburb", label: "Suburb in a small urban area" },
  31: { setting: "town", label: "Town near a larger urban area" },
  32: { setting: "town", label: "Town farther from a larger urban area" },
  33: { setting: "town", label: "Remote town" },
  41: { setting: "rural", label: "Rural fringe" },
  42: { setting: "rural", label: "Distant rural area" },
  43: { setting: "rural", label: "Remote rural area" },
};

const broad: Record<Setting, Locale> = {
  city: { setting: "city", label: "City" },
  suburb: { setting: "suburb", label: "Suburb" },
  town: { setting: "town", label: "Town" },
  rural: { setting: "rural", label: "Rural" },
};

function resolveLocale(campus: Campus): Locale | "conflict" | null {
  const key = campus.locale_type?.trim().toLowerCase();
  const fallback = key && Object.hasOwn(broad, key) ? broad[key as Setting] : null;
  const detail = campus.scorecard_id ? codes[bySchool[campus.scorecard_id]] : null;
  if (detail && fallback && detail.setting !== fallback.setting) return "conflict";
  return detail ?? fallback;
}

export function campusSetting(campus: Campus): Setting | null {
  const locale = resolveLocale(campus);
  return locale === "conflict" ? null : locale?.setting ?? null;
}

export function citySize(campus: Campus): CitySize | null {
  const locale = resolveLocale(campus);
  return locale === "conflict" ? null : locale?.citySize ?? null;
}

export function settingLabel(campus: Campus): string | null {
  const locale = resolveLocale(campus);
  return locale === "conflict" ? null : locale?.label ?? null;
}

/** The interview accepts any selected setting. An unresolved alternative
 * keeps the school eligible even when another selected option conflicts. */
export function settingVerdict(campus: Campus, picks: readonly string[]): { status: ListFitStatus; reason: string } {
  if (!picks.length || picks.includes("flexible")) return { status: "flexible", reason: "No setting preference." };
  const locale = resolveLocale(campus);
  if (locale === "conflict") return { status: "verify", reason: "Check the campus setting. The sources disagree." };
  if (!locale) return { status: "unknown", reason: "Campus setting is not in the catalog." };

  const { setting, label, citySize: size } = locale;
  const reason = setting === "city" ? `${label} campus.` : `${label}.`;
  if (setting === "city") {
    const big = picks.includes("big_city"), small = picks.includes("small_city");
    if (big && small) return { status: "match", reason };
    if (!size && (big || small)) return { status: "verify", reason: "Check the city size for this campus." };
    if (size && (size === "large_city" ? big : small)) return { status: "match", reason };
  } else if (picks.includes(setting)) {
    return { status: "match", reason };
  }
  if (picks.includes("college_town") && (setting === "city" || setting === "town")) {
    return { status: "verify", reason: "Check whether the college is at the center of the local community." };
  }
  return { status: "mismatch", reason };
}
