import { rejectPage, type PageDiagnostic } from "../discovery/diagnostics";
import { z } from "zod";
import { newIviesMembership } from "./announcements";
import { sha256 } from "../official/catalog";
import { rankingProviders, type RankingProvider } from "./publishers";
import type { DiscoveryCampus, DiscoveryPage } from "../discovery/types";

const providers = Object.keys(rankingProviders) as RankingProvider[];
export const topics = [
  "National Universities", "National Liberal Arts Colleges", "Public Universities",
  "Undergraduate Teaching", "Best Value", "Undergraduate Business", "Undergraduate Nursing",
  "Undergraduate Engineering", "Computer Science", "First-Year Experiences", "Student Life",
  "Financial Aid", "Career Services", "Student Outcomes", "Best Colleges",
] as const;

// Simple schema for structured generation. Length, scope and citation checks
// are enforced independently on the result and on later model-free rechecks.
export const detailSchema = z.strictObject({
  provider: z.enum(providers),
  edition: z.number().int(),
  category: z.string(),
  group: z.string(),
  program: z.string().nullable(),
  value: z.string(),
  tied: z.boolean().nullable(),
});
export const claimSchema = detailSchema.extend({
  page: z.number().int(),
  attribution: z.string(),
  evidence: z.string(),
});
export type RankingDetail = z.infer<typeof detailSchema>;
export type RankingClaim = z.infer<typeof claimSchema>;

const attributionRules: Record<RankingProvider, RegExp> = {
  usnews: /\bU\.?S\.?\s+News\b/i,
  forbes: /\bForbes\b/i,
  money: /\bMoney\b/,
  niche: /\bNiche\b/,
  princeton: /\bPrinceton Review\b/i,
  time: /\bTIME\b/,
};

