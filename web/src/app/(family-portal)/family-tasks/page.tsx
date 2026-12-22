import { redirect } from "next/navigation";
import { PageShell } from "@/components/layout/page-shell";
import { PortalTaskBoard } from "@/components/tasks/portal-task-board";
import { getFirmTimezone, getParentTasks } from "@/lib/db/queries";
import { buildPortalTaskBoard } from "@/lib/tasks/portal-board";

export default async function FamilyTasksPage() {
  const [tasks, timezone] = await Promise.all([getParentTasks(), getFirmTimezone()]);

  if (!tasks || !timezone) redirect("/sign-in");

  return (
    <PageShell title="Family Tasks" description="What needs you, and what your student and their counselor are working on.">
      <PortalTaskBoard surface="family" data={buildPortalTaskBoard(tasks, timezone)} />
    </PageShell>
  );
}
