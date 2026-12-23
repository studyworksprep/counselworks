import { createClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { catalogPage, readCollegeCatalog } from "@/lib/colleges/catalog";
import { getCollegesForSelect, getMyCollegeNote, getStudentCollegeList, getStudentExplore, getStudentResearch } from "@/lib/db/queries";

const fixture = vi.hoisted(() => ({
  db: vi.fn(),
  role: "student",
  finished: true,
  removed: false,
  alternatives: false,
  guidance: false,
  noteOnly: false,
  sizePriority: false,
}));
vi.mock("@/lib/db/client", () => ({ getDb: fixture.db }));
vi.mock("@/lib/auth/resolve", () => ({
  resolveUserAndFirm: async () => ({ firmId: "firm", dbUserId: "user", role: fixture.role }),
  isStaffRole: () => false,
  STAFF_ROLE_LIST: [],
}));

// Use the real Supabase query builder against a fake paged transport. Keep
// the relevant school beyond the first thousand and enforce an even lower cap.
const catalog = Array.from({ length: 1400 }, (_, index) => ({
  id: String(index),
  scorecard_id: index === 1399 ? 134130 : null,
  name: index === 1399 ? "University of Florida" : "College " + String(index).padStart(4, "0"),
  state_region: index === 1399 ? "FL" : index === 1398 ? null : "GA",
  institution_type: "Public", scorecard_synced_at: "2026-12-01",
}));
const sourceId = "00000000-0000-0000-0000-000000000001";
const peers = catalog.map((c, index) => ({
  ...c,
  id: index === 0 ? sourceId : c.id,
  state_region: index === 0 || index >= 1395 ? "FL" : "GA",
  locale_type: "Town", undergraduate_size: 4000,
  net_price_avg: index === 0 ? 22000 : 15000,
  acceptance_rate: index === 0 ? 0.3 : index === 1394 ? 0.5 : null,
}));
// Only the last page contains in-state schools. All of the known and
// excluded ones would otherwise be competitive on preference evidence.
const guidanceSchools = catalog.map((c, i) => ({
  ...c,
  state_region: i === 1387 ? null : i >= 1388 ? "FL" : "GA",
  scorecard_synced_at: i === 1391 ? null : c.scorecard_synced_at,
  acceptance_rate: i === 1392 ? null : i === 1390 ? 0.6 : 0.78,
  graduation_rate: 0.92,
  scorecard_id: i === 1388 ? 134130 : c.scorecard_id,
}));
const offsets: number[] = [];
const requests: string[] = [];

beforeEach(() => {
  offsets.length = 0;
  requests.length = 0;
  fixture.role = "student";
  fixture.finished = true;
  fixture.removed = false;
  fixture.alternatives = false;
  fixture.guidance = false;
  fixture.noteOnly = false;
  fixture.sizePriority = false;
  const client = createClient("https://mock.invalid", "test", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input));
        const table = url.pathname.split("/").at(-1)!;
        const query = url.searchParams;
        requests.push(table);
        if (table === "colleges") {
          const from = Number(query.get("offset"));
          offsets.push(from);
          expect(query.get("order")).toBe("name.asc,id.asc");
          if (query.has("id")) {
            const ids = query.get("id")!.slice(4, -1).split(",");
            const rows = ["1", "2"].map((n) => ({ ...catalog[Number(n)], id: "00000000-0000-0000-0000-00000000000" + n }))
              .filter((row) => ids.includes(row.id));
            return Response.json(rows, { headers: { "Content-Range": "0-1/" + rows.length } });
          }
          const available = fixture.guidance ? guidanceSchools : fixture.alternatives ? peers : catalog;
          const records = available.slice(from, from + Math.min(500, Number(query.get("limit")))).map((row) => {
            if (!fixture.sizePriority || (row.id !== "1398" && row.id !== "1397")) return row;
            // 1398 fits the size preference but has no state. 1397 is in state and too big.
            return { ...row, state_region: row.id === "1398" ? null : "FL",
              undergraduate_size: row.id === "1398" ? 3200 : 32000, acceptance_rate: 0.78 };
          });
          const count = new Headers(init?.headers).get("prefer")?.includes("count=exact") ? "1400" : "*";
          return Response.json(records, { headers: { "Content-Range": from + "-" + (from + records.length - 1) + "/" + count } });
        }
        if (table === "published_college_sources" || table === "published_discovered_sources" || table === "published_college_ranking_links") {
          expect(JSON.parse(String(init?.body))).toMatchObject({ p_firm: "firm", p_actor: "user" });
          return Response.json([], { headers: { "Content-Range": "*/0" } });
        }
        if (table === "firms") {
          expect(query.get("id")).toBe("eq.firm");
          return Response.json([{ timezone: "America/New_York" }]);
        }
        expect(query.get("firm_id")).toBe("eq.firm");
        // Force pagination even for a short list or request history.
        function oneAtATime(rows: object[]) {
          const n = Number(query.get("offset"));
          const range = rows.length ? `${n}-${n}/${rows.length}` : "*/0";
          return Response.json(rows.slice(n, n + 1), { headers: { "Content-Range": range } });
        }
        if (table === "applications" || table === "essay_drafts") {
          expect(query.get("student_id")).toBe("eq.student");
          expect(query.get("order")).toBe("id.asc");
          if (table === "applications") {
            expect(query.get("select")).not.toMatch(/notes|rating/);
            return oneAtATime([{ id: "app", student_college_id: "entry", college_id: "1398", stage: "submitted" }]);
          }
          expect(query.get("select")).toBe("student_college_id,application_id,status");
          expect(query.get("visibility_scope")).toBe("in.(student,family,firm)");
          expect(query.get("application_phase")).toBe("eq.application");
          return oneAtATime([
            { application_id: "app", status: "final" }, { student_college_id: "entry", status: "draft" },
          ]);
        }
        if (table === "student_colleges") {
          expect(query.get("select")).not.toMatch(/interest_level|counselor_fit_rating|notes/);
          expect(query.get("student_id")).toBe("eq.student");
          if (fixture.alternatives || fixture.guidance) return oneAtATime([
            { id: "entry", college_id: "1398", status: "applying" },
            { id: "removed", college_id: "1397", status: "removed" },
          ]);
          return oneAtATime(fixture.removed ? [{ id: "official", college_id: "1399", status: "removed" }] : []);
        }
        if (table === "student_saved_colleges") {
          expect(query.get("student_id")).toBe("eq.student");
          expect(query.get("user_id")).toBe("eq.user");
          const privateRow = { college_id: "1399", note: "Private research", updated_at: "2026-12-01T00:00:00Z" };
          const fields = query.get("select");
          if (fixture.guidance && fields?.includes("college:colleges")) {
            expect(fields).toContain("private_interest,open_questions");
            return oneAtATime([{ ...privateRow, college_id: "1398", private_interest: 4, open_questions: "Cost?", college: catalog[1398] }]);
          }
          if (!fields?.includes("college:colleges")) expect(fields).not.toMatch(/private_interest|open_questions/);
          const row = fields === "college_id" ? { college_id: "1399" }
            : fields?.includes("college:colleges") ? { ...privateRow, college: catalog[1399] } : privateRow;
          return Response.json([row], { headers: { "Content-Range": "0-0/1" } });
        }
        if (table === "student_college_suggestions") {
          expect(query.get("student_id")).toBe("eq.student");
          expect(query.get("select")).not.toContain("student_saved_colleges");
          if (fixture.guidance) return oneAtATime([
            { college_id: "1395", status: "withdrawn" },
            { college_id: "1396", status: "declined" },
          ]);
          return oneAtATime(fixture.alternatives ? [{ college_id: "1396", status: "declined" }] : []);
        }
        if (table === "students") return Response.json([{ id: "student", family_id: "family", student_profiles: null }]);
        if (table === "families") return Response.json([{state_region:"Florida"}]);
        if (table === "student_interview_checkpoints") return Response.json(fixture.finished ? [{stage:1}] : []);
        if (table === "student_interview_answers") {
          expect(query.get("respondent_user_id")).toBe("eq.user");
          expect(query.get("respondent_kind")).toBe("eq.student");
          if (fixture.noteOnly) return Response.json([{
            id: "written", question_key: "LIST_DEALBREAKERS", respondent_kind: "student", state: "answered",
            template_version: 3, revision: 1,
            structured_response: { version: 2, text: "Private example", optionIds: [], importance: "preference" },
          }]);
          if (fixture.guidance || fixture.sizePriority) {
            const answer = (key: string, optionIds: string[], importance = "requirement") => ({
              id: key, question_key: key, respondent_kind: "student", state: "answered",
              template_version: 3, revision: 1,
              structured_response: { version: 2, text: "", optionIds, importance },
            });
            if (fixture.sizePriority) return Response.json([
              answer("LIST_TYPE", ["in_state"]), answer("LIST_SIZE", ["small"], "important"),
            ]);
            return Response.json([
              answer("LIST_TYPE", ["in_state"]), answer("LIST_MAJOR_STATUS", ["set"]), answer("LIST_FIELDS", ["cs"]),
              answer("LIST_COLLEGES_LIKED", ["1394"]), answer("LIST_COLLEGES_RULED_OUT", ["1393"]),
            ]);
          }
          return Response.json([{
            id: "answer", question_key: "LIST_TYPE", respondent_kind: "student", state: "answered",
            template_version: 3, revision: 1,
            structured_response: { version: 2, text: "", optionIds: ["in_state"], importance: "requirement" },
          }]);
        }
        return Response.json([]);
      },
    },
  });
  fixture.db.mockReturnValue(client);
});

