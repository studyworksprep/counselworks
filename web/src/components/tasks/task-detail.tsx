import { notFound } from "next/navigation";
import { getTaskOwnerChoices } from "@/lib/actions/tasks";
import { isStaffRole } from "@/lib/auth/resolve";
import type { TaskSurface } from "@/lib/constants/task-links";
import { getFirmTimezone, getTaskDetail, getTaskResourceChoices } from "@/lib/db/queries";
import { taskDue } from "@/lib/tasks/portal-board";
import { TaskDetailView } from "./task-detail-view";

/** The single-task page for all three roles; the view decides how it looks. */
export async function TaskDetail({ id, surface }: { id: string; surface: TaskSurface }) {
  const [detail, timezone] = await Promise.all([getTaskDetail(id), getFirmTimezone()]);
  if (!detail || detail.surface !== surface) notFound();
  const { task } = detail;
  // Tasks a comment, follow-up or next step created keep their own link and rules.
  const configurable = detail.isStaff && !task.essay_feedback_id && !task.follow_through_item_id && !task.application_next_step_id;
  const [choices, owners] = configurable
    ? await Promise.all([getTaskResourceChoices(id), getTaskOwnerChoices(task.student_id)])
    : [[], null];
  return (
    <TaskDetailView
      detail={detail}
      due={taskDue(task, task.due_timezone || timezone || "America/New_York")}
      setup={owners && {
        choices,
        reviewers: owners.choices.filter((c) => c.ready && isStaffRole(c.role)),
      }}
    />
  );
}
