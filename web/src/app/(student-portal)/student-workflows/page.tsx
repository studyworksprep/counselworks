import { PageShell } from "@/components/layout/page-shell";
import { PortalPlanBoard } from "@/components/workflows/portal-plan-board";
import { getFirmTodayIso, getMyWorkflows } from "@/lib/db/queries";

export default async function StudentWorkflowsPage() {
  const [workflows, todayIso] = await Promise.all([getMyWorkflows(), getFirmTodayIso()]);

  return (
    <PageShell
      title="My Workflows"
      description="Plans your counselor has set up to guide you through the process"
    >
      <PortalPlanBoard
        surface="student"
        todayIso={todayIso}
        plans={workflows.map((plan) => ({ ...plan, studentId: null, studentName: null }))}
      />
    </PageShell>
  );
}
