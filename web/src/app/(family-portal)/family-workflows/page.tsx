import { PageShell } from "@/components/layout/page-shell";
import { PortalPlanBoard } from "@/components/workflows/portal-plan-board";
import { getFamilyWorkflows, getFirmTodayIso } from "@/lib/db/queries";

export default async function FamilyWorkflowsPage() {
  const [groups, todayIso] = await Promise.all([getFamilyWorkflows(), getFirmTodayIso()]);

  return (
    <PageShell
      title="Workflows"
      description="Progress on the plans your counselor has set up"
    >
      <PortalPlanBoard
        surface="family"
        todayIso={todayIso}
        plans={groups.flatMap(({ student, workflows }) =>
          workflows.map((plan) => ({ ...plan, studentId: student.id, studentName: student.first_name }))
        )}
      />
    </PageShell>
  );
}
