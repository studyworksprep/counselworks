import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CollegePlan } from "@/app/(student-portal)/student-applications/college-plan";
import { ApplicationCard } from "@/components/applications/application-card";
import { buildCollegePlan, sortCollegePlan, summarizeCollegePlan } from "@/lib/colleges/plan";
import { PLAN_HREF, researchBackLink } from "@/lib/colleges/research-links";

vi.mock("@/lib/actions/saved-colleges", () => ({ saveCollegePlan: vi.fn() }));

const today = "2026-12-16";
const school = {
  id: "list", college_id: "catalog", colleges: { name: "Lake College" }, category: "target",
  round_type: "ea", status: "considering", interest_level: 5, counselor_fit_rating: 4,
  notes: "Staff notes", engagement_log_json: [{ note: "Staff comments" }],
};
const plan = {
  college_id: school.college_id, private_interest: 2, open_questions: "Can I double major?",
  updated_at: "2026-12-16T12:00:00.123456Z", note: "Separate private note",
};
const app = {
  id: "app", student_college_id: school.id, college_id: school.college_id,
  stage: "in_progress", application_type: "rd", submitted_at: null,
  deadline_at: "2026-12-15T00:00:00+00:00", deadline_source: "estimate",
  checklist_json: [{ key: "one", label: "Not sent to browser", done: true }, { key: "two", label: "B", done: false }],
};
const essay = { student_college_id: school.id, application_id: "app", status: "approved", body: "Private writing" };

