import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ApplicationsBoard } from "@/components/applications/applications-board";
import { buildApplicationOverview, sortApplications, type OverviewSource } from "@/lib/applications/overview";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/actions/applications", () => ({ updateMyChecklistItem: vi.fn(), updateApplicationChecklist: vi.fn() }));

const today = "2026-12-20";
const task = (id: string, extra: Partial<OverviewSource["tasks"][number]>) => ({
  id, title: `Task ${id}`, status: "pending", dueOn: null, dueAt: null, applicationId: null,
  entityType: null, entityId: null, schoolId: null, ownerRole: "student", isMine: true, ...extra,
});
const source: OverviewSource = {
  today,
  schools: [
    { id: "s-lake", name: "Lake College", coverage: "verified" },
    { id: "s-hill", name: "Hill University", coverage: "needs_review" },
    { id: "s-idle", name: "No Application College", coverage: "verified" },
  ],
  rows: [
    { id: "r1", schoolId: "s-lake", title: "Why Lake?", requirement: "required", essay: { id: "e1", status: "approved", applicationId: "a-lake" }, requirementsChanged: false, planningNeedsReview: false },
    { id: "r2", schoolId: "s-lake", title: "Community essay", requirement: "required", essay: null, requirementsChanged: false, planningNeedsReview: false },
    { id: "r3", schoolId: "s-lake", title: "Optional note", requirement: "optional", essay: { id: "e3", status: "draft", applicationId: null }, requirementsChanged: true, planningNeedsReview: true },
    { id: "r4", schoolId: "s-hill", title: "Hill required", requirement: "required", essay: null, requirementsChanged: false, planningNeedsReview: false },
    { id: "r5", schoolId: null, title: "Personal statement", requirement: "custom", essay: { id: "e5", status: "draft", applicationId: null }, requirementsChanged: false, planningNeedsReview: false },
    { id: "r6", schoolId: null, title: "Loose essay", requirement: "custom", essay: { id: "e6", status: "final", applicationId: "a-loose" }, requirementsChanged: false, planningNeedsReview: false },
  ],
  applications: [
    { id: "a-lake", studentCollegeId: "s-lake", stage: "in_progress", deadline: "2026-12-28T00:00:00+00:00", round: "rd", collegeName: "Lake College",
      checklist: [{ key: "one", label: "Send transcript", done: true }, { key: "two", label: "Request recommendations", done: false }] },
    { id: "a-hill", studentCollegeId: "s-hill", stage: "submitted", deadline: "2026-11-01T00:00:00+00:00", round: "ea", collegeName: "Hill University", checklist: null },
    { id: "a-loose", studentCollegeId: null, stage: "decision_received", deadline: null, round: "rolling", collegeName: "Loose College", checklist: null },
    { id: "a-late", studentCollegeId: "gone", stage: "not_started", deadline: "2026-12-01T00:00:00+00:00", round: "ed", collegeName: "Late College", checklist: [{ key: "x", label: "X", done: true }] },
  ],
  tasks: [
    task("t1", { schoolId: "s-lake" }),
    task("t2", { entityType: "essay", entityId: "e1", dueOn: "2026-12-22" }),
    task("t3", { applicationId: "a-hill", isMine: false, ownerRole: "counselor" }),
    task("t4", { entityType: "essay", entityId: "unknown" }),
    task("t5", {}),
  ],
};
const outcomes = [
  { id: "a-lake", submitted_at: null, decision_result: null },
  { id: "a-hill", submitted_at: "2026-10-30T12:00:00Z", decision_result: null },
  { id: "a-loose", submitted_at: "2026-10-01T12:00:00Z", decision_result: "accepted" },
  { id: "a-late", submitted_at: null, decision_result: null },
];

