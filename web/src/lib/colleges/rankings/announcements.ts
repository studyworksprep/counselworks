import type { DiscoveryCampus } from "../discovery/types";
import type { RankingClaim } from "./claims";

// Recover short, explicit results from a campus's own U.S. News announcement.
// These are candidate quotes only. The same strict publication, uniqueness,
// proximity, tie, edition and campus checks and staff review still apply.
function nationalAnnouncements(campus: DiscoveryCampus, page: number, title: string, text: string): RankingClaim[] {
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

// In list announcements the number of members is not a placement. Require
// the exact campus, cohort, publisher and list name together on every check.
const membership = /^ is among the [1-9]\d{0,2} (public|private) universities (on Forbes[’'] (20\d\d) [“"]The New Ivies[”"] list)\b/;
export function newIviesMembership(campus: DiscoveryCampus, evidence: string) {
  if (!evidence.startsWith(campus.name)) return null;
  const rest = evidence.slice(campus.name.length);
  const match = rest.match(membership);
  if (!match || match[0] !== rest) return null;
  return { group: match[1] === "public" ? "Public universities" : "Private universities",
    attribution: match[2], edition: Number(match[3]) };
}

// Match official releases that name the campus in full and then use its
// initials. Take both values and both excerpts from the supplied source.
function publicAnnouncements(campus: DiscoveryCampus, page: number, title: string, text: string) {
  const results: RankingClaim[] = [];
  const initials = campus.name.split(/\s+/).filter((w) => /^[A-Z]/.test(w)).map((w) => w[0]).join("");
  const subject = (s: string) => initials.length >= 2 && s === initials;
  const campusStart = text.indexOf(campus.name);
  if (campusStart < 0 || !(title.includes(campus.name) || title.split(/\W+/).some(subject))) return results;
  const common = { page, program: null, tied: null, category: "Public Universities", group: "Public universities" };

  // A single sentence can give the public placement and a different overall
  // placement. Keep separate, contiguous excerpts with one number apiece.
  const editions = [...text.matchAll(/\b(20\d\d) U\.?S\.? News(?: (?:&|and) World Report)? [“"]?Best Colleges[”"]? rankings\b/g)];
  if (editions.length === 1 && /\bU\.?S\.? News\b/i.test(title)) {
    const anchor = editions[0];
    const start = text.lastIndexOf(campus.name, anchor.index);
    const lead = start < 0 ? "" : text.slice(start + campus.name.length, anchor.index);
    const after = text.slice(anchor.index + anchor[0].length, anchor.index + 650);
    const pair = after.match(/\bU\.?S\.? News rankings, (([A-Z]{2,8}) placed No\.\s*([1-9]\d{0,3}) among public universities) (and ([1-9]\d{0,3})(?:st|nd|rd|th) overall)(?=[.!](?: |$)|$)/);
    const other = /\b(?:university|college|campus|previous(?:ly)?|prior|earlier|last (?:year|season)|former(?:ly)?|graduate|online|global|Forbes|TIME|Niche|Money|Princeton Review|tie|tied|20\d\d)\b/i;
    if (lead.length <= 200 && /public universities,? (?:according to|in) (?:the )?$/i.test(lead) &&
        pair && subject(pair[2]) && !other.test(lead + " " + after.slice(0, pair.index))) {
      const report = { ...common, provider: "usnews" as const, edition: Number(anchor[1]), attribution: anchor[0] };
      results.push({ ...report, evidence: pair[1], value: "#" + pair[3] },
        { ...report, category: "Best Colleges", group: "Overall", evidence: pair[4], value: "#" + pair[5] });
    }
  }

  // The edition validator checks the printed end year, including short ranges.
  for (const part of text.split(campus.name).slice(1)) {
    const list = part.match(membership);
    if (list) {
      const evidence = campus.name + list[0];
      const item = newIviesMembership(campus, evidence);
      if (item) results.push({ ...common, ...item, provider: "forbes", category: "The New Ivies", evidence, value: "Listed" });
    }
    const time = part.match(/^( (?:has been |was )?ranked No\.\s*([1-9]\d{0,3}) among public universities) in the (?:inaugural )?(TIME magazine [“"]America[’']s Best Colleges of (20\d\d)[-–—](?:20)?\d\d[”"] ranking)\b/);
    if (time) results.push({ ...common, provider: "time", edition: Number(time[4]) + 1, value: "#" + time[2],
      attribution: time[3], evidence: campus.name + time[1] });
  }
  // A roundup may repeat the result from a dedicated TIME release. Its
  // attribution overlaps the result, and must itself name the edition.
  for (const match of text.matchAll(/\b(TIME magazine ranked ([A-Z]{2,8}) No\.\s*([1-9]\d{0,3}) among public universities) in its (?:inaugural )?[“"]America[’']s Best Colleges of (20\d\d)[-–—](?:20)?\d\d[”"] ranking\b/g)) {
    if (subject(match[2]) && match.index > campusStart) {
      results.push({ ...common, provider: "time", edition: Number(match[4]) + 1, value: "#" + match[3],
        attribution: match[0], evidence: match[1] });
    }
  }
  return results;
}

export function announcementClaims(campus: DiscoveryCampus, page: number, title: string, text: string) {
  return [...nationalAnnouncements(campus, page, title, text), ...publicAnnouncements(campus, page, title, text)];
}
