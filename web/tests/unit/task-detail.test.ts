import { describe, expect, it } from "vitest";
import { taskActions, taskHeadline, type TaskState, type TaskViewer } from "@/lib/tasks/detail";
import { taskDue } from "@/lib/tasks/portal-board";

const task = (over: Partial<TaskState> = {}): TaskState => ({
  status: "pending", completion_mode: "simple", dependency_blocked: false, needs_attention: false, owner_pending: false, ...over,
});
const viewer = (over: Partial<TaskViewer> = {}): TaskViewer => ({
  isStaff: false, isMine: false, canComplete: false, canReview: false, canRetry: false,
  ownerName: "Sam Student", reviewerName: "Carl Counselman", ...over,
});
const offered = (t: TaskState, v: TaskViewer) =>
  Object.entries(taskActions(t, v)).filter(([, on]) => on).map(([name]) => name);

describe("taskActions", () => {
  it("lets the owner finish simple work, and reopen it", () => {
    const owner = viewer({ isMine: true, canComplete: true });
    expect(offered(task(), owner)).toEqual(["complete"]);
    expect(offered(task({ status: "completed" }), owner)).toEqual(["reopen"]);
  });

  it("offers nothing to someone only following the task", () => {
    for (const status of ["pending", "submitted", "changes_requested", "completed"]) {
      expect(offered(task({ status, completion_mode: "review_required" }), viewer())).toEqual([]);
    }
  });

  it("submits for review, then only the reviewer can decide", () => {
    const work = { completion_mode: "review_required" };
    const owner = viewer({ isMine: true });
    const reviewer = viewer({ isStaff: true, canReview: true });
    expect(offered(task(work), owner)).toEqual(["submit"]);
    expect(offered(task({ ...work, status: "changes_requested" }), owner)).toEqual(["submit"]);
    expect(offered(task({ ...work, status: "submitted" }), owner)).toEqual([]);
    expect(offered(task({ ...work, status: "submitted" }), reviewer)).toEqual(["review"]);
  });

  it("holds work while a prerequisite is open or was reopened", () => {
    const owner = viewer({ isMine: true, canReview: true });
    const work = { completion_mode: "review_required", dependency_blocked: true };
    expect(offered(task(work), owner)).toEqual([]);
    expect(offered(task({ ...work, status: "submitted" }), owner)).toEqual([]);
    expect(offered(task({ needs_attention: true }), viewer({ isStaff: true }))).toEqual(["reopen"]);
  });
});

describe("taskHeadline", () => {
  it("says whose move it is", () => {
    expect(taskHeadline(task(), viewer(), false).detail).toContain("Waiting on Sam Student");
    expect(taskHeadline(task({ status: "submitted" }), viewer({ isMine: true }), false).detail).toBe("Waiting on Carl Counselman.");
    expect(taskHeadline(task({ status: "submitted" }), viewer({ canReview: true }), false).detail).toBe("Ready for your review.");
  });

  it("turns red only for late work someone can still do", () => {
    expect(taskHeadline(task(), viewer({ isMine: true }), true).tone).toBe("problem");
    expect(taskHeadline(task({ status: "completed" }), viewer(), true).tone).toBe("done");
    expect(taskHeadline(task({ dependency_blocked: true }), viewer(), true).tone).toBe("muted");
  });
});

describe("taskDue", () => {
  const now = Date.parse("2026-12-27T17:00:00Z");
  it("matches the board's grouping", () => {
    expect(taskDue({ due_on: "2026-12-27", due_at: "2026-12-28T04:59:59Z" }, "America/New_York", now))
      .toEqual({ day: "2026-12-27", group: "soon", timing: "Today" });
    expect(taskDue({ due_on: null, due_at: null }, "America/New_York", now).group).toBe("undated");
  });
});
