import { createClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { startMyApplication } from "@/lib/actions/applications";
import { removeStudentCollege, reorderStudentColleges, updateStudentCollege } from "@/lib/actions/colleges";
import { addCollegeToMyList, searchCollegesToAdd } from "@/lib/actions/student-list";

const fixture = vi.hoisted(() => ({ db: vi.fn(), role: "student", linked: true, rpcError: "" }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/db/client", () => ({ getDb: fixture.db, createServerClient: fixture.db }));
vi.mock("@/lib/auth/resolve", () => ({
  resolveUserAndFirm: async () => fixture.role ? { dbUserId: "user", firmId: "firm", role: fixture.role } : null,
  isStaffRole: (role: string) => ["firm_owner", "firm_admin", "counselor", "essay_coach", "tutor", "read_only_staff"].includes(role),
}));

const college = "77000000-0000-4000-8000-000000000001";
const entry = "77000000-0000-4000-8000-0000000000e1";
const requests: { table: string; method: string; query: URLSearchParams; body: unknown }[] = [];
const writes = () => requests.filter((r) => r.method !== "GET" && r.method !== "HEAD");

beforeEach(() => {
  requests.length = 0;
  fixture.role = "student";
  fixture.linked = true;
  fixture.rpcError = "";
  fixture.db.mockReturnValue(createClient("https://mock.invalid", "test", {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input));
        const table = url.pathname.split("/").at(-1)!;
        const method = init?.method ?? "GET";
        const single = new Headers(init?.headers).get("accept")?.includes("vnd.pgrst.object");
        requests.push({ table, method, query: url.searchParams, body: init?.body ? JSON.parse(String(init.body)) : null });
        const rows = (list: unknown[]) => Response.json(single ? list[0] ?? null : list, {
          headers: { "content-range": `0-${Math.max(list.length - 1, 0)}/${list.length}` },
        });
        if (table === "students") return rows(fixture.linked ? [{ id: "student", first_name: "Sam", last_name: "Lee", graduation_year: 2027 }] : []);
        if (table === "student_add_college")
          return fixture.rpcError ? Response.json({ message: fixture.rpcError }, { status: 400 }) : Response.json("new-entry");
        if (table === "student_start_application") return Response.json({ id: "app", created: true });
        if (table === "colleges") return rows([
          { id: college, name: "Alder College", city: "Troy", state_region: "NY" },
          { id: "listed", name: "Alder State University", city: null, state_region: null },
        ].filter((row) => !url.searchParams.has("id") || url.searchParams.get("id") === "eq." + row.id));
        if (table === "student_colleges") return rows([{ id: entry, student_id: "student", college_id: "listed", status: "considering", colleges: { name: "Alder State University" } }]);
        if (table === "student_staff_assignments") return rows([{ user_id: "counselor" }]);
        return rows([]);
      },
    },
  }));
});

describe("student list actions", () => {
  it.each(["", "parent_guardian", "counselor", "firm_owner"])("refuses everyone but a student (%s)", async (role) => {
    fixture.role = role;
    expect(await addCollegeToMyList(college)).toHaveProperty("error");
    expect(await searchCollegesToAdd("alder")).toHaveProperty("error");
    expect(await startMyApplication(entry, "rd")).toHaveProperty("error");
    expect(requests).toEqual([]);
  });

  it("requires the student link, valid ids and a known round before any write", async () => {
    expect(await addCollegeToMyList("not-a-uuid")).toHaveProperty("error");
    expect(await startMyApplication(entry, "priority")).toHaveProperty("error");
    fixture.linked = false;
    expect(await addCollegeToMyList(college)).toHaveProperty("error");
    expect(await startMyApplication(entry, "rd")).toHaveProperty("error");
    expect(writes()).toEqual([]);
  });

  it("adds through the database function as the signed-in student and notifies the counselor", async () => {
    expect(await addCollegeToMyList(college)).toEqual({ id: "new-entry" });
    expect(writes().find((r) => r.table === "student_add_college")!.body)
      .toEqual({ p_firm: "firm", p_actor: "user", p_college: college });
    // Never a direct write to the list.
    expect(writes().some((r) => r.table === "student_colleges")).toBe(false);
    const notice = writes().find((r) => r.table === "notifications")!.body as Record<string, string>[];
    expect(notice).toEqual([expect.objectContaining({
      firm_id: "firm", user_id: "counselor", kind: "student_added_college",
      title: "Sam Lee added Alder College to their list", href: "/students/student/colleges",
    })]);
  });

  it("explains a refusal from the database without leaking its text", async () => {
    fixture.rpcError = "Suggestion pending";
    expect(await addCollegeToMyList(college)).toEqual({ error: expect.stringContaining("waiting on your counselor") });
    fixture.rpcError = "relation private_thing does not exist";
    const result = await addCollegeToMyList(college);
    expect(result).toEqual({ error: "Unable to add this college. Please try again." });
    expect(writes().some((r) => r.table === "notifications")).toBe(false);
  });

  it("searches the catalog and marks colleges already on the list", async () => {
    const found = await searchCollegesToAdd("alder");
    expect(found).toEqual({ results: [
      { id: college, name: "Alder College", location: "Troy, NY", state: "addable" },
      { id: "listed", name: "Alder State University", location: "", state: "listed" },
    ] });
    expect(await searchCollegesToAdd("a")).toEqual({ results: [] });
    const listRead = requests.find((r) => r.table === "student_colleges")!;
    expect(listRead.query.get("firm_id")).toBe("eq.firm");
    expect(listRead.query.get("student_id")).toBe("eq.student");
  });

  it("starts an application for the student's own list entry only", async () => {
    expect(await startMyApplication(entry, "ea")).toEqual({ id: "app", created: true });
    const read = requests.find((r) => r.table === "student_colleges")!;
    for (const [key, value] of [["id", entry], ["firm_id", "firm"], ["student_id", "student"]])
      expect(read.query.get(key)).toBe("eq." + value);
    expect(writes().find((r) => r.table === "student_start_application")!.body).toMatchObject({
      p_firm: "firm", p_actor: "user", p_college: entry, p_round: "ea", p_checklist: expect.any(Array),
    });
    expect(writes().some((r) => r.table === "applications")).toBe(false);
    expect((writes().find((r) => r.table === "notifications")!.body as Record<string, string>[])[0])
      .toMatchObject({ kind: "student_started_application", href: "/applications/app" });
  });
});

describe("staff college list actions", () => {
  it.each(["student", "parent_guardian"])("cannot be used by a %s to edit, delete or reorder a list", async (role) => {
    fixture.role = role;
    const form = new FormData();
    form.set("category", "safety");
    expect(await updateStudentCollege(entry, form)).toHaveProperty("error");
    expect(await removeStudentCollege(entry)).toHaveProperty("error");
    expect(await reorderStudentColleges([entry])).toHaveProperty("error");
    expect(writes()).toEqual([]);
  });

  it("will not save a category that is not one of the real categories", async () => {
    fixture.role = "firm_owner";
    for (const category of ["", "unclassified"]) {
      const form = new FormData();
      form.set("category", category);
      expect(await updateStudentCollege(entry, form)).toEqual({ error: expect.stringContaining("Choose a list category") });
    }
    expect(writes()).toEqual([]);
  });
});
