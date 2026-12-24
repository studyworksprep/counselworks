import { opportunityLabel, proposeOpportunity } from "../opportunities";
import { cdsFor, editionLabel } from "../cds";
import {
  currentEdition, fresh, reportedMajor, sha256, sourceReviewRow,
  type Observation, type Publication, type Review,
} from "../official/catalog";
import { extractPassage } from "../official/check";
import { officialSources } from "../official/manifest";
import type { OfficialSource, OfficialFact, SourceReviewRow } from "../official/types";
import { publicUrl } from "./pages";
import { eligibleCampuses } from "./targets";
import { fields, pageEdition } from "./validation";
import type { Candidate, DiscoveryCampus, DiscoveryPage } from "./types";

type Citation = {
  scorecard_id: number; source_url: string; category: OfficialSource["category"];
  field_id: string | null; title: string; summary: string; academic_year: string | null;
};
export type DiscoveryPublication = Publication & Citation;
export type DiscoveryCheck = Observation & Citation & { evidence: string; context_digest: string | null };
export const checkColumns = "source_id,source_version,scorecard_id,source_url,category,field_id,title,summary,academic_year,checked_at,revision,status,issue,evidence,context_digest";

export const discoveryId = (unitId: number, url: string) => "discover-" + unitId + "-" + sha256(url).slice(0, 24);
export function eligiblePage(unitId: number, url: string) {
  const campus = eligibleCampuses.get(unitId);
  return !!campus && publicUrl(campus, url)?.href === url && !officialSources.some((s) => s.url === url);
}

// These comparisons help a reviewer evaluate the claim. Even corroborated
// discoveries require a human decision before contributing to a match.
function comparison(source: OfficialSource) {
  if (source.category === "major") {
    return reportedMajor(source)
      ? "IPEDS reports this field. Confirm that the current bachelor’s program matches the cited major."
      : "No exact IPEDS match. Confirm the campus, degree level and field before using this major for matching.";
  }
  if (source.category === "entry") return "Confirm the program and applicants covered. For research only.";
  if (source.category === "campus") return "Confirm that the activity is current and open to undergraduates on this campus.";
  const aid = cdsFor(source.unitId)?.aid;
  const finding = aid?.academic === undefined
    ? "No comparable Common Data Set entry for academic criteria."
    : "The " + editionLabel(aid.edition) + " Common Data Set " +
      (aid.academic ? "lists" : "does not list") + " academics as a factor for non-need awards.";
  return finding + " Verify the named award and eligibility on the official page.";
}

// Recompute from fields the publication RPC can return. The DB separately
// binds the private quote and context digest to the approval via revision.
function version(s: OfficialSource) {
  return sha256(JSON.stringify([s.id, s.unitId, s.url, s.category, s.field, s.title, s.summary, s.academicYear, comparison(s)]));
}

function readSource(row: DiscoveryPublication, evidence = ""): OfficialSource | null {
  const { scorecard_id: unitId, source_url: url, source_id: id } = row;
  if (!eligiblePage(unitId, url) || discoveryId(unitId, url) !== id) return null;
  return { id, unitId, url, evidence, category: row.category, field: row.field_id ?? undefined,
    title: row.title, summary: row.summary, academicYear: row.academic_year };
}

export function buildObservation(campus: DiscoveryCampus, candidate: Candidate, page: DiscoveryPage, now = Date.now()) {
  const { unitId } = campus;
  if (!eligiblePage(unitId, page.url) || !currentEdition(candidate, now) || pageEdition(page) !== candidate.academicYear) return null;
  const { title, summary, category, academicYear, evidence } = candidate;
  // Category namespaces field_id. A tag change invalidates the revision
  // exactly like a change in the academic field of a major.
  const field = category === "campus" || category === "scholarship"
    ? proposeOpportunity(category, evidence) : candidate.field;
  const source: OfficialSource = {
    id: discoveryId(unitId, page.url), unitId, url: page.url, title, summary, category,
    field: field ?? undefined, academicYear, evidence,
  };
  const passage = extractPassage(source, page.html);
  if (!passage) return null;
  return {
    source_id: source.id, scorecard_id: unitId, source_url: page.url, category, field_id: field, title, summary,
    academic_year: academicYear, evidence: passage.evidence, context_digest: passage.fingerprint,
    source_version: version(source), checked_at: new Date(now).toISOString(),
    status: "review" as const, issue: comparison(source),
  };
}

export function recheckObservation(row: DiscoveryCheck, page: DiscoveryPage | null, now = Date.now()) {
  const source = readSource(row, row.evidence);
  if (!source || !row.context_digest) return null;
  const stamp = { checked_at: new Date(now).toISOString(), source_version: version(source) };
  // An old approval with no tag stays untagged. A changed interpretation
  // of a previously tagged quotation needs a new observation and review.
  if (source.field && (source.category === "campus" || source.category === "scholarship") &&
      proposeOpportunity(source.category, source.evidence) !== source.field) {
    return { ...stamp, status: "changed", issue: "The cited evidence no longer supports this preference. Await new evidence." };
  }
  if (!page) return { ...stamp, status: "unavailable", issue: "Couldn’t read the page. The next check will retry." };
  const passage = page.url === source.url && currentEdition(source, now) &&
    pageEdition(page) === source.academicYear && extractPassage(source, page.html);
  if (!passage || passage.fingerprint !== row.context_digest) {
    return { ...stamp, status: "changed", issue: "The citation, surrounding text or academic year changed. Await new evidence." };
  }
  return { ...stamp, status: "review", issue: comparison(source) };
}

export function discoveryReviewRows(checks: DiscoveryCheck[], reviews: Review[], now = Date.now()) {
  const decisions = new Map(reviews.map((r) => [r.source_id, r]));
  const result: SourceReviewRow[] = [];
  for (const row of checks) {
    if (!row.context_digest || row.status === "verified") continue;
    const source = readSource(row, row.evidence);
    if (!source) continue;
    const current = row.source_version === version(source) ? row : undefined;
    const item = sourceReviewRow(source, eligibleCampuses.get(source.unitId)!.name, current, decisions.get(source.id), now);
    const matchingField = source.category === "major" ? fields.find((f) => f.id === source.field)?.label : opportunityLabel(source);
    result.push({ ...item, discovered: true, matchingField });
  }
  return result;
}

export function addPublishedDiscoveries(byUnit: Map<number, OfficialFact[]>, rows: DiscoveryPublication[], now = Date.now()) {
  for (const row of rows) {
    const source = readSource(row);
    if (!source || version(source) !== row.source_version || !fresh(row.checked_at, now) || !currentEdition(source, now)) continue;
    const { id, unitId, category, field, title, summary, url, academicYear } = source;
    const facts = byUnit.get(unitId) ?? [];
    if (facts.some((f) => f.id === id || f.url === url)) continue;
    facts.push({ id, unitId, category, field, title, summary, url, academicYear, checkedAt: row.checked_at });
    byUnit.set(unitId, facts);
  }
  return byUnit;
}
