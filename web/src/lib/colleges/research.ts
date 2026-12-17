// Public research snapshot, keyed by the institution's federal UNITID.
// Keep this module on the server. No raw catalog or student data is sent
// to the comparison picker. Historical fields cannot establish direct entry.
import snapshot from "./college-research-data.json";

const fields: Record<string, string> = snapshot.fields;
const bySchool: Record<string, string[]> = snapshot.bySchool;
const calculators: Record<string, string> = snapshot.calculators;

export function fieldsFor(scorecardId: number | null): string[] {
  if (!scorecardId) return [];
  return (bySchool[scorecardId] ?? []).map((code) => fields[code]).filter(Boolean);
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
