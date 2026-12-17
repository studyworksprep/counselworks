// Public snapshot by UNITID. IPEDS 2024–25 C2025_A first majors with
// bachelor's completions (AWLEVEL 5, CTOTALT > 0, excluding summary 99),
// grouped under their four-digit CIP 2020 titles. Only UNITID 455257 uses
// a 2023–24 IPEDS field (3802). IPEDS HD2025 NPRICURL
// supplies the screened calculator links. See PR #112 for pinned sources.
// Keep this module on the server. No raw catalog or student data is sent
// to the comparison picker. Historical fields cannot establish direct entry.
import snapshot from "./college-research-data.json";

const fields: Record<string, string> = snapshot.fields;
const bySchool: Record<string, string[]> = snapshot.bySchool;
const calculators: Record<string, string> = snapshot.calculators;

export function fieldsFor(scorecardId: number | null, priority?: readonly string[]): string[] {
  if (!scorecardId) return [];
  const codes = bySchool[scorecardId] ?? [];
  const selected = priority ? priority.filter((code) => codes.includes(code)) : codes;
  return selected.map((code) => fields[code]).filter(Boolean);
}

export function websiteFor(value: string | null): string | null {
  if (!value || !/^https:\/\/(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[/?#]|$)/i.test(value)) return null;
  try {
    const url = new URL(value);
    return url.username || url.password || url.hostname.endsWith(".local") ? null : url.href;
  } catch {
    return null;
  }
}

export function calculatorFor(scorecardId: number | null): string | null {
  const url = scorecardId && websiteFor(calculators[scorecardId]);
  if (!url) return null;
  const host = new URL(url).hostname;
  return /\.(edu|texas\.gov)$/.test(host) ||
    /(^|\.)(ruffalonl\.com|clearcostcalculator\.com|aidcalc\.cloud|studentaidcalculator\.com|meadowfi\.com|virtueanalytics\.com|collegeboard\.org|shoppingsheet\.com|collegepricecalculator\.com|aidcalculator\.com|collegeraptor\.com|rewiretech\.com|noellevitz\.com|wbnpc\.com)$/.test(host)
    ? url : null;
}
