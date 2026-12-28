import { notFound } from "next/navigation";
import { LinkButton } from "@/components/ui/link-button";
import { Header } from "@/components/layout/header";
import { StatusChip } from "@/components/ui/status-chip";
import { getStudentByIdCached, getStudentRail } from "@/lib/db/queries";
import { resolveUserAndFirm } from "@/lib/auth/resolve";
import { hasPermission } from "@/modules/permissions/service";
import {
  STUDENT_STATUS_CHIPS,
  STUDENT_STATUS_LABELS,
  type StudentStatus,
} from "@/lib/constants/students";
import { EditStudentForm } from "./edit-student-form";
import { StudentSubnav } from "./student-subnav";
import { StudentSwitcher } from "./student-switcher";

interface Props {
  params: Promise<{ id: string }>;
  children: React.ReactNode;
}

/**
 * Student workspace (fix plan 13.0): one header + sub-navigation for every
 * per-student page. The class-year rail beside it comes from the parent
 * students layout (it is also the roster's switcher). Sub-pages render
 * only their content; this layout owns the chrome.
 */
export default async function StudentWorkspaceLayout({ params, children }: Props) {
  const { id } = await params;
  const [student, ctx, rail] = await Promise.all([
    getStudentByIdCached(id),
    resolveUserAndFirm(),
    getStudentRail(), // request-deduplicated with the students layout's rail
  ]);
  if (!student) return notFound();

  const permissionCtx = ctx
    ? { userId: ctx.userId, firmId: ctx.firmId, role: ctx.role, assignedStudentIds: [] }
    : null;
  const canManageStaff =
    !!permissionCtx && hasPermission(permissionCtx, "manage_staff");

  const profile = Array.isArray(student.student_profiles)
    ? student.student_profiles[0]
    : student.student_profiles;
  const familyName =
    (student.families as { household_name?: string } | null)?.household_name ??
    null;

  const editData = {
    id: student.id,
    first_name: student.first_name,
    last_name: student.last_name,
    graduation_year: student.graduation_year,
    school_name: student.school_name,
    school_type: student.school_type ?? null,
    status: student.status,
    preferred_name: student.preferred_name ?? null,
    academic_interests: student.academic_interests ?? null,
    extracurricular_summary: student.extracurricular_summary ?? null,
    gpa_unweighted: student.gpa_unweighted,
    gpa_weighted: student.gpa_weighted,
    class_rank: student.class_rank ?? null,
    profile: profile
      ? {
          citizenship_status: profile.citizenship_status ?? null,
          budget_range: profile.budget_range ?? null,
          financial_aid_interest: profile.financial_aid_interest ?? null,
        }
      : null,
  };

  return (
    <>
      <Header
        title={`${student.first_name} ${student.last_name}`}
        description={[
          student.graduation_year ? `Class of ${student.graduation_year}` : null,
          student.school_name?.trim(),
          familyName?.trim(),
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StudentSwitcher students={rail} currentId={id} />
            <StatusChip {...(STUDENT_STATUS_CHIPS[student.status as StudentStatus] ?? { tone: "neutral" })}>
              {STUDENT_STATUS_LABELS[student.status] ?? "Unknown status"}
            </StatusChip>
            <LinkButton
              href={`/students/${id}/progress?auto=0`}
              target="_blank"
              size="sm"
              variant="outline"
              icon="reports"
            >
              Progress report
            </LinkButton>
            <EditStudentForm student={editData} canArchive={canManageStaff} />
          </div>
        }
      />
      <StudentSubnav studentId={id} />
      <main className="@container/student-body p-4 sm:p-8">{children}</main>
    </>
  );
}
