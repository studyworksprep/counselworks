import { notFound } from "next/navigation";
import Link from "next/link";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { StatusChip } from "@/components/ui/status-chip";
import { Avatar } from "@/components/ui/avatar";
import { getFamilyByIdCached } from "@/lib/db/queries";
import type { FamilyStudentSummary } from "@/lib/db/queries";
import {
  STUDENT_STATUS_CHIPS,
  STUDENT_STATUS_LABELS,
  type StudentStatus,
} from "@/lib/constants/students";
import { resolveUserAndFirm } from "@/lib/auth/resolve";
import { FAMILY_RELATIONSHIP_LABELS } from "@/lib/constants/families";
import { humanizeToken } from "@/lib/utils";
import { hasPermission } from "@/modules/permissions/service";
import { AddMemberForm } from "./add-member-form";
import { MemberPortalActions } from "./member-portal-actions";
import { MakePrimaryButton } from "./make-primary-button";
import { MemberRowActions } from "./member-row-actions";
import { NotesCard } from "@/components/cards/notes-card";

interface Props {
  params: Promise<{ id: string }>;
}

interface MemberRow {
  id: string;
  relationship_type: string;
  is_primary_contact: boolean;
  users: { first_name: string; last_name: string; email: string };
  portal_status: "active" | "pending" | "none";
  pending_invitation: { id: string; email: string; sent_at: string } | null;
}

/**
 * Family Overview (fix plan 13.0): who is in the household and their
 * portal state, the students, the address, and the counselor's notes.
 * Agreements and invoices live on Billing; per-student work (tasks,
 * documents, meetings) on its own sub-page.
 */
export default async function FamilyOverviewPage({ params }: Props) {
  const { id } = await params;
  const [family, ctx] = await Promise.all([
    getFamilyByIdCached(id),
    resolveUserAndFirm(),
  ]);
  if (!family) return notFound();

  const permissionCtx = ctx
    ? { userId: ctx.userId, firmId: ctx.firmId, role: ctx.role, assignedStudentIds: [] }
    : null;
  const canInvite =
    !!permissionCtx && hasPermission(permissionCtx, "manage_clients");
  // Deactivating members is roster lifecycle — owner/admin only (7.5).
  const canDeactivate =
    !!permissionCtx && hasPermission(permissionCtx, "manage_staff");
  const members = family.members as MemberRow[];

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <div className="min-w-0 space-y-6 xl:col-span-2">
        <SectionCard
          title="Family members"
          icon="families"
          headingId="family-members"
          count={members.length || undefined}
          action={<AddMemberForm familyId={id} />}
        >
          {members.length === 0 ? (
            <SectionEmpty>
              Nobody is linked yet. Add a parent or guardian so they can be invited to the portal.
            </SectionEmpty>
          ) : (
            <ul className="row-list">
              {members.map((m) => {
                const isParent = ["parent", "guardian"].includes(m.relationship_type);
                return (
                  <li key={m.id} className="list-row justify-start py-3">
                    <Avatar firstName={m.users.first_name} lastName={m.users.last_name} />
                    <div className="min-w-0 flex-1 basis-48">
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-semibold text-gray-900">
                          {m.users.first_name} {m.users.last_name}
                        </span>
                        {m.is_primary_contact && (
                          <StatusChip tone="active" icon="person">
                            Primary
                          </StatusChip>
                        )}
                      </p>
                      <p className="meta [overflow-wrap:anywhere]">
                        {FAMILY_RELATIONSHIP_LABELS[m.relationship_type] ?? humanizeToken(m.relationship_type)} ·{" "}
                        {m.users.email}
                      </p>
                    </div>
                    {isParent && (
                      <MemberPortalActions
                        familyMemberId={m.id}
                        memberName={m.users.first_name}
                        memberEmail={m.users.email}
                        portalStatus={m.portal_status}
                        pendingInvitation={m.pending_invitation}
                        canInvite={canInvite}
                      />
                    )}
                    <div className="flex basis-full flex-wrap items-center gap-1 border-t border-gray-100 pt-2">
                      {isParent && !m.is_primary_contact && <MakePrimaryButton familyMemberId={m.id} />}
                      <MemberRowActions
                        member={{
                          id: m.id,
                          first_name: m.users.first_name,
                          last_name: m.users.last_name,
                          relationship_type: m.relationship_type,
                          portal_status: m.portal_status,
                        }}
                        canDeactivate={canDeactivate}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </SectionCard>

        <NotesCard notes={family.recentNotes} familyId={family.id} />
      </div>

      <div className="min-w-0 space-y-6">
        <SectionCard
          title="Students"
          icon="students"
          headingId="family-students"
          count={family.students.length || undefined}
        >
          {family.students.length === 0 ? (
            <SectionEmpty>No students in this household yet.</SectionEmpty>
          ) : (
            <ul className="row-list">
              {family.students.map((s: FamilyStudentSummary) => (
                <li key={s.id}>
                  <Link href={`/students/${s.id}`} className="row-link">
                    <Avatar firstName={s.first_name} lastName={s.last_name} size="sm" />
                    <span className="min-w-0 flex-1 basis-28">
                      <span className="block text-sm font-semibold text-gray-900">
                        {s.first_name} {s.last_name}
                      </span>
                      <span className="meta block">Class of {s.graduation_year}</span>
                    </span>
                    <StatusChip {...(STUDENT_STATUS_CHIPS[s.status as StudentStatus] ?? { tone: "neutral" })}>
                      {STUDENT_STATUS_LABELS[s.status] ?? "Unknown status"}
                    </StatusChip>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Address" icon="email" headingId="family-address">
          {family.address_line1 || family.city || family.state_region || family.postal_code || family.country ? (
            <address className="inset text-sm not-italic text-gray-900">
              {[
                family.address_line1,
                family.address_line2,
                [family.city, family.state_region, family.postal_code].filter(Boolean).join(", "),
                family.country,
              ]
                .filter(Boolean)
                .map((line, index) => (
                  <span key={index} className="block">
                    {line}
                  </span>
                ))}
            </address>
          ) : (
            <SectionEmpty>No address on file. Use Edit Family to add one.</SectionEmpty>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