describe("My Applications overview", () => {
  const overview = buildApplicationOverview(source, outcomes);
  const row = (id: string) => overview.rows.find((item) => item.id === id)!;

  it("joins each application with its checklist, writing and tasks", () => {
    expect(overview.rows.map((item) => item.id)).toEqual(["a-lake", "a-hill", "a-loose", "a-late"]);
    expect(row("a-lake")).toMatchObject({
      name: "Lake College", schoolId: "s-lake", round: "Regular Decision", group: "progress", phase: "review",
      checklistDone: 1, essaysReady: 1, attention: "Due soon", deadline: "2026-12-28", deadlineTiming: "in 8 days",
      unassigned: [{ id: "r2", title: "Community essay" }],
    });
    expect(row("a-lake").essays.map((essay) => [essay.id, essay.note])).toEqual([["e1", null], ["e3", "Requirements changed"]]);
    expect(row("a-lake").tasks.map((item) => item.id)).toEqual(["t1", "t2"]);
  });

  it("never lists required responses when the requirements are unverified", () => {
    expect(row("a-hill")).toMatchObject({ coverage: "needs_review", unassigned: [], group: "submitted", phase: "follow", attention: null });
    expect(row("a-hill").tasks.map((item) => item.id)).toEqual(["t3"]);
  });

  it("keeps applications without a list entry, and flags them", () => {
    expect(row("a-loose")).toMatchObject({ schoolId: null, name: "Loose College", coverage: "unlinked", group: "decided", phase: "decision", decision: "accepted" });
    expect(row("a-loose").essays.map((essay) => essay.id)).toEqual(["e6"]);
    expect(row("a-late")).toMatchObject({ schoolId: null, attention: "Past due", deadlineKind: "past" });
  });

  it("summarizes the season and leaves general work outside the rows", () => {
    expect(overview.summary).toEqual({
      total: 4, submitted: 2, decided: 1, attention: 2,
      next: { name: "Lake College", date: "2026-12-28", timing: "in 8 days" },
    });
    expect(overview.generalEssays).toEqual([{ id: "e5", title: "Personal statement", status: "draft" }]);
    expect(overview.otherTasks.map((item) => item.id)).toEqual(["t4"]);
  });

  it("waits for the counselor before treating a reopened application as urgent", () => {
    const reopened = buildApplicationOverview(source, [{ id: "a-late", submitted_at: "2026-11-30T00:00:00Z", decision_result: null }]);
    expect(reopened.rows.find((item) => item.id === "a-late")).toMatchObject({ confirm: true, attention: null, phase: null });
    expect(reopened.summary.attention).toBe(2);
  });

  it("sorts open deadlines first, then by the chosen order", () => {
    const names = (sort: string) => sortApplications(overview.rows, sort).map((item) => item.name);
    expect(names("deadline")).toEqual(["Late College", "Lake College", "Loose College", "Hill University"]);
    expect(names("name")).toEqual(["Hill University", "Lake College", "Late College", "Loose College"]);
    expect(names("stage")).toEqual(["Late College", "Lake College", "Hill University", "Loose College"]);
  });

  it("renders one labelled row per application with its next step", () => {
    const html = renderToStaticMarkup(createElement(ApplicationsBoard, { rows: overview.rows }));
    expect(html.match(/<section id="application-/g)).toHaveLength(4);
    expect(html).toContain('href="/student-applications/college/s-lake"');
    expect(html).toContain('aria-label="Follow-through for Hill University"');
    expect(html).toContain('aria-label="Show details for Lake College"');
    expect(html).toContain("Past due");
    // Details stay closed until asked for.
    expect(html).not.toContain("Send transcript");
  });
});

describe("Applications overview for family and staff", () => {
  const student = { id: "stu-1" };
  const family = buildApplicationOverview({ ...source, surface: "family", student }, outcomes);
  const staff = buildApplicationOverview({ ...source, surface: "staff", student },
    outcomes.map((item) => ({ ...item, submitted_at: item.submitted_at?.slice(0, 10) ?? null, submitted_is_day: true })));

  it("points every link at the viewer's own surface", () => {
    const lake = (overview: typeof family) => overview.rows.find((item) => item.id === "a-lake")!;
    expect(lake(family)).toMatchObject({
      workspace: "/family-applications/college/s-lake",
      links: { review: "/family-applications/a-lake/review" },
    });
    expect(lake(staff)).toMatchObject({
      studentId: "stu-1", workspace: "/students/stu-1/colleges/s-lake",
      links: { review: "/applications/a-lake/review" },
    });
    expect(staff.rows.find((item) => item.id === "a-hill")).toMatchObject({ submittedAt: "2026-10-30", submittedIsDay: true });
  });

  it("never tells a parent what is still to assign, and gives them no checkbox", () => {
    expect(family.rows.every((item) => item.unassigned.length === 0)).toBe(true);
    expect(staff.rows.find((item) => item.id === "a-lake")!.unassigned).toEqual([{ id: "r2", title: "Community essay" }]);
    const html = renderToStaticMarkup(createElement(ApplicationsBoard, { rows: family.rows, surface: "family" }));
    expect(html).not.toContain("Community essay");
    expect(html).not.toContain('type="checkbox"');
    expect(html).toContain("partial family view");
    expect(html).toContain('href="/family-applications/college/s-lake"');
  });

  it("links a counselor's row title to the application itself", () => {
    const html = renderToStaticMarkup(createElement(ApplicationsBoard, { rows: staff.rows, surface: "staff" }));
    expect(html).toContain('href="/applications/a-lake"');
    expect(html).toContain("Record submission on the application");
  });
});

