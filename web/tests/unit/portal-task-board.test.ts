import { describe, expect, it } from "vitest";
import { buildPortalTaskBoard, type PortalTaskSource } from "@/lib/tasks/portal-board";

const NOW = Date.parse("2026-12-22T15:00:00Z"); // 10:00 in New York
const ZONE = "America/New_York";

function task(id: string, over: Partial<PortalTaskSource> = {}): PortalTaskSource {
  return {
    id, title: id, description: null, status: "pending", priority: "medium", dependency_blocked: false,
    due_on: null, due_at: null, completed_at: null, owner_role: "student", isMine: true, canComplete: true, ...over,
  };
}
/** A date-picker task: the database sets due_at to the end of that day. */
const dueOn = (day: string, endUtc: string) => ({ due_on: day, due_at: endUtc });

describe("buildPortalTaskBoard", () => {
  it("groups the viewer's own work by when it is due", () => {
    const { mine } = buildPortalTaskBoard([
      task("late", dueOn("2026-12-20", "2026-12-21T04:59:59Z")),
      task("today", dueOn("2026-12-22", "2026-12-23T04:59:59Z")),
      task("tomorrow", dueOn("2026-12-23", "2026-12-24T04:59:59Z")),
      task("edge", dueOn("2026-12-29", "2026-12-30T04:59:59Z")),
      task("later", dueOn("2026-12-30", "2026-12-31T04:59:59Z")),
      task("undated"),
    ], ZONE, NOW);
    expect(mine.map((row) => [row.id, row.group, row.timing])).toEqual([
      ["late", "overdue", "2 days overdue"],
      ["today", "soon", "Today"],
      ["tomorrow", "soon", "Tomorrow"],
      ["edge", "soon", "In 7 days"],
      ["later", "later", "In 8 days"],
      ["undated", "undated", null],
    ]);
  });

  it("reads a timed task's day on the firm's calendar, not in UTC", () => {
    const { mine } = buildPortalTaskBoard([
      task("evening", { due_at: "2026-12-24T01:00:00Z" }), // Dec 23, 8 pm
      task("this-morning", { due_at: "2026-12-22T14:00:00Z" }), // 9 am today
    ], ZONE, NOW);
    expect(mine.map((row) => [row.day, row.group, row.timing])).toEqual([
      ["2026-12-23", "soon", "Tomorrow"],
      ["2026-12-22", "overdue", "Overdue today"],
    ]);
  });

  it("separates waiting and completed work, newest finish first, and drops cancelled", () => {
    const board = buildPortalTaskBoard([
      task("mine"),
      task("counselor", { isMine: false, canComplete: false, owner_role: "counselor" }),
      task("old", { status: "completed", completed_at: "2026-11-01T00:00:00Z" }),
      task("new", { status: "completed", completed_at: "2026-12-01T00:00:00Z", isMine: false }),
      task("cancelled", { status: "cancelled" }),
    ], ZONE, NOW);
    expect(board.mine.map((row) => row.id)).toEqual(["mine"]);
    expect(board.waiting.map((row) => [row.id, row.ownerRole])).toEqual([["counselor", "counselor"]]);
    expect(board.completed.map((row) => row.id)).toEqual(["new", "old"]);
  });

  it("names the child on a parent's row, whichever shape the join returns", () => {
    const { mine } = buildPortalTaskBoard([
      task("a", { student_id: "s1", students: { first_name: "Sam" } }),
      task("b", { student_id: "s2", students: [{ first_name: "Ada" }] }),
    ], ZONE, NOW);
    expect(mine.map((row) => [row.studentId, row.studentName])).toEqual([["s1", "Sam"], ["s2", "Ada"]]);
  });
});
