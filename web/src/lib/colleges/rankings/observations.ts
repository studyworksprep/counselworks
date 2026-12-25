import { rejectPage, type PageDiagnostic } from "../discovery/diagnostics";
import { rankingUrl } from "../discovery/ranking-pages";
import { discoveryCampuses } from "../discovery/targets";
import type { DiscoveryCampus, DiscoveryPage } from "../discovery/types";
import { fresh, sha256, sourceReviewRow, type Observation, type Review } from "../official/catalog";
import type { SourceReviewRow } from "../official/types";
import { claimKey, claimSchema, detailSchema, normalize, topics, verifyClaim, type RankingClaim, type RankingDetail } from "./claims";
import { rankingProviders, type RankingProvider, type UniversityRankingLink } from "./publishers";

export type RankingCheck = Observation & {
  scorecard_id: number; source_url: string; category: string; evidence: string;
  context_digest: string | null; ranking: unknown; title: string; summary: string;
};
export type RankingPublication = {
  source_id: string; scorecard_id: number; source_url: string; checked_at: string;
  provider: RankingProvider; edition: number; topic: string | null;
};

function observationId(unit: number, url: string, detail: RankingDetail) {
  // The value is deliberately absent. A correction revises the same claim.
  return "ranking-" + unit + "-" + sha256(JSON.stringify([url, claimKey(detail)])).slice(0, 24);
}

function version(id: string, ranking: RankingDetail, evidence: string, digest: string) {
  // detailSchema also restores canonical key order after JSONB storage.
  return sha256(JSON.stringify([id, detailSchema.parse(ranking), evidence, digest]));
}

const reviewIssue = "Check the campus, publisher, edition, comparison group and result. Approval shares the university link and eligible topics only.";
function describe(ranking: RankingDetail) {
  const { provider, edition, category, group, program, value, tied } = ranking;
  return {
    title: [rankingProviders[provider].name, edition, category].join(" · "),
    summary: [value + (tied ? " (tie)" : ""), group, program].filter(Boolean).join(" · "),
  };
}

export function buildRankingObservation(campus: DiscoveryCampus, claim: RankingClaim, page: DiscoveryPage, now = Date.now(), diagnostic?: PageDiagnostic) {
  const pinned = discoveryCampuses.get(campus.unitId);
  if (!pinned || rankingUrl(pinned, page.url)?.href !== page.url) return null;
  const parsed = claimSchema.safeParse(claim);
  if (!parsed.success) return null;
  const { page: pageIndex, attribution, evidence, ...ranking } = parsed.data;
  const year = new Date(now).getUTCFullYear();
  if (pageIndex < 0 || pageIndex >= 4 || ranking.edition < year - 1 || ranking.edition > year + 1) {
    rejectPage(diagnostic, "Page or edition outside the supported range.");
    return null;
  }
  const anchor = normalize(attribution), quote = normalize(evidence);
  const digest = verifyClaim(pinned, page, ranking, anchor, quote, diagnostic);
  if (!digest) return null;
  const id = observationId(campus.unitId, page.url, ranking);
  const excerpts = anchor + "\n" + quote;
  return {
    source_id: id, scorecard_id: campus.unitId, source_url: page.url, category: "ranking" as const,
    ranking, ...describe(ranking), evidence: excerpts, context_digest: digest,
    academic_year: null, field_id: null, source_version: version(id, ranking, excerpts, digest),
    checked_at: new Date(now).toISOString(), status: "review" as const, issue: reviewIssue,
  };
}

function readRanking(row: RankingCheck) {
  const campus = discoveryCampuses.get(row.scorecard_id);
  const parsed = detailSchema.safeParse(row.ranking);
  if (!campus || row.category !== "ranking" || !row.context_digest || !parsed.success ||
      rankingUrl(campus, row.source_url)?.href !== row.source_url) return null;
  const detail = parsed.data;
  if (row.source_id !== observationId(campus.unitId, row.source_url, detail) ||
      row.source_version !== version(row.source_id, detail, row.evidence, row.context_digest)) return null;
  return { campus, detail };
}

export function recheckRanking(row: RankingCheck, page: DiscoveryPage | null, now = Date.now()) {
  const source = readRanking(row);
  const stamp = { checked_at: new Date(now).toISOString() };
  if (!page) return { ...stamp, status: "unavailable", issue: "Couldn’t read the university announcement. The next check will retry." };
  const [anchor, evidence, extra] = row.evidence.split("\n");
  if (!source || !anchor || !evidence || extra !== undefined || page.url !== row.source_url ||
      verifyClaim(source.campus, page, source.detail, anchor, evidence) !== row.context_digest) {
    return { ...stamp, status: "changed", issue: "The announcement or supporting passage changed. Await fresh evidence." };
  }
  return { ...stamp, status: "review", issue: reviewIssue };
}

export function rankingReviewRows(checks: RankingCheck[], decisions: Review[], now = Date.now()) {
  const byId = new Map(decisions.map((r) => [r.source_id, r]));
  const rows: SourceReviewRow[] = [];
  for (const row of checks) {
    if (row.category !== "ranking" || row.status === "verified") continue;
    const source = readRanking(row);
    if (!source) continue;
    const { campus, detail } = source;
    const item = sourceReviewRow({
      id: row.source_id, unitId: campus.unitId, category: "ranking", url: row.source_url,
      ...describe(detail), evidence: row.evidence, academicYear: null,
    }, campus.name, row, byId.get(row.source_id), now);
    rows.push({ ...item, discovered: true, ranking: detail });
  }
  return rows;
}

// RPC deliberately omits the numeric result, raw quote, model-written labels
// and review metadata. Construct a new projection even if extra fields arrive.
export function rankingLinks(rows: RankingPublication[], now = Date.now()) {
  const byUnit = new Map<number, UniversityRankingLink[]>();
  const links = new Map<string, UniversityRankingLink>();
  for (const { source_id, scorecard_id: unitId, source_url: url, provider, edition, checked_at: checkedAt, topic } of rows) {
    const campus = discoveryCampuses.get(unitId);
    if (!campus || !/^ranking-\d{6}-[0-9a-f]{24}$/.test(source_id) || !source_id.startsWith("ranking-" + unitId + "-") ||
        !Object.hasOwn(rankingProviders, provider) || !Number.isInteger(edition) || edition < 2000 ||
        edition > new Date(now).getUTCFullYear() + 1 || !fresh(checkedAt, now) || rankingUrl(campus, url)?.href !== url) continue;
    const key = JSON.stringify([unitId, provider, edition, url]);
    let link = links.get(key);
    if (!link) {
      link = { unitId, provider, edition, url, checkedAt, topics: [] };
      links.set(key, link);
      const current = byUnit.get(unitId) ?? [];
      current.push(link);
      byUnit.set(unitId, current);
    }
    if (Date.parse(checkedAt) < Date.parse(link.checkedAt)) link.checkedAt = checkedAt;
    if (topic && topics.some((name) => name === topic) && !link.topics?.includes(topic)) link.topics?.push(topic);
  }
  return byUnit;
}
