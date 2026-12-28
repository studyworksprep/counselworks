import { ArrowLink } from "@/components/ui/arrow-link";
import { notFound } from "next/navigation";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { StatusChip } from "@/components/ui/status-chip";
import {
  getStudentByIdCached,
  getFamilyById,
  getFamilyAgreements,
  getFamilyInvoices,
} from "@/lib/db/queries";
import { InvoicesCard } from "@/components/billing/invoices-card";
import { formatDate, humanizeToken } from "@/lib/utils";
import { formatCents } from "@/lib/agreements/schedule";
import { AGREEMENT_STATUS_LABELS, AGREEMENT_STATUS_TONES } from "@/lib/constants/billing";
import { FAMILY_RELATIONSHIP_LABELS, PORTAL_STATUS_LABELS, PORTAL_STATUS_TONES } from "@/lib/constants/families";

interface Props {
  params: Promise<{ id: string }>;
}

/**
 * Family & Billing (fix plan 13.0): the household this student belongs to,
 * as seen from the student — members and portal state, the engagement
 * agreement's status, and the invoices. Deliberately read-only here:
 * invoices belong to the family, not the student, so sending agreements,
 * inviting members, and remediation stay on the family page (linked).
 */
export default async function StudentFamilyPage({ params }: Props) {
  const { id } = await params;
  const student = await getStudentByIdCached(id);
  if (!student) return notFound();

  if (!student.family_id) {
    return (
      <SectionCard title="Family" icon="families" headingId="student-family">
        <SectionEmpty>
          This student isn&apos;t linked to a family yet, so there are no parents, agreements or invoices to show.
        </SectionEmpty>
      </SectionCard>
    );
  }

  const [family, agreements, invoices] = await Promise.all([
    getFamilyById(student.family_id),
    getFamilyAgreements(student.family_id),
    getFamilyInvoices(student.family_id),
  ]);
  if (!family) return notFound();

  interface MemberRow {
    id: string;
    relationship_type: string;
    is_primary_contact: boolean;
    portal_status: "active" | "pending" | "none";
    users: { first_name: string; last_name: string; email: string };
  }
  const members = family.members as MemberRow[];

  return (
    <div className="grid grid-cols-1 gap-6 @min-[56rem]/student-body:grid-cols-12">
      <div className="min-w-0 space-y-6 @min-[56rem]/student-body:col-span-5">
        <SectionCard
          title={family.household_name}
          icon="families"
          headingId="student-family"
          action={
            <ArrowLink icon="families" href={`/families/${family.id}`}>
              Open family page
            </ArrowLink>
          }
        >
          {members.length === 0 ? (
            <SectionEmpty>No family members yet. Add them on the family page.</SectionEmpty>
          ) : (
            <ul className="row-list">
              {members.map((m) => (
                <li key={m.id} className="list-row">
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="text-sm font-semibold text-gray-900">
                      {m.users ? `${m.users.first_name} ${m.users.last_name}` : "Member"}
                    </p>
                    <p className="meta [overflow-wrap:anywhere]">
                      {FAMILY_RELATIONSHIP_LABELS[m.relationship_type] ?? humanizeToken(m.relationship_type)}
                      {m.is_primary_contact && " · Primary contact"}
                      {m.users?.email && ` · ${m.users.email}`}
                    </p>
                  </div>
                  <StatusChip tone={PORTAL_STATUS_TONES[m.portal_status]}>
                    {PORTAL_STATUS_LABELS[m.portal_status]}
                  </StatusChip>
                </li>
              ))}
            </ul>
          )}
          <p className="meta mt-4">
            Members and portal invitations are managed on the family page.
          </p>
        </SectionCard>

        <SectionCard
          title="Service agreement"
          icon="sign"
          headingId="student-agreement"
          action={
            <ArrowLink icon="billing" href={`/families/${family.id}/billing`}>
              {agreements.length === 0 ? "Send one" : "Manage"}
            </ArrowLink>
          }
        >
          {agreements.length === 0 ? (
            <SectionEmpty>No agreement sent yet. It is sent from the family&apos;s Billing page.</SectionEmpty>
          ) : (
            <ul className="row-list">
              {agreements.map((a) => (
                <li key={a.id} className="list-row">
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="text-sm font-semibold text-gray-900">{a.title}</p>
                    <p className="meta">
                      Sent {formatDate(a.sent_at)}
                      {a.completed_at && ` · executed ${formatDate(a.completed_at)}`}
                      {a.total_fee_cents !== null && ` · ${formatCents(a.total_fee_cents)}`}
                    </p>
                  </div>
                  <StatusChip tone={AGREEMENT_STATUS_TONES[a.status] ?? "neutral"}>
                    {AGREEMENT_STATUS_LABELS[a.status] ?? "Unknown status"}
                  </StatusChip>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      <div className="min-w-0 space-y-6 @min-[56rem]/student-body:col-span-7">
        {invoices.length > 0 ? (
          <InvoicesCard invoices={invoices} />
        ) : (
          <SectionCard title="Invoices" icon="billing" headingId="invoices">
            <SectionEmpty>
              No invoices yet. They are created when an agreement with fee terms is fully executed.
            </SectionEmpty>
          </SectionCard>
        )}
      </div>
    </div>
  );
}
