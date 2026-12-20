import { createClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { removeSavedCollege, saveCollege, saveCollegeOrder, saveCollegePlan, updateSavedCollegeNote } from "@/lib/actions/saved-colleges";

const fixture = vi.hoisted(() => ({
  db: vi.fn(),
  revalidate: vi.fn(),
  role: "student",
  linked: true,
  errorCode: "",
  listed: [] as string[],
  placed: [] as string[],
}));
vi.mock("next/cache", () => ({ revalidatePath: fixture.revalidate }));
vi.mock("@/lib/db/client", () => ({ getDb: fixture.db }));
vi.mock("@/lib/auth/resolve", () => ({
  resolveUserAndFirm: async () => fixture.role
    ? { dbUserId: "user", firmId: "firm", role: fixture.role }
    : null,
}));

const collegeId = "77000000-0000-4000-8000-000000000001";
const version = "2026-12-16T21:04:03.123456+00:00";
const owner = { firm_id: "firm", student_id: "student", user_id: "user" };
const actions = [saveCollege, updateSavedCollegeNote, removeSavedCollege, saveCollegePlan];
const planInput = { private_interest: "4", open_questions: "Can I visit?" };
const requests: { table: string; method: string; query: URLSearchParams; body: unknown; prefer: string }[] = [];

function form(extra: Record<string, string> = {}) {
  const data = new FormData();
  data.set("college_id", collegeId);
  for (const [key, value] of Object.entries(extra)) data.set(key, value);
  return data;
}

beforeEach(() => {
  requests.length = 0;
  fixture.revalidate.mockClear();
  fixture.role = "student";
  fixture.linked = true;
  fixture.errorCode = "";
  fixture.listed = [];
  fixture.placed = [];
  // Use the actual authorization helper and Supabase query builder. Intercept
  // requests at the transport to inspect every filter and every write.
  fixture.db.mockReturnValue(createClient("https://mock.invalid", "test", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input));
        const table = url.pathname.split("/").at(-1)!;
        const query = url.searchParams;
        const body = init?.body ? JSON.parse(String(init.body)) : null;
        const method = init?.method ?? "GET";
        const prefer = new Headers(init?.headers).get("prefer") ?? "";
        requests.push({ table, method, query, body, prefer });
        if (table === "students") return Response.json(fixture.linked ? [{ id: owner.student_id }] : []);
        if (table === "student_colleges") return Response.json(fixture.listed.map((college_id) => ({ college_id })));
        if (table === "student_saved_colleges" && method === "GET" && query.has("college_id") && query.get("college_id")!.startsWith("in."))
          return Response.json(fixture.placed.map((college_id) => ({ college_id })));
        if (fixture.errorCode)
          return Response.json({ code: fixture.errorCode, message: "private database detail" }, { status: 409 });
        if (method !== "POST" && query.get("updated_at") !== "eq." + version) return Response.json([]);
        return Response.json([{ id: "saved" }]);
      },
    },
  }));
});

