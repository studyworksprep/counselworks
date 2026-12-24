import { opportunityLabel } from "../opportunities";
import { createHash } from "node:crypto";
import { matchPrograms } from "../ipeds-programs";
import contexts from "./context.json";
import { campuses, officialSources } from "./manifest";
import type { CheckStatus, OfficialFact, OfficialSource, ReviewableSource, SourceReviewRow } from "./types";

const fingerprints: Record<string, string> = contexts;
export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
export const sourceContext = (source: OfficialSource) => fingerprints[source.id];

export function reportedMajor(s: OfficialSource) {
  return s.category === "major" && !!s.field &&
    matchPrograms({ options: [s.field], unsure: false }, s.unitId).reported.length > 0;
}

// Bind the approval to the exact claim, citation and surrounding passage,
// independent of serialization order or the date the worker last ran.
export function sourceVersion(s: OfficialSource) {
  return sha256(JSON.stringify([s.id, s.unitId, s.category, s.field, s.title, s.summary,
    s.url, s.academicYear, s.evidence, sourceContext(s), reportedMajor(s)]));
}

const sources = new Map(officialSources.map((s) => [s.id, s]));
const day = 86_400_000;
export type Publication = { source_id: string; source_version: string; checked_at: string };
export type Observation = Publication & { status: CheckStatus; issue: string; revision: string };
export type Review = {
  source_id: string; revision: string; review_id: string;
  reviewed_at: string; decision: NonNullable<SourceReviewRow["decision"]>;
};

// A dated edition stops serving as current evidence after the end of its
// academic year, even if a university leaves an archived page in place.
export function currentEdition(source: Pick<OfficialSource, "academicYear">, now: number) {
  if (!source.academicYear) return true;
  const start = Number(source.academicYear.slice(0, 4));
  return now >= Date.UTC(start, 6, 1) && now < Date.UTC(start + 1, 6, 1);
}

export function fresh(date: string, now: number) {
  const age = now - Date.parse(date);
  return age >= 0 && age <= 30 * day;
}

// Only the publication RPC decides which records the caller may see.
// Rejoin locally so a removed or edited source cannot publish old approvals.
export function publishedFacts(rows: Publication[], now = Date.now()) {
  const byUnit = new Map<number, OfficialFact[]>();
  for (const row of rows) {
    const source = sources.get(row.source_id);
    if (!source || !currentEdition(source, now) || row.source_version !== sourceVersion(source) || !fresh(row.checked_at, now)) continue;
    const facts = byUnit.get(source.unitId) ?? [];
    const { id, unitId, category, field, title, summary, url, academicYear } = source;
    facts.push({ id, unitId, category, field, title, summary, url, academicYear, checkedAt: row.checked_at });
    byUnit.set(source.unitId, facts);
  }
  return byUnit;
}

export function sourceReviewRows(checks: Observation[], decisions: Review[], now = Date.now()): SourceReviewRow[] {
  const current = new Map(checks.map((check) => [check.source_id, check]));
  const previous = new Map(decisions.map((decision) => [decision.source_id, decision]));
  return officialSources.map((source) => {
    const raw = current.get(source.id);
    const check = raw?.source_version === sourceVersion(source) ? raw : undefined;
    return sourceReviewRow(source, campuses.get(source.unitId)!.name, check, previous.get(source.id), now);
  });
}

export function sourceReviewRow(
  source: ReviewableSource, college: string, check: Observation | undefined, prior: Review | undefined, now: number,
): SourceReviewRow {
  const outdated = !currentEdition(source, now);
  const status = !check ? "pending" : outdated || !fresh(check.checked_at, now) ? "expired" : check.status;
  const decision = prior && (prior.decision === "hidden" || prior.revision === check?.revision)
    ? prior.decision : null;
  const published = decision !== "hidden" && (status === "verified" || (decision === "approved" && status === "review"));
  return {
    ...source, college, status, matchingField: source.category === "ranking" ? undefined : opportunityLabel(source),
    checkedAt: check?.checked_at ?? null, revision: check?.revision ?? null,
    issue: outdated ? "This catalog edition is outside the current academic year." : status === "expired" ? "The last check is over 30 days old." : check?.issue ?? "",
    decision, reviewId: prior?.review_id ?? null, reviewedAt: decision && prior ? prior.reviewed_at : null,
    published, needsReview: !published && status !== "pending" && (decision !== "hidden" || prior?.revision !== check?.revision),
  };
}

export function dueSources(checks: Observation[], now = Date.now()) {
  const byId = new Map(checks.map((check) => [check.source_id, check]));
  return officialSources.filter((source) => {
    const check = byId.get(source.id);
    if (!check || check.source_version !== sourceVersion(source)) return true;
    const interval = check.status === "unavailable" || check.status === "changed" ? day : 7 * day;
    return Date.parse(check.checked_at) <= now - interval;
  });
}