describe("student college planning", () => {
  it("keeps the student's own plan separate from staff ratings, removed colleges and unrelated records", () => {
    const rows = buildCollegePlan([school, { ...school, status: "removed", id: "other", college_id: "other" }],
      [plan], [{ ...app, college_id: "other" }], [essay], today);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      interest: 2, questions: plan.open_questions, revision: plan.updated_at,
      researching: true, application: null, writing: null, round: "EA",
    });
    expect(JSON.stringify(rows)).not.toMatch(/Staff|Separate private note|interest_level|counselor_fit_rating/);
    expect(researchBackLink(PLAN_HREF + "&next=https://bad.invalid")).toBe(PLAN_HREF);
    expect(researchBackLink("/student-applications?view=bad")).toBe("/student-applications");
    expect(researchBackLink("/student-colleges?tab=list&view=plan")).toBe("/student-colleges?tab=list");
  });

  it("keeps unlinked applying schools visible without inferring a rating, round, deadline or application", () => {
    const [row] = buildCollegePlan([{ ...school, status: "applying", category: null, round_type: null }],
      [], [{ ...app, student_college_id: "other" }], [], today);
    expect(row).toMatchObject({
      category: "Unclassified", status: "Applying", researching: false, interest: null,
      questions: "", round: null, application: null, writing: null,
    });
  });

  it("summarizes the list as research: still researching, rated, open questions, and only a count of applications", () => {
    const later = { ...school, id: "later", college_id: "later-catalog", colleges: { name: "River University" } };
    const sent = { ...school, id: "sent", college_id: "sent-catalog", colleges: { name: "Hill College" } };
    const rows = buildCollegePlan([school, later, sent, { ...school, id: "bare", college_id: "bare-catalog" }], [], [
      { ...app, deadline_at: "2027-01-15T00:00:00+00:00", deadline_source: "explicit" },
      { ...app, id: "app2", student_college_id: later.id, college_id: later.college_id, deadline_at: "2027-01-02T00:00:00+00:00" },
      { ...app, id: "app3", student_college_id: sent.id, college_id: sent.college_id, stage: "submitted", submitted_at: "2026-12-01T00:00:00Z" },
    ], [essay, { ...essay, application_id: "app2", student_college_id: later.id, status: "draft" }], today);
    const summary = summarizeCollegePlan(rows);
    expect(summary).toEqual({ total: 4, researching: 1, rated: 0, questions: 0, applications: 3 });
    expect(summarizeCollegePlan([{ ...rows[0], interest: 3, questions: " Can I double major? " }]))
      .toMatchObject({ rated: 1, questions: 1 });
    expect(summarizeCollegePlan([])).toEqual({ total: 0, researching: 0, rated: 0, questions: 0, applications: 0 });
  });

  it("does not prompt writing for unlinked colleges marked applied", () => {
    const [row] = buildCollegePlan([{ ...school, status: "applied" }], [], [], [], today);
    expect(row).toMatchObject({ applying: false, researching: false, application: null });
  });

  it("uses the linked application round, all-day deadline, real checklist and writing counts", () => {
    const [row] = buildCollegePlan([school], [], [app], [
      essay, { ...essay, application_id: null, status: "final" },
      { ...essay, student_college_id: null, status: "draft" },
      { ...essay, application_id: null, student_college_id: null },
      { ...essay, student_college_id: "different" }, { ...essay, application_id: "different" },
    ], today);
    expect(row).toMatchObject({
      round: "RD", researching: false,
      application: {
        href: "/student-applications#application-app", open: true, checklist: { done: 1, total: 2 },
        deadline: { date: "2026-12-15", kind: "past", timing: "1 day past deadline", source: "estimate" },
      },
      writing: { ready: 2, total: 3 },
    });
    expect(JSON.stringify(row)).not.toMatch(/Not sent to browser|Private writing/);
  });

  it("shows review only for a completed checklist and handles deadlines due today or missing", () => {
    const [ready] = buildCollegePlan([school], [], [{ ...app,
      deadline_at: today, checklist_json: app.checklist_json.slice(0, 1) }], [], today);
    expect(ready.application?.next?.href).toBe("/student-applications/app/review");
    expect(ready.application?.deadline?.kind).toBe("today");
    for (const deadline_at of [null, "2027-02-31"]) {
      const [missing] = buildCollegePlan([school], [], [{ ...app, deadline_at, checklist_json: null }], [], today);
      expect(missing.application).toMatchObject({ next: null, open: true, deadline: null, checklist: null });
    }
  });

  it.each([
    ["submitted", null, "follow-through"], ["under_review", null, "follow-through"],
    ["in_progress", today, null], ["decision_received", today, "decisions"],
    ["withdrawn", today, null],
  ])("removes obsolete deadlines and submission work for %s", (stage, submitted_at, next) => {
    const [row] = buildCollegePlan([school], [], [{ ...app, stage: stage!, submitted_at }], [], today);
    expect(row.application).toMatchObject({ open: false, deadline: null, checklist: null });
    if (stage === "in_progress") expect(row.status).toBe("Confirm submission with your counselor");
    expect(row.application?.next?.href ?? null).toBe(next && "/student-applications/app/" + next);
  });

  it("uses the same firm day to label a student application on its due date", () => {
    const card = (stage: string, deadline: string, submitted: string | null = null) =>
      renderToStaticMarkup(createElement(ApplicationCard, {
        app: { ...app, stage, deadline_at: deadline, submitted_at: submitted, college_name: school.colleges.name, decision_result: null },
        surface: "student", today,
      }));
    expect(card("in_progress", today)).not.toContain("Overdue");
    expect(card("in_progress", app.deadline_at)).toContain("Overdue");
    expect(card("in_progress", app.deadline_at, today)).toContain("Confirm submission with your counselor");
    expect(card("submitted", app.deadline_at)).not.toContain("Overdue");
  });

  it("renders only the projected planning fields, student links and estimated date warning", () => {
    const rows = buildCollegePlan([school], [plan], [app], [essay], today);
    const html = renderToStaticMarkup(createElement(CollegePlan, { rows }));
    expect(html).toContain('href="/student-essays/planning?college=list"');
    expect(html).toContain('href="/student-applications#application-app"');
    expect(html).toContain("Estimate · confirm date");
    expect(html).toContain("1 day past deadline");
    expect(html).toContain("Can I double major?");
    expect(html).not.toMatch(/Staff|Separate private note|Not sent to browser|Private writing/);
  });

  it("sorts across categories, with unrated or undated entries last and ties by name", () => {
    const schools = ["Cedar", "Aspen", "Birch", "Maple"].map((name, i) => ({
      ...school, id: name, college_id: name, colleges: [{ name }], category: i ? "target" : "reach",
      round_type: null,
    }));
    const ratings = ["Cedar", "Aspen", "Maple"].map((college_id, i) => ({ ...plan, college_id, private_interest: i ? 4 : 5 }));
    const apps = ["Cedar", "Maple"].map((college_id, i) => ({
      ...app, college_id, student_college_id: college_id, id: college_id, application_type: i ? "ea" : "rd",
      deadline_at: i ? "2027-01-01" : app.deadline_at,
    }));
    const rows = buildCollegePlan(schools, ratings, apps, [], today);
    const names = (sort: string) => sortCollegePlan(rows, sort).map((row) => row.name);
    expect(names("interest")).toEqual(["Cedar", "Aspen", "Maple", "Birch"]);
    expect(names("deadline")).toEqual(["Cedar", "Maple", "Aspen", "Birch"]);
    expect(names("round")).toEqual(["Maple", "Cedar", "Aspen", "Birch"]);
    expect(names("name")).toEqual(["Aspen", "Birch", "Cedar", "Maple"]);
    expect(rows.map((row) => row.name)).toEqual(schools.map((s) => s.id));
  });
});
