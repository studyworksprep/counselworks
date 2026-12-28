import Link from "next/link";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { PageShell } from "@/components/layout/page-shell";
import { ArrowLink } from "@/components/ui/arrow-link";
import { Icon } from "@/components/ui/icon";
import { StatusChip } from "@/components/ui/status-chip";
import { WORKFLOW_STATUS_LABELS, WORKFLOW_STATUS_TONES } from "@/lib/constants/tasks";
import type { getActivePlanStudents } from "@/lib/db/queries";
import { humanizeToken } from "@/lib/utils";

/** Who is running one template, drawn from already-loaded data. */
export function PlanStudentsView({
  templateId,
  plans,
}: {
  templateId: string;
  plans: Awaited<ReturnType<typeof getActivePlanStudents>>;
}) {
  return (
    <PageShell title="Students running this plan" description="Active plans in your caseload">
      <ArrowLink back href={`/workflows/${templateId}`} className="mb-5">Back to template</ArrowLink>
      <SectionCard title="Active plans" icon="students" count={plans.length || undefined} headingId="active-plans">
        {plans.length === 0 ? (
          <SectionEmpty>No active plans in your caseload.</SectionEmpty>
        ) : (
          <ul className="row-list">
            {plans.map((p) => (
              <li key={p.id}>
                <Link className="row-link group" href={`/students/${p.studentId}#plan-${p.id}`}>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-gray-900">{p.name}</span>
                    <span className="meta block">{p.plan}</span>
                  </span>
                  <StatusChip tone={WORKFLOW_STATUS_TONES[p.status] ?? "neutral"}>
                    {WORKFLOW_STATUS_LABELS[p.status] ?? humanizeToken(p.status)}
                  </StatusChip>
                  <Icon name="next" className="row-arrow" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </PageShell>
  );
}