describe("full college catalog", () => {
  it("searches and ranks across the complete catalog", async () => {
    const page = await getStudentExplore();
    expect(offsets).toEqual([0, 500, 1000]);
    expect(page?.suggested.map((c) => c.name)).toEqual(["University of Florida", "College 1398"]);
    expect(page?.suggested[1].unverifiedRequirements).toHaveLength(1);
    expect((await getStudentExplore("UF"))?.results[0].id).toBe("1399");
    expect((await getStudentExplore("College 0123"))?.results[0].excludedReasons).toHaveLength(1);
    expect((await getCollegesForSelect()).length).toBe(1400);
  });

  it.each([undefined, "broader"] as const)("keeps a better fit ahead of a weaker fit despite open checks (focus %s)", async (focus) => {
    fixture.sizePriority = true;
    const page = await getStudentExplore(undefined, 1, {}, focus);
    const pair = (page?.suggested ?? []).filter(({ id }) => id === "1397" || id === "1398");
    expect(pair.map((c) => c.id)).toEqual(["1398", "1397"]);
    expect(pair[0].score).toBeGreaterThan(pair[1].score);
    expect(pair.map((c) => c.unverifiedRequirements.length)).toEqual([1, 0]);
  });

  it("surfaces a written note only as a reminder after stage 1, never as a source of matches", async () => {
    fixture.noteOnly = true;
    const page = await getStudentExplore();
    expect(page).toMatchObject({ hasWrittenDealbreakers: true, hasListAnswers: false, suggested: [] });
    const results = await getStudentExplore("UF");
    const research = await getStudentResearch([sourceId]);
    expect(results).toMatchObject({ hasWrittenDealbreakers: true, results: [{ factors: [], unverifiedRequirements: [] }] });
    expect(research?.hasWrittenDealbreakers).toBe(true);
    expect(JSON.stringify([page, results, research])).not.toContain("Private example");
    fixture.finished = false;
    expect((await getStudentExplore("UF"))?.hasWrittenDealbreakers).toBe(false);
    expect((await getStudentResearch([sourceId]))?.hasWrittenDealbreakers).toBe(false);
  });

  it("browses before the checkpoint without fit or counselor suggestions", async () => {
    fixture.finished = false;
    const page = await getStudentExplore("", 70);
    expect(page?.unlocked).toBe(false);
    expect(page?.results).toHaveLength(20);
    expect(page?.savedCollegeIds).toEqual(["1399"]);
    expect(JSON.stringify(page)).not.toContain("Private research");
    expect(page?.results.at(-1)).toMatchObject({ id:"1399", fitComparisons: [] });
    expect(requests).not.toContain("student_college_suggestions");
    expect(requests).not.toContain("families");
    expect(page?.suggested).toEqual([]);
  });

  it("keeps removed schools out of recommendations and labels them correctly in search", async () => {
    fixture.removed = true;
    const page = await getStudentExplore("UF");
    expect(page?.listedByCollege["1399"]).toEqual({ id: "official", removed: true });
    expect((await getStudentExplore())?.suggested.map((school) => school.id)).not.toContain("1399");
  });

  it("loads private notes before the interview on the student's own list and detail", async () => {
    fixture.finished = false;
    const home = await getStudentCollegeList();
    expect(home?.unlocked).toBe(false);
    expect(home?.saved[0]).toMatchObject({ note: "Private research", college: { name: "University of Florida" } });
    expect(await getMyCollegeNote("1399")).toMatchObject({ note: "Private research" });
  });

  it.each(["parent_guardian", "firm_owner", "counselor", "read_only_staff"])("denies private reads for %s", async (role) => {
    fixture.role = role;
    expect(await getStudentCollegeList()).toBeNull();
    expect(await getStudentCollegeList(true)).toBeNull();
    expect(await getMyCollegeNote("1399")).toBeNull();
    expect(await getStudentResearch([sourceId])).toBeNull();
    expect(await getStudentResearch([sourceId], { similar: true })).toBeNull();
    expect(await getStudentExplore(undefined, 1, {}, "broader")).toBeNull();
    expect(requests).toEqual([]);
  });

  it("only loads scoped, paged planning data on demand", async () => {
    fixture.guidance = true;
    expect((await getStudentCollegeList())?.plan).toBeNull();
    expect(requests).not.toContain("applications");
    expect(requests).not.toContain("essay_drafts");
    const plan = (await getStudentCollegeList(true))?.plan;
    expect(plan).toHaveLength(1);
    expect(plan?.[0]).toMatchObject({
      id: "entry", interest: 4, questions: "Cost?", status: "Submitted", writing: { ready: 1, total: 2 },
    });
    expect(requests.filter((table) => table === "essay_drafts")).toHaveLength(2);
    expect(JSON.stringify(plan)).not.toContain("Private research");
  });

  it("does not allow other portal roles to enter Explore", async () => {
    fixture.role = "parent_guardian";
    expect(await getStudentExplore("UF")).toBeNull();
    expect(requests).toEqual([]);
  });

  it("filters before paginating and includes schools beyond the service cap", async () => {
    fixture.finished = false;
    const data = await getStudentExplore("", 4, { field: "cs", region: "south" });
    expect(data).toMatchObject({ page: 1, total: 1, results: [{ id: "1399" }] });
  });

  it("limits a balance link to new colleges in range with evidence and keeps program checks", async () => {
    fixture.guidance = true;
    const data = await getStudentExplore(undefined, 1, {}, "broader");
    expect(offsets).toEqual([0, 500, 1000]);
    // 1387 has a strong graduation rate but no positive interview evidence.
    // 1391–1399 are missing data, named, ruled out, requested, listed or saved.
    expect(data?.suggested.map((school) => school.id)).toEqual(["1388", "1389"]);
    expect(data?.suggested[0].fieldEvidence).toBeTruthy();
    expect(data?.suggested.every((school) => school.unverifiedRequirements.some((s) => /offers/.test(s)))).toBe(true);
    expect(JSON.stringify(data)).not.toContain("Private research");
    const middle = await getStudentExplore(undefined, 1, {}, "middle");
    expect(middle?.suggested.map((school) => school.id)).toEqual(["1390"]);
    expect((await getStudentCollegeList())?.listed.map((row) => row.status)).toEqual(["applying", "removed"]);
  });

  it("keeps direct balance links locked until the student finishes stage 1", async () => {
    fixture.finished = false;
    fixture.guidance = true;
    expect(await getStudentExplore(undefined, 1, {}, "broader")).toMatchObject({
      unlocked: false, hasListAnswers: false, suggested: [], results: [],
    });
    expect(offsets).toEqual([]);
    expect(requests).not.toContain("student_college_suggestions");
  });

  it("limits direct lookups and uses the student's selection order without reading note text", async () => {
    fixture.finished = false;
    const id = (n: number) => "00000000-0000-0000-0000-00000000000" + n;
    for (const ids of [[], ["abc"], [id(1), id(1)], [1,2,3,4,5].map(id)]) {
      expect(await getStudentResearch(ids)).toBeNull();
    }
    expect(requests).toEqual([]);
    const data = await getStudentResearch([id(2), id(1)]);
    expect(data?.schools.map((row) => row.college.id)).toEqual([id(2), id(1)]);
    expect(JSON.stringify(data)).not.toContain("Private research");
    expect(await getStudentResearch([id(2), id(3)])).toBeNull();
    expect(requests).not.toContain("student_college_suggestions");
  });

  it("only widens an explicit single-school request, respecting both privacy and the interview", async () => {
    fixture.alternatives = true;
    expect(await getStudentResearch([sourceId, sourceId.replace(/1$/, "2")], { similar: true })).toBeNull();
    expect(requests).toEqual([]);
    const ordinary = await getStudentResearch([sourceId]);
    expect(ordinary?.alternatives).toEqual([]);
    expect(offsets).toEqual([0]);
    offsets.length = 0;
    const data = await getStudentResearch([sourceId], { similar: true });
    expect(offsets).toEqual([0, 500, 1000]);
    expect(data?.schools.map((s) => s.college.id)).toEqual([sourceId]);
    // The other FL schools are saved, applying, removed or previously declined.
    expect(data?.alternatives.map((c) => c.college.id)).toEqual(["1395"]);
    expect(JSON.stringify(data)).not.toContain("Private research");
    expect(await getStudentResearch([sourceId.replace(/1$/, "9")], { similar: true })).toBeNull();
  });

  it("allows pre-interview comparisons without exposing profile or interview data", async () => {
    fixture.alternatives = true;
    fixture.finished = false;
    const data = await getStudentResearch([sourceId], { similar: true });
    // Without personal fit, the GA campus can appear for its higher admit rate.
    // Its out-of-state price alone would not be a valid contrast.
    expect(data?.alternatives.map((row) => row.college.id)).toEqual(["1395", "1396", "1394"]);
    expect(data?.alternatives[0].college).toMatchObject({ fitComparisons: [], factors: [], score: 0 });
    expect(requests).not.toContain("student_college_suggestions");
    expect(requests).not.toContain("families");
  });

  it("clamps malformed and out-of-range pages", () => {
    expect(catalogPage(catalog, NaN).page).toBe(1);
    expect(catalogPage(catalog, -7).page).toBe(1);
    expect(catalogPage(catalog, 90).page).toBe(70);
    expect(catalogPage([], 2)).toMatchObject({total:0, page:1, results:[]});
  });

  it("never returns a silently truncated catalog on a later failure", async () => {
    for (const error of [null, { message: "failed" }]) {
      await expect(readCollegeCatalog(async (from) => from
        ? { data: [], count: null, error }
        : { data: ["first"], count: 2, error: null },
      )).rejects.toThrow(/complete college catalog/);
    }
  });
});
