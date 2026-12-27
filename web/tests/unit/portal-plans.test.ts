import { describe, expect, it } from "vitest";
import type { WorkflowStepProgress } from "@/lib/db/queries";
import { isFinishedStep, isMyOpenStep, myOpenSteps, stepDue, type PortalPlan } from "@/lib/workflows/portal-plans";

const TODAY = "2026-12-26";

function step(id: string, over: Partial<WorkflowStepProgress> = {}): WorkflowStepProgress {
  return {
    id, title: id, description: null, status: "pending", step_order: 0, due_date: null, depends_on_step_id: null,
    visibility_scope: "family", assignee_name: null, task_id: null, is_mine: true, waiting_reason: null, ...over,
  };
}
function plan(id: string, steps: WorkflowStepProgress[], over: Partial<PortalPlan> = {}): PortalPlan {
  return {
    id, name: id, description: null, status: "in_progress", due_date: null, template_name: null, total_steps: 0,
    completed_steps: 0, visible_steps: steps, my_total_steps: 0, my_completed_steps: 0, studentId: null, studentName: null,
    ...over,
  };
}

describe("portal plans", () => {
  it("counts only steps the viewer can act on now", () => {
    expect(isMyOpenStep(step("a"))).toBe(true);
    expect(isMyOpenStep(step("b", { status: "changes_requested" }))).toBe(true);
    for (const status of ["blocked", "submitted", "completed", "skipped", "cancelled"]) {
      expect(isMyOpenStep(step("c", { status }))).toBe(false);
    }
    expect(isMyOpenStep(step("d", { is_mine: false }))).toBe(false);
    expect(isFinishedStep(step("e", { status: "submitted" }))).toBe(false);
  });

  it("groups due dates against today", () => {
    const due = (due_date: string | null) => {
      const { group, timing } = stepDue({ due_date }, TODAY);
      return [group, timing];
    };
    expect(due("2026-12-25")).toEqual(["overdue", "1 day overdue"]);
    expect(due(TODAY)).toEqual(["soon", "Today"]);
    expect(due("2027-01-02")).toEqual(["soon", "In 7 days"]);
    expect(due("2027-01-03")).toEqual(["later", "In 8 days"]);
    expect(due(null)).toEqual(["undated", null]);
  });

  it("gathers open steps across plans by due date, leaving out paused plans", () => {
    const rows = myOpenSteps([
      plan("one", [step("undated"), step("later", { due_date: "2027-02-01" })]),
      plan("two", [step("late", { due_date: "2026-12-01" }), step("theirs", { is_mine: false })]),
      plan("paused", [step("on-hold", { due_date: "2026-12-01" })], { status: "paused" }),
    ], TODAY);
    expect(rows.map((row) => row.step.id)).toEqual(["late", "later", "undated"]);
  });
});
