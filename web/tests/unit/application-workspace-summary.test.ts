import { describe, expect, it } from "vitest";
import {
  followThroughSummary,
  followUpOverdue,
  nextStepSummary,
} from "@/lib/applications/workspace-summary";

const TODAY = "2026-12-25";
const item = (kind: string, status: string, tasks: { status: string; dueOn: string | null }[] = []) => ({ kind, status, tasks });

describe("followThroughSummary", () => {
  it("puts every item in exactly one group", () => {
    const s = followThroughSummary([
      item("receipt", "received"), item("receipt", "awaiting"),
      item("portal", "active"), item("portal", "awaiting"),
      item("material", "needed"), item("material", "requested"), item("material", "sent"),
      item("material", "received"), item("material", "waived"),
    ], TODAY);
    expect(s).toMatchObject({ total: 9, confirmed: 4, awaiting: 3, toSend: 2 });
    expect(s.confirmed + s.awaiting + s.toSend).toBe(s.total);
  });

  it("never counts a sent material as confirmed", () => {
    expect(followThroughSummary([item("material", "sent")], TODAY)).toMatchObject({ confirmed: 0, awaiting: 1 });
  });

  it("counts only open follow-ups and finds the soonest one", () => {
    const s = followThroughSummary([
      item("material", "sent", [{ status: "completed", dueOn: "2026-12-01" }, { status: "pending", dueOn: "2026-12-30" }]),
      item("portal", "active", [{ status: "in_progress", dueOn: "2026-12-24" }, { status: "cancelled", dueOn: "2026-11-01" }]),
      item("receipt", "awaiting", [{ status: "pending", dueOn: null }]),
    ], TODAY);
    expect(s).toMatchObject({ followUps: 3, overdue: 1, nextDue: "2026-12-24" });
  });

  it("handles an empty page", () => {
    expect(followThroughSummary([], TODAY)).toEqual({ total: 0, confirmed: 0, toSend: 0, awaiting: 0, followUps: 0, overdue: 0, nextDue: null });
  });
});

it("does not call a follow-up due today overdue", () => {
  expect(followUpOverdue({ status: "pending", dueOn: TODAY }, TODAY)).toBe(false);
});

describe("nextStepSummary", () => {
  it("leaves out steps from an earlier decision", () => {
    expect(nextStepSummary([
      { current: true, status: "completed", due_on: "2026-12-01" },
      { current: true, status: "waived", due_on: null },
      { current: true, status: "needed", due_on: "2027-05-01" },
      { current: true, status: "in_progress", due_on: "2027-04-15" },
      { current: false, status: "needed", due_on: "2026-12-26" },
    ])).toEqual({ total: 4, done: 2, nextDeadline: "2027-04-15" });
  });
});