describe("student private college saves", () => {
  it.each(["", "parent_guardian", "counselor", "firm_admin", "firm_owner"])(
    "denies all actions without a student session (%s)", async (role) => {
      fixture.role = role;
      for (const action of actions) {
        expect(await action(form({ ...planInput, role: "student", updated_at: version, note: "test" }))).toHaveProperty("error");
      }
      expect(requests).toEqual([]);
      expect(fixture.revalidate).not.toHaveBeenCalled();
    },
  );

  it("requires an actual student link in this firm, regardless of claimed ownership", async () => {
    fixture.linked = false;
    for (const action of actions) {
      expect(await action(form({ ...planInput, ...owner, updated_at: version, note: "test" }))).toHaveProperty("error");
    }
    expect(requests.map((r) => r.table)).toEqual(actions.map(() => "students"));
    for (const { query } of requests) {
      expect(query.get("firm_id")).toBe("eq.firm");
      expect(query.get("user_id")).toBe("eq.user");
    }
  });

  it("saves without an interview or notifications and ignores forged ownership fields", async () => {
    expect(await saveCollege(form({ firm_id: "other", user_id: "other", student_id: "other" }))).toEqual({ success: true });
    expect(requests.map((r) => r.table)).toEqual(["students", "student_saved_colleges"]);
    expect(requests[1]).toMatchObject({ method: "POST", body: { ...owner, college_id: collegeId, note: "" } });
    expect(fixture.revalidate.mock.calls).toEqual([
      ["/student-colleges"], ["/student-explore"],
      ["/student-explore/[collegeId]", "page"], ["/student-explore/compare"],
      ["/student-applications/college/[id]", "page"],
    ]);
  });

  it("accepts a first private note and preserves its text at the limit", async () => {
    const note = "a\n".repeat(1000);
    expect(await saveCollege(form({ note }))).toEqual({ success: true });
    expect(requests[1].body).toEqual({ ...owner, college_id: collegeId, note });
  });

  it("saves a private plan without changing notes, list membership or any counselor rating", async () => {
    const forged = { user_id: "other", student_id: "other", firm_id: "other", note: "replace", interest_level: "1" };
    expect(await saveCollegePlan(form({ ...planInput, ...forged }))).toEqual({ success: true });
    expect(requests.map((r) => r.table)).toEqual(["students", "student_saved_colleges"]);
    expect(requests[1].method).toBe("POST");
    expect(requests[1].body).toEqual({ ...owner, college_id: collegeId, private_interest: 4, open_questions: "Can I visit?" });
    expect(requests[1].prefer).not.toContain("resolution=merge-duplicates");
    expect(await saveCollegePlan(form({ ...forged, updated_at: version, private_interest: "", open_questions: "" })))
      .toEqual({ success: true });
    expect(requests[3].method).toBe("PATCH");
    expect(requests[3].body).toEqual({ private_interest: null, open_questions: "" });
    expect(Object.fromEntries(requests[3].query)).toEqual({
      firm_id: "eq.firm", student_id: "eq.student", user_id: "eq.user",
      college_id: "eq." + collegeId, updated_at: "eq." + version, select: "id",
    });
  });

  it("protects a concurrent first save and rejects stale private plan revisions", async () => {
    fixture.errorCode = "23505";
    expect(await saveCollegePlan(form(planInput))).toEqual({ error: expect.stringMatching(/already saved/) });
    fixture.errorCode = "";
    expect(await saveCollegePlan(form({ ...planInput, updated_at: version.replace("123456", "123455") })))
      .toEqual({ error: expect.stringMatching(/changed/) });
    expect(requests.map((r) => r.method)).toEqual(["GET", "POST", "GET", "PATCH"]);
    expect(fixture.revalidate).not.toHaveBeenCalled();
  });

  it("requires both private planning fields and accepts only valid ratings, lengths and revisions", async () => {
    for (const private_interest of ["0", "6", "2.5", " 5", "03", "staff"]) {
      expect(await saveCollegePlan(form({ ...planInput, private_interest }))).toHaveProperty("error");
    }
    expect(await saveCollegePlan(form({ ...planInput, open_questions: "x".repeat(2001) }))).toHaveProperty("error");
    expect(await saveCollegePlan(form({ ...planInput, updated_at: "invalid" }))).toHaveProperty("error");
    expect(await saveCollegePlan(form({ open_questions: "" }))).toHaveProperty("error");
    expect(await saveCollegePlan(form({ private_interest: "" }))).toHaveProperty("error");
    expect(requests).toEqual([]);
  });

  it("never overwrites a note on a duplicate save", async () => {
    fixture.errorCode = "23505";
    expect(await saveCollege(form({ note: "new note" }))).toEqual({ error: expect.stringMatching(/already saved/) });
    expect(requests.map((r) => r.method)).toEqual(["GET", "POST"]);
    expect(requests[1].prefer).not.toContain("resolution=merge-duplicates");
    expect(fixture.revalidate).not.toHaveBeenCalled();
  });

  it.each([
    ["PATCH", updateSavedCollegeNote],
    ["DELETE", removeSavedCollege],
  ] as const)("scopes %s to the current student, college and exact timestamp", async (method, action) => {
    const input = form({ updated_at: version, note: "", user_id: "other", firm_id: "other", student_id: "other" });
    expect(await action(input)).toEqual({ success: true });
    expect(requests.map((r) => r.table)).toEqual(["students", "student_saved_colleges"]);
    expect(requests[1].method).toBe(method);
    expect(requests[1].body).toEqual(method === "PATCH" ? { note: "" } : null);
    expect(Object.fromEntries(requests[1].query)).toEqual({
      firm_id: "eq.firm", student_id: "eq.student", user_id: "eq.user",
      college_id: "eq." + collegeId, updated_at: "eq." + version, select: "id",
    });
  });

  it("rejects stale edits and removals, including sub-millisecond differences", async () => {
    for (const action of [updateSavedCollegeNote, removeSavedCollege]) {
      const stale = form({ updated_at: version.replace("123456", "123455"), note: "test" });
      expect(await action(stale)).toEqual({ error: expect.stringMatching(/changed/) });
    }
    expect(fixture.revalidate).not.toHaveBeenCalled();
  });

  it("rejects invalid ids, missing versions or edit text, and too-long notes before writing", async () => {
    for (const action of actions) {
      expect(await action(form({ college_id: "bad", note: "ok", updated_at: version }))).toHaveProperty("error");
    }
    for (const action of [updateSavedCollegeNote, removeSavedCollege]) {
      expect(await action(form({ note: "ok" }))).toHaveProperty("error");
      expect(await action(form({ note: "ok", updated_at: "yesterday" }))).toHaveProperty("error");
    }
    expect(await updateSavedCollegeNote(form({ updated_at: version }))).toHaveProperty("error");
    for (const action of [saveCollege, updateSavedCollegeNote]) {
      expect(await action(form({ note: "a".repeat(2001), updated_at: version }))).toHaveProperty("error");
    }
    expect(requests).toEqual([]);
  });

  it("does not reveal database errors or claim a write succeeded when denied", async () => {
    fixture.errorCode = "42501";
    for (const action of actions) {
      const result = await action(form({ ...planInput, updated_at: version, note: "test" }));
      expect(result).toHaveProperty("error");
      expect(JSON.stringify(result)).not.toContain("private database detail");
    }
    expect(fixture.revalidate).not.toHaveBeenCalled();
  });

  it("saves the student's own list order on their private rows only", async () => {
    const second = "77000000-0000-4000-8000-000000000002";
    fixture.listed = [collegeId, second];
    fixture.placed = [collegeId];
    expect(await saveCollegeOrder([second, collegeId])).toEqual({ success: true });
    const listRead = requests.find((r) => r.table === "student_colleges")!;
    expect(listRead.method).toBe("GET");
    expect(listRead.query.get("firm_id")).toBe("eq.firm");
    expect(listRead.query.get("student_id")).toBe("eq.student");
    expect(listRead.query.get("status")).toBe("neq.removed");
    const writes = requests.filter((r) => r.method !== "GET" && r.table !== "students");
    // Never a write to the official list, which holds the counselor's order.
    expect(writes.every((r) => r.table === "student_saved_colleges")).toBe(true);
    expect(writes.find((r) => r.method === "POST")!.body).toEqual([{ ...owner, college_id: second, list_position: 0 }]);
    const update = writes.find((r) => r.method === "PATCH")!;
    expect(update.body).toEqual({ list_position: 1 });
    for (const [key, value] of Object.entries({ ...owner, college_id: collegeId }))
      expect(update.query.get(key)).toBe("eq." + value);
    expect(fixture.revalidate).toHaveBeenCalledWith("/student-colleges");
  });

  it("refuses an order from anyone but the student, or for colleges not on their list", async () => {
    fixture.listed = [collegeId];
    const other = "77000000-0000-4000-8000-000000000009";
    for (const ids of [[collegeId, other], [collegeId, collegeId], [], ["not-a-uuid"]])
      expect(await saveCollegeOrder(ids)).toHaveProperty("error");
    fixture.role = "counselor";
    expect(await saveCollegeOrder([collegeId])).toHaveProperty("error");
    fixture.role = "student";
    fixture.linked = false;
    expect(await saveCollegeOrder([collegeId])).toHaveProperty("error");
    expect(requests.filter((r) => r.method !== "GET")).toEqual([]);
  });
});
