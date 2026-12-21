import { parse } from "next/dist/compiled/node-html-parser";
import { campuses } from "./manifest";
import { currentEdition, reportedMajor, sha256, sourceContext, sourceVersion } from "./catalog";
import type { CheckStatus, OfficialSource } from "./types";

const maximumBytes = 2 * 1024 * 1024;
const normalize = (text: string) => text.replace(/\s+/g, " ").trim();

export function eligibleUrl(source: OfficialSource) {
  const domain = campuses.get(source.unitId)?.domain;
  if (!domain) return false;
  const url = new URL(source.url);
  return url.protocol === "https:" && !url.username && !url.password && !url.port && !url.hash
    && (url.hostname === domain || url.hostname.endsWith("." + domain));
}

// Bound decoded content even when the server compresses it or omits Content-Length.
async function readHtml(response: Response) {
  if (!response.ok || !/^text\/html\b/i.test(response.headers.get("content-type") ?? "") ||
      Number(response.headers.get("content-length")) > maximumBytes || !response.body) {
    await response.body?.cancel();
    throw new Error("Expected a public HTML page");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let html = "", size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return html + decoder.decode();
      size += value.byteLength;
      if (size > maximumBytes) throw new Error("Page too large");
      html += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
}

// A quote alone can survive a qualification or a negation just outside it.
// Bind to the surrounding text as well. Never persist raw HTML or page instructions.
export function extractPassage(source: OfficialSource, html: string) {
  const root = parse(html);
  for (const element of root.querySelectorAll("script,style,nav,footer,template,noscript,svg")) element.remove();
  const fullText = normalize(root.structuredText);
  for (const element of root.querySelectorAll("header")) element.remove();
  const text = normalize(root.structuredText);
  const quote = normalize(source.evidence);
  const start = text.indexOf(quote);
  if (!quote || start < 0 || text.indexOf(quote, start + 1) !== -1) return null;
  if (source.academicYear) {
    const [year, end] = source.academicYear.split("–");
    const edition = new RegExp("\\b" + year + "\\s*[-–—]\\s*(?:20)?" + end + "\\b");
    if (!edition.test(fullText)) return null;
  }
  const context = text.slice(Math.max(0, start - 90), start + quote.length + 90);
  return { evidence: text.slice(start, start + quote.length), fingerprint: sha256(context) };
}

export function disposition(source: OfficialSource): { status: CheckStatus; issue: string } {
  if (source.category === "entry") return { status: "review", issue: "Confirm which applicants and majors this policy covers." };
  if (source.category === "scholarship") return { status: "review", issue: "Check the current award terms and eligibility." };
  if (source.category === "major" && !reportedMajor(source)) {
    return { status: "review", issue: "IPEDS has no exact match. Confirm the bachelor’s program and campus." };
  }
  return { status: "verified", issue: "" };
}

export async function checkOfficialSource(source: OfficialSource, request: typeof fetch = fetch, inspect?: (digest: string) => void) {
  const row = {
    source_id: source.id, scorecard_id: source.unitId, source_url: source.url,
    category: source.category, title: source.title, summary: source.summary, field_id: source.field ?? null,
    academic_year: source.academicYear, source_version: sourceVersion(source), checked_at: new Date().toISOString(),
  };
  if (!eligibleUrl(source)) throw new Error("Invalid official source configuration");
  if (!currentEdition(source, Date.now())) {
    return { ...row, status: "changed" as const, evidence: "", issue: "Check the current academic year." };
  }
  try {
    const response = await request(source.url, {
      redirect: "error", cache: "no-store", credentials: "omit", signal: AbortSignal.timeout(12000),
      headers: { Accept: "text/html", "User-Agent": "CounselworksCollegeResearch/1.0 (+https://counselworks.io)" },
    });
    const passage = extractPassage(source, await readHtml(response));
    if (passage) inspect?.(passage.fingerprint);
    if (!passage || passage.fingerprint !== sourceContext(source)) {
      return { ...row, status: "changed" as const, evidence: "",
        issue: "The quoted passage, its context or the catalog year changed. Review the official page before updating the source." };
    }
    return { ...row, ...disposition(source), evidence: passage.evidence };
  } catch {
    return { ...row, status: "unavailable" as const, evidence: "", issue: "Couldn’t read the official page. The next check will retry." };
  }
}
