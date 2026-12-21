import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { OfficialFacts } from "@/components/colleges/official-facts";
import { canReviewCollegeSources } from "@/lib/auth/authorize";
import { campuses, officialSources } from "@/lib/colleges/official/manifest";
import { checkOfficialSource, disposition, eligibleUrl, extractPassage } from "@/lib/colleges/official/check";
import {
  currentEdition, dueSources, publishedFacts, sourceContext, sourceReviewRows, sourceVersion, type Observation, type Review,
} from "@/lib/colleges/official/catalog";

const now = Date.parse("2026-12-21T13:00:00Z");
const day = 86_400_000;
const stamp = (age: number) => new Date(now - age * day).toISOString();
const source = (id: string) => officialSources.find((s) => s.id === id)!;
const cs = source("uf-cs");
const check: Observation = {
  source_id: cs.id, source_version: sourceVersion(cs), checked_at: stamp(1), status: "review", revision: "v1", issue: "Check campus",
};
const approval: Review = {
  source_id: cs.id, decision: "approved", revision: check.revision, reviewed_at: stamp(0), review_id: "r1",
};
const queue = (observation: Observation, decision?: Review) => sourceReviewRows([observation], decision ? [decision] : [], now)
  .find((r) => r.id === cs.id)!;
const html = (body: string) => new Response(body, { headers: { "content-type": "text/html; charset=utf-8" } });

describe("university source checks", () => {
  it("binds each claim to one campus, public URL, field and reviewed passage", () => {
    expect(officialSources.length).toBeGreaterThanOrEqual(24);
    expect(new Set(officialSources.map(s => s.url)).size).toBe(officialSources.length);
    for (const [unitId] of campuses) {
      const rows = officialSources.filter(s => s.unitId === unitId);
      expect(new Set(rows.map(s => s.category))).toEqual(new Set(["major", "entry", "campus", "scholarship"]));
    }
    for (const item of officialSources) {
      expect(eligibleUrl(item)).toBe(true);
      expect(item.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(sourceContext(item)).toMatch(/^[a-f0-9]{64}$/);
      expect(item.evidence.trim().split(/\s+/).length).toBeLessThanOrEqual(18);
      expect(!!item.field).toBe(["major", "entry"].includes(item.category));
      if (item.academicYear) expect(item.academicYear).toMatch(/^20\d\d–\d\d$/);
    }
  });

  it("sends unreported majors, entry policies and awards for review even with an exact quote", () => {
    for (const id of ["uf-cs", "fsu-cs", "uf-presidential", "emory-cs-declaration"]) expect(disposition(source(id)).status).toBe("review");
    for (const id of ["emory-cs", "fsu-flying-high"]) expect(disposition(source(id)).status).toBe("verified");
  });

  it("requires one visible quote, a matching edition and unchanged surrounding language", async () => {
    const quote = cs.evidence;
    expect(extractPassage(cs, "<nav>" + quote + "</nav><script>" + quote + "</script>")).toBeNull();
    expect(extractPassage(cs, quote + " " + quote)).toBeNull();
    expect(extractPassage(cs, "<p>" + quote.replaceAll(" ", "   ") + "</p>")?.evidence).toBe(quote);
    const catalog = { ...cs, academicYear: "2026–27" };
    expect(extractPassage(catalog, "<header>2025–26</header>" + quote)).toBeNull();
    expect(extractPassage(catalog, "<header>2026-2027</header>" + quote)).toBeTruthy();
    const request = vi.fn(async () => html("<p>Discontinued program. " + quote + "</p>"));
    expect(await checkOfficialSource(cs, request)).toMatchObject({status:"changed",evidence:""});
    expect(request).toHaveBeenCalledWith(cs.url, expect.objectContaining({ redirect:"error", credentials:"omit", cache:"no-store" }));
    expect(currentEdition(catalog, now)).toBe(true);
    expect(currentEdition(catalog, Date.parse("2027-07-01T00:00:00Z"))).toBe(false);
  });

  it("rejects cross-campus links, non-HTML, excessive payloads and network failures", async () => {
    const request = vi.fn(async () => html("unused"));
    for (const url of ["https://ufl.edu.example.org/", "https://emory.edu/", "http://ufl.edu/", "https://ufl.edu:444/"]) {
      await expect(checkOfficialSource({ ...cs, url }, request)).rejects.toThrow();
    }
    expect(request).not.toHaveBeenCalled();
    for (const reply of [
      async () => new Response("text only"),
      async () => html("x".repeat(2 * 1024 * 1024 + 1)),
      async () => { throw new Error("network detail"); },
    ]) {
      const result = await checkOfficialSource(cs, reply);
      expect(result).toMatchObject({ status:"unavailable",evidence:"" });
      expect(result.issue).not.toContain("network detail");
    }
  });

  it("checks new sources immediately, healthy pages weekly and failed pages daily", () => {
    const due = (row: Observation) => dueSources([row], now).includes(cs);
    expect(dueSources([], now)).toContain(cs);
    expect(due(check)).toBe(false);
    expect(due({ ...check, checked_at:stamp(7) })).toBe(true);
    expect(due({ ...check, source_version:"old" })).toBe(true);
    expect(due({ ...check, status:"changed" })).toBe(true);
    expect(due({ ...check, status:"unavailable", checked_at:stamp(0) })).toBe(false);
    expect(sourceVersion({ ...cs, summary:"A revision" })).not.toBe(check.source_version);
  });
});

describe("firm review and publication", () => {
  it("permits counselors, admins and owners to review and no other role", () => {
    for (const role of ["firm_owner","firm_admin","counselor"]) expect(canReviewCollegeSources(role)).toBe(true);
    for (const role of ["student","parent_guardian","read_only_staff","tutor","essay_coach","unknown"]) {
      expect(canReviewCollegeSources(role)).toBe(false);
    }
  });

  it("invalidates approvals on change and preserves a firm hold across revisions", () => {
    expect(queue(check)).toMatchObject({ published:false, needsReview:true });
    expect(queue(check,approval)).toMatchObject({ published:true, needsReview:false });
    expect(queue({ ...check, revision:"v2" },approval)).toMatchObject({ published:false, reviewId:"r1", needsReview:true });
    expect(queue({ ...check, status:"verified",revision:"v2" },{ ...approval,decision:"hidden" }))
      .toMatchObject({ published:false, decision:"hidden", needsReview:true });
    expect(queue({ ...check, status:"unavailable" },approval).published).toBe(false);
    expect(queue({ ...check, source_version:"old" },approval).status).toBe("pending");
    expect(queue({ ...check, checked_at:stamp(31) },approval)).toMatchObject({ status:"expired",published:false });
  });

  it("drops missing, old, future or stale-version publications and keeps raw excerpts out of portals", () => {
    const missing = publishedFacts([
      { ...check,source_id:"removed" },{ ...check,source_version:"old" },
      { ...check,checked_at:stamp(-1) },{ ...check,checked_at:stamp(31) },
    ],now);
    expect(missing.size).toBe(0);
    expect(renderToStaticMarkup(createElement(OfficialFacts, { facts: [] }))).toBe("");
    const facts = publishedFacts([check],now).get(cs.unitId)!;
    expect(facts[0]).not.toHaveProperty("issue");
    expect(facts[0]).not.toHaveProperty("evidence");
    const page = renderToStaticMarkup(createElement(OfficialFacts, { facts }));
    expect(page).toContain(cs.summary);
    expect(page).toContain(cs.url);
    expect(page).toContain("Dec 20, 2026");
    expect(page).not.toContain(cs.evidence);
  });
});
