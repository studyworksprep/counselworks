import type { DiscoveryCampus } from "../discovery/types";
import type { RankingClaim } from "./claims";

// Recover short, explicit results from a campus's own U.S. News announcement.
// These are candidate quotes only. The same strict publication, uniqueness,
// proximity, tie, edition and campus checks and staff review still apply.
export function announcementClaims(campus: DiscoveryCampus, page: number, title: string, text: string): RankingClaim[] {
  const shortName = campus.name.replace(/ (University|College)$/, "");
  if (!title.includes(shortName) || !/\bU\.?S\.? News\b/i.test(title) ||
      !/\bnational universities\b/i.test(title)) return [];
  const matches = [...text.matchAll(/\bU\.?S\.? News(?: (?:&|and) World Report)?(?:[’']s)? (20\d\d) [“"]?Best Colleges[”"]?/gi)];
  if (matches.length !== 1) return [];
  const anchor = matches[0];
  const start = text.lastIndexOf(campus.name, anchor.index);
  if (start < 0 || anchor.index - start > 240) return [];
  const lead = text.slice(start, anchor.index);
  const overall = lead.match(/\b(?:national universities|nation[’']s (?:top )?universities),? (?:coming in |placing )?at No\.\s*([1-9]\d{0,3}) in $/i);
  if (!overall || /\b(?:university|college|campus)\b/i.test(lead.slice(campus.name.length)) ||
      /\b(?:tie|tied|previous|previously|formerly|past|last year|other|another)\b/i.test(lead)) return [];
  const results: RankingClaim[] = [];
  function candidate(category: string, group: string, match: RegExpMatchArray, program: string | null = null) {
    results.push({ page, provider: "usnews", attribution: anchor[0], edition: Number(anchor[1]),
      category, group, program, tied: null, value: "#" + match[1], evidence: match[0].trim() });
  }
  candidate("National Universities", "National universities", overall);
  // Stop at a change of edition, subject, publisher or ranking scope. Parse
  // separate clauses so identical placements in two categories stay distinct.
  const section = text.slice(anchor.index + anchor[0].length, anchor.index + 3000)
    .split(/\b(?:[A-Z]\w+ University|TIME)\b/)[0]
    .split(/\b(?:20\d\d (?:rankings|edition)|university of|another college|Forbes|Niche|Money|Princeton Review|graduate|previously|formerly|last year|tied|tie)\b/i)[0];
  const teaching = section.match(/\bNo\.\s*([1-9]\d{0,3}) for undergraduate teaching\b/i);
  const value = section.match(/\bNo\.\s*([1-9]\d{0,3}) for [“"]?best value\b/i);
  if (teaching) candidate("Undergraduate Teaching", "National universities", teaching);
  if (value) candidate("Best Value", "National universities", value);
  for (const program of ["Nursing", "Business", "Engineering"]) {
    const name = "undergraduate " + program + " program";
    const placement = section.match(new RegExp("No\\.\\s*([1-9]\\d{0,3}) spot for (?:its |the )?" + name + "\\b", "i"))
      ?? section.match(new RegExp(name + " ranked No\\.\\s*([1-9]\\d{0,3})\\b(?![.%]\\d|%|[-–]\\d)", "i"));
    if (placement) candidate("Undergraduate " + program, name.toLowerCase() + "s", placement, program);
  }
  return results;
}
