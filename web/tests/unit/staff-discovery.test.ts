import { createClient } from "@supabase/supabase-js";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DiscoverClient } from "@/app/(dashboard)/college-planning/discover/discover-client";
import { CompareClient } from "@/app/(dashboard)/college-planning/compare/compare-client";
import {
  discoverColleges, getCollegeDetail, getCollegePlanningList, getCollegesForComparison, getStudentColleges,
} from "@/lib/db/queries";
import { staffDiscovery } from "@/lib/colleges/staff-discovery";
import { officialSources } from "@/lib/colleges/official/manifest";
import * as rankings from "@/lib/colleges/rankings/discovery";
import { liberalArts, national } from "@/lib/colleges/rankings/rank-order";

const fixture = vi.hoisted(() => ({ db: vi.fn(), staff: true }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", () => ({ getDb: fixture.db }));
vi.mock("@/lib/auth/resolve", () => ({
  resolveUserAndFirm: async () => ({ firmId: "firm", dbUserId: "user", role: "counselor" }),
  isStaffRole: () => fixture.staff,
  getAssignedStudentIds: async () => ["student"],
  STAFF_ROLE_LIST: [],
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/college-planning/discover",
}));
vi.mock("@/components/layout/header", () => ({ Header: () => null }));
vi.mock("@/lib/actions/colleges", () => ({ addStudentCollege: vi.fn() }));

const campus = {
  id: "a", name: "Another College", scorecard_id: null, state_region: "GA", city: null,
  institution_type: "Public", locale_type: "City", undergraduate_size: 5000, acceptance_rate: 0.25,
  sat_avg: 1300, act_avg: 29, tuition_out_state: 30000, net_price_avg: 20000,
  graduation_rate: 0.89, earnings_median_10yr: 60000, usnews_national_rank: 1,
};
const fsu = { ...campus, id: "f", name: "Florida State University", state_region: "FL", scorecard_id: 134097, usnews_national_rank: 51 };
const uf = { ...campus, id: "u", name: "University of Florida", state_region: "FL", scorecard_id: 134130 };
const emory = { ...campus, id: "e", name: "Emory University", scorecard_id: 139658 };
const program = "usnews-undergraduate-example";

function exampleEdition() {
  const groups = { overall: "Both lists", [national]: "National Universities", [liberalArts]: "National Liberal Arts Colleges", [program]: "Undergraduate Example" };
  vi.spyOn(rankings, "rankingOptions").mockReturnValue(groups);
  vi.spyOn(rankings, "discoveryRank").mockImplementation((unit, requested = "overall") => {
    if (!unit) return null;
    const group = requested === program ? program : unit === 2 ? liberalArts : national;
    if ((requested !== "overall" && requested !== group) || (group === program && unit !== 3)) return null;
    const rank = group === program ? 9 : unit === 2 ? 1 : 12;
    const tied = rank === 12;
    const title = groups[group];
    return { rank, group, tied, title, edition: "2027", label: `#${rank}${tied ? " (tie)" : ""} · ${title} · 2027` };
  });
}
afterEach(() => {
  fixture.staff = true;
  fixture.db.mockReset();
  vi.restoreAllMocks();
});

describe("staff college discovery", () => {
  it("guards planning pages and uses only campus IDs to source current rankings", async () => {
    fixture.staff = false;
    expect(await getCollegeDetail("f")).toBeNull();
    expect(await getCollegesForComparison(["f", "a"])).toEqual([]);
    expect(await getCollegePlanningList()).toEqual([]);
    expect(await getStudentColleges("student")).toEqual([]);
    expect(fixture.db).not.toHaveBeenCalled();
    fixture.staff = true;
    const selects: string[] = [];
    const announcements: unknown[] = [];
    fixture.db.mockReturnValue(createClient("https://mock.invalid", "test", {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: async (input, init) => {
          const url = new URL(String(input));
          if (url.pathname.endsWith("/published_college_ranking_links")) {
            announcements.push(JSON.parse(String(init?.body)));
            return Response.json([], { headers: { "Content-Range": "*/0" } });
          }
          selects.push(url.searchParams.get("select") ?? "");
          if (url.pathname.endsWith("/student_colleges")) {
            return Response.json([{ id: "sc", colleges: fsu, applications: [] }]);
          }
          return Response.json(url.searchParams.get("id") === "eq.f" ? fsu : [fsu, campus]);
        },
      },
    }));
    expect((await getCollegeDetail("f"))?.college.scorecard_id).toBe(fsu.scorecard_id);
    expect(announcements).toEqual([{ p_firm: "firm", p_actor: "user", p_unit_ids: [fsu.scorecard_id] }]);
    expect((await getCollegePlanningList())[0]).toMatchObject({ scorecard_id: fsu.scorecard_id });
    expect(await getStudentColleges("student")).toHaveLength(1);
    const colleges = await getCollegesForComparison(["f", "a"]);
    expect(selects).toHaveLength(4);
    for (const columns of selects) {
      expect(columns).toContain("scorecard_id");
      expect(columns).not.toMatch(/\*|usnews_/);
    }
    const html = renderToStaticMarkup(createElement(CompareClient, { colleges, ranks: [
      { title: "National Universities", edition: "2027", positions: { f: "#7 (tie)" } },
      { title: "National Liberal Arts Colleges", edition: "2027", positions: { a: "#3" } },
    ] }));
    expect(html).toContain("U.S. News · 2027");
    expect(html).toContain("National Liberal Arts Colleges");
    expect(html).toContain("#7 (tie)");
    expect(html).not.toContain("#51");
    expect(html).not.toContain("(strongest)");
  });

  it("guards the catalog and reads every page before sorting, filtering and counting", async () => {
    fixture.staff = false;
    expect(await discoverColleges()).toBeNull();
    expect(fixture.db).not.toHaveBeenCalled();
    fixture.staff = true;
    const rows = Array.from({ length: 243 }, (_, i) => ({
      ...campus, id: String(i), name: "College " + String(i).padStart(3, "0"), sat_avg: 1000 + i,
    }));
    const offsets: number[] = [];
    fixture.db.mockReturnValue(createClient("https://mock.invalid", "test", {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: async (input, init) => {
          const url = new URL(String(input));
          if (url.pathname.endsWith("/colleges")) {
            const from = Number(url.searchParams.get("offset"));
            offsets.push(from);
            expect(url.searchParams.get("order")).toBe("name.asc,id.asc");
            expect(url.searchParams.get("select")).not.toMatch(/\*|usnews_/);
            const page = rows.slice(from, from + 100);
            return Response.json(page, { headers: { "Content-Range": `${from}-${from + page.length - 1}/${rows.length}` } });
          }
          expect(JSON.parse(String(init?.body))).toMatchObject({ p_firm: "firm", p_actor: "user" });
          return Response.json([], { headers: { "Content-Range": "*/0" } });
        },
      },
    }));
    const result = await discoverColleges({ sort: "sat_desc" });
    expect(offsets).toEqual([0, 100, 200]);
    expect(result?.total).toBe(243);
    expect(result?.colleges).toHaveLength(20);
    expect(result?.colleges[0].id).toBe("242");
    expect(await discoverColleges({ sat_min: "1239" })).toMatchObject({ total: 4 });
    const last = await discoverColleges({ sort: "sat_desc", page: "100" });
    expect(last?.page).toBe(13);
    expect(last?.colleges.map((c) => c.id)).toEqual(["2", "1", "0"]);
    expect(JSON.stringify(last)).not.toMatch(/officialFacts|usnews_national_rank/);
  });

  it("keeps thresholds inclusive, excludes missing values and handles invalid URL values", () => {
    const rows = [campus, { ...fsu, acceptance_rate: null }, { ...emory, acceptance_rate: 0 }];
    const result = staffDiscovery(rows, {
      acceptance_rate_min: ["0", "1"], acceptance_rate_max: ".25", graduation_rate_min: "0.89",
      sat_max: "1300", act_min: "29", enrollment_min: "5000", enrollment_max: "5000",
      tuition_max: "30000", net: "20000", sort: "acceptance_rate_asc", page: "-2",
    });
    expect(result.colleges.map((c) => c.id)).toEqual(["e", "a"]);
    expect(result.page).toBe(1);
    expect(staffDiscovery(rows, { sat_min: "900wrong", acceptance_rate_max: "-1", sort: "constructor" }))
      .toMatchObject({ filters: {}, sort: "name", total: 3 });
    expect(staffDiscovery(rows, { sort: "acceptance_rate_desc" }).colleges.map((c) => c.id)).toEqual(["a", "e", "f"]);
    expect(staffDiscovery(rows, { search: "FSU" }).colleges.map((c) => c.id)).toEqual(["f"]);
  });

  it("separates national groups, includes cutoff ties and applies specialty limits to that list alone", () => {
    exampleEdition();
    const rows = [campus, ...[3, 2, 1].map((n) => ({ ...campus, scorecard_id: n, id: String(n), name: "College " + n }))];
    const all = staffDiscovery(rows, { sort: "rank_asc" });
    expect(all.colleges.map((c) => c.id)).toEqual(["1", "3", "2", "a"]);
    expect(staffDiscovery(rows, { group: "overall" }).total).toBe(3);
    const top = staffDiscovery(rows, { group: national, rankMax: "12", sort: "rank_asc" });
    expect(top.colleges.map((c) => c.id)).toEqual(["1", "3"]);
    expect(top.colleges[0].rankLabel).toBe("#12 (tie) · National Universities · 2027");
    expect(staffDiscovery(rows, { usnews_rank_max: "1" }).colleges.map((c) => c.id)).toEqual(["2"]);
    expect(staffDiscovery(rows, { group: program, rankMax: "8" }).total).toBe(0);
    expect(staffDiscovery(rows, { group: program, rankMax: "9" }).colleges.map((c) => c.id)).toEqual(["3"]);
    expect(staffDiscovery(rows, { group: "obsolete", rankMax: "1" })).toMatchObject({ total: 4, rankingUnavailable: true });
    const html = renderToStaticMarkup(createElement(DiscoverClient, { ...top, students: [] }));
    expect(html).toContain("#12 (tie) · National Universities · 2027");
    expect(html).toContain("Add to list");
    expect(html).toContain("Compare College 1");
  });

  it("uses the approved edition when configured and never falls back to old columns", () => {
    const results = staffDiscovery([campus, fsu], { search: "FSU" });
    const current = rankings.discoveryRank(fsu.scorecard_id);
    expect(results.colleges[0].rankLabel).toBe(current?.label ?? null);
    if (process.env.USNEWS_BEST_COLLEGES_2027) {
      expect(current?.group).toBe(national);
      expect(staffDiscovery([fsu], { rankMax: String(fsu.usnews_national_rank) }).total).toBe(0);
    }
    vi.spyOn(rankings, "rankingOptions").mockReturnValue({});
    vi.spyOn(rankings, "discoveryRank").mockReturnValue(null);
    const absent = staffDiscovery([fsu, campus], { usnews_rank_max: "100", sort: "rank_asc" });
    expect(absent).toMatchObject({ sort: "name", total: 2, filters: {}, rankingUnavailable: true });
    expect(absent.sortOptions.map((s) => s.value)).not.toContain("rank_asc");
    expect(absent.colleges.every((c) => c.rankLabel === null)).toBe(true);
  });

  it("labels related programs, accepts published exact majors and filters with class and aid evidence", () => {
    const rows = [uf, emory, campus];
    const broad = staffDiscovery(rows, { field: "cs" });
    expect(broad.colleges.map((c) => c.program?.exact)).toEqual([true, false]);
    expect(staffDiscovery(rows, { field: "cs", major: "exact" }).colleges.map((c) => c.id)).toEqual(["e"]);
    const cs = { ...officialSources.find((s) => s.id === "uf-cs")!, checkedAt: "2026-12-21T14:00:00Z" };
    const exact = staffDiscovery([{ ...uf, officialFacts: [cs] }], { field: "cs", major: "exact" });
    expect(exact.colleges[0].program).toEqual({ title: cs.title, exact: true });
    const filtered = staffDiscovery(rows, { field: "cs", small: "60", need: "100", merit: "yes" });
    expect(filtered.colleges).toHaveLength(1);
    expect(filtered.colleges[0]).toMatchObject({ id: "e", need: 100, small: "63.4%" });
    expect(staffDiscovery([campus], { small: "0", need: "0" }).total).toBe(0);
  });
});
