import { describe, expect, it } from "vitest";
import { orderStaffTasks, staffTaskDue, summarizeStaffTasks } from "@/lib/tasks/staff-list";

const now = Date.parse("2026-12-28T15:00:00Z");
const task = (status: string, due_on: string | null) => ({
  status, due_on, due_at: due_on ? `${due_on}T23:00:00Z` : null, due_timezone: "America/New_York",
});

describe("staff task list", () => {
  it("counts open work only", () => {
    const rows = [task("pending", "2026-12-20"), task("completed", "2026-12-20"), task("submitted", "2026-12-30"),
      task("cancelled", "2026-12-30"), task("in_progress", "2027-03-01"), task("pending", null)];
    expect(summarizeStaffTasks(rows, now)).toEqual({ open: 4, overdue: 1, soon: 1 });
  });

  it("never calls finished work late, but keeps its date", () => {
    expect(staffTaskDue(task("completed", "2026-12-20"), now)).toEqual({ day: "2026-12-20", group: "later", timing: null });
    expect(staffTaskDue(task("pending", "2026-12-20"), now)).toMatchObject({ group: "overdue", timing: "8 days overdue" });
  });

  it("lists finished work after open work without reordering either", () => {
    const rows = [task("completed", "2026-12-01"), task("pending", "2026-12-20"), task("cancelled", null), task("submitted", "2026-12-30")];
    expect(orderStaffTasks(rows)).toEqual([rows[1], rows[3], rows[0], rows[2]]);
  });
});
