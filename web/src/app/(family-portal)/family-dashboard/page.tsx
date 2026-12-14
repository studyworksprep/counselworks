import { redirect } from "next/navigation";
import {
  getParentDashboardData,
  getParentTasks,
  getPortalNotesForFamily,
  getFamilyIntakeData,
  getFamilyProgressData,
  getFamilyWorkflows,
  getPortalAgreements,
  getPortalInvoices,
  getParentOpenDocumentRequests,
  getBillingTodayIso,
} from "@/lib/db/queries";
import { formatCents } from "@/lib/agreements/schedule";
import { TASK_OPEN_STATUSES } from "@/lib/constants/tasks";
import { buildAttentionItems } from "@/lib/family/dashboard";
import { FamilyDashboardView } from "./family-dashboard-view";
import { formatDate } from "@/lib/utils";

export default async function FamilyDashboardPage({
  searchParams,
}: {
  searchParams?: Promise<{ payment?: string }>;
}) {
  const { payment } = (await searchParams) ?? {};
  const [
    data,
    notes,
    intakeChildren,
    progress,
    familyWorkflows,
    agreements,
    invoices,
    familyTasks,
    documentRequests,
    today,
  ] = await Promise.all([
    getParentDashboardData(),
    getPortalNotesForFamily(),
    getFamilyIntakeData(),
    getFamilyProgressData(),
    getFamilyWorkflows(),
    getPortalAgreements(),
    getPortalInvoices(),
    getParentTasks(),
    getParentOpenDocumentRequests(),
    getBillingTodayIso(),
  ]);

  if (!data) {
    redirect("/sign-in");
  }

  const attention = buildAttentionItems({
    today,
    invoices,
    agreements,
    documentRequests,
    tasks: familyTasks,
    formatDate,
    formatMoney: formatCents,
  });
  const myOpenTaskCount = familyTasks.filter(
    (task) => task.isMine && TASK_OPEN_STATUSES.includes(task.status)
  ).length;

  return (
    <FamilyDashboardView
      payment={payment}
      data={data}
      notes={notes}
      intakeChildren={intakeChildren}
      progress={progress}
      familyWorkflows={familyWorkflows}
      attention={attention}
      myOpenTaskCount={myOpenTaskCount}
      today={today}
    />
  );
}
