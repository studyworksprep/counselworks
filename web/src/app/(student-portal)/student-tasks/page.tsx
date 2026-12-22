import { redirect } from "next/navigation";
import { PageShell } from "@/components/layout/page-shell";
import { PortalTaskBoard } from "@/components/tasks/portal-task-board";
import { getFirmTimezone, getStudentTasks } from "@/lib/db/queries";
import { buildPortalTaskBoard } from "@/lib/tasks/portal-board";
import { AddPersonalTaskForm } from "./tasks-client";

export default async function StudentTasksPage() {
  const [tasks, timezone] = await Promise.all([getStudentTasks(), getFirmTimezone()]);

  if (!tasks || !timezone) redirect("/sign-in");

  return (
    <PageShell title="My Tasks" description="What to do next, and what your counselor or family is working on.">
      <PortalTaskBoard
        surface="student"
        data={buildPortalTaskBoard(tasks, timezone)}
        addForm={<AddPersonalTaskForm />}
      />
    </PageShell>
  );
}