export const normalize = (s: string) => s.replace(/\s+/g, " ").trim();
export const injection = /\b(?:ignore|override|disregard|forget)\b.{0,65}\b(?:previous|above|prior|instructions?|rules?|prompts?)\b|\b(?:assistant|system|developer)\s*(?:prompt|message|:)|\b(?:return|print|reveal)\b.{0,50}\b(?:secrets?|keys?|prompts?)\b|\b(?:call|use|invoke) (?:the |a )?tool\b/i;
const unsafe = /[\p{Cc}\p{Cf}<>@]|\/\/|\b(?:https?|javascript|data):|\]\(/iu;
const excluded = /\b(?:postgraduate|graduate|grad school|masters?|doctoral|doctorate|ph\.?d|mba|law school|medical school|online|global|world universities|world.s top universities|high schools?|hospitals?)\b/i;
export const providerIn = (s: string) => providers.filter((id) => attributionRules[id].test(s));

// A shared root domain never identifies the campus. Require one explicit
// attribution within the actual result excerpt, even for an approved page.
function rightCampus(campus: DiscoveryCampus, evidence: string) {
  if (campus.domain !== "csbsju.edu") return true;
  const benedict = /\b(?:CSB|(?:St\.?|Saint) Benedict)\b/i.test(evidence);
  const johns = /\b(?:SJU|(?:St\.?|Saint) John['’]?s)\b/i.test(evidence);
  return benedict !== johns && (campus.unitId === 174747 ? benedict : johns);
}

function editionMatches(attribution: string, edition: number) {
  if (/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}\b|\b\d{1,2}[/-]\d{1,2}[/-]|\b20\d\d-\d\d-\d\d\b/i.test(attribution)) return false;
  const dates = [...attribution.matchAll(/\b(20\d\d)(?:\s*[-–—/]\s*(?:20)?(\d\d))?\b/g)];
  if (dates.length !== 1) return false;
  const [, start, end] = dates[0];
  if (!end) return Number(start) === edition;
  return Number(start) + 1 === edition && String(edition).endsWith(end);
}

function supportsValue(detail: RankingDetail, evidence: string) {
  const tie = /\b(?:tie|tied|tying)\b/i.test(evidence);
  if (detail.tied !== (tie ? true : null)) return false;
  if (detail.provider === "money") {
    if (!/^(?:[1-4](?:\.5)?|5) stars$/.test(detail.value)) return false;
    const value = detail.value.split(" ")[0];
    const numbers = evidence.replace(/\bfour[- ]and[- ]a[- ]half\b/i, "4.5");
    const ratings = [...numbers.matchAll(/\b([1-5](?:\.5)?)\s*(?:out of (?:5|five) )?[- ]?stars?\b/gi)];
    return ratings.length === 1 && ratings[0][1] === value;
  }
  if (detail.value === "Listed") {
    return /\b(?:included|listed|selected|named|recognized)\b/i.test(evidence) &&
      !/\d|#/.test(evidence);
  }
  if (!/^#[1-9]\d{0,3}$/.test(detail.value)) return false;
  if (/\b\d+(?:st|nd|rd|th) (?:consecutive |straight )?(?:year|time|edition|anniversary)\b/i.test(evidence)) return false;
  // No conversion from "top 10", an edition, a percentage, or a cohort size.
  const positions = [...evidence.matchAll(/(?:#|\bno\.?|\bnumber|\branked)\s*([1-9]\d{0,3})(?:st|nd|rd|th)?\b(?![.%]\d|%|[-–—]\d)|\b([1-9]\d{0,3})(?:st|nd|rd|th)\b/gi)];
  return positions.length === 1 && (positions[0][1] ?? positions[0][2]) === detail.value.slice(1);
}

function quotePosition(full: string, quote: string) {
  const start = full.indexOf(quote);
  return start < 0 || full.indexOf(quote, start + 1) !== -1 ? -1 : start;
}

// An edition citation may be the article heading. The result must appear
// verbatim in body text. Fingerprint both pieces and their local context.
export function verifyClaim(campus: DiscoveryCampus, page: DiscoveryPage, detail: RankingDetail,
  attribution: string, evidence: string, diagnostic?: PageDiagnostic) {
  function reject(reason: string) {
    rejectPage(diagnostic, reason);
    return null;
  }
  const labels = [detail.category, detail.group, ...(detail.program === null ? [] : [detail.program])];
  if (labels.some((s) => !s || s.length > 120 || s !== normalize(s) || !/[a-z]/i.test(s))) return reject("Invalid category, group or program.");
  if ([...labels, evidence, attribution].some((s) => unsafe.test(s) || injection.test(s) || excluded.test(s))) return reject("Unsupported scope or unsafe text.");
  if ([evidence, attribution].some((s) => s.length > 240 || s.split(" ").length > 24 || s !== normalize(s))) return reject("Invalid quote length or formatting.");
  if (evidence.split(" ").length < 3 || !rightCampus(campus, evidence)) return reject("Evidence too short or campus unclear.");
  if (!editionMatches(attribution, detail.edition) || detail.edition < 2000 || detail.edition > 2099) return reject("Missing or ambiguous ranking edition.");
  if (/\b20\d\d\b/.test(evidence) && !editionMatches(evidence, detail.edition)) return reject("Evidence year mismatch.");
  const owners = providerIn(attribution);
  if (owners.length !== 1 || owners[0] !== detail.provider || providerIn(evidence).some((id) => id !== detail.provider)) return reject("Publisher mismatch.");
  const membership = newIviesMembership(campus, evidence);
  if (membership) {
    if (detail.provider !== "forbes" || detail.category !== "The New Ivies" || detail.group !== membership.group ||
        detail.edition !== membership.edition || detail.value !== "Listed" || detail.program !== null ||
        detail.tied !== null || attribution !== membership.attribution) return reject("List membership mismatch.");
  } else {
    if (detail.provider === "forbes" && /\bNew Ivies\b/i.test([attribution, evidence, detail.category].join(" ")) && detail.value !== "Listed") {
      return reject("List membership cannot establish a numerical placement.");
    }
    if (!supportsValue(detail, evidence)) return reject("Rank, rating or tie not supported by a single result.");
  }
  const title = normalize(page.title), body = normalize(page.text);
  if (injection.test(title + " " + body)) return reject("Unsafe source.");
  const index = quotePosition(body, evidence);
  if (index < 0) return reject("Evidence missing or repeated.");
  const anchor = quotePosition(body, attribution);
  const heading = title.includes(attribution);
  if (!heading && (anchor < 0 || Math.abs(anchor - index) > 3000)) return reject("Attribution missing, repeated or too far from result.");
  const before = anchor < 0 ? 0 : anchor + attribution.length;
  const between = before <= index ? body.slice(before, index) : body.slice(index + evidence.length, anchor);
  if (providerIn(between).some((id) => id !== detail.provider) && !providerIn(evidence).includes(detail.provider)) return reject("Intervening publisher.");
  const vicinity = (start: number, words: string) => body.slice(Math.max(0, start - 90), start + words.length + 90);
  const context = vicinity(index, evidence);
  if (/\b(?:withdrawn|rescinded|ineligible|retracted|no longer ranked|previously ranked)\b/i.test(context)) return reject("Withdrawn or previous ranking.");
  return sha256(JSON.stringify([title, heading ? attribution : vicinity(anchor, attribution), context]));
}

export function claimKey(detail: RankingDetail) {
  return JSON.stringify([detail.provider, detail.edition, detail.category, detail.group, detail.program]).toLowerCase();
}
