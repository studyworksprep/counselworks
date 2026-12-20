import Link from "next/link";
import { notFound } from "next/navigation";
import { ApplicationsBoard } from "@/components/applications/applications-board";
import { ApplicationExtras, ApplicationStats } from "@/components/applications/applications-summary";
import { SectionCard } from "@/components/cards/section-card";
import { LinkButton } from "@/components/ui/link-button";
import { buildApplicationOverview } from "@/lib/applications/overview";
import { collegeWorkspacePath } from "@/lib/colleges/workspace";
import { ROUND_FULL_LABELS } from "@/lib/constants/applications";
import { getApplicationReadiness, getApplications, getFirmTodayIso, getStudentByIdCached } from "@/lib/db/queries";
import { formatCalendarDate, humanizeToken } from "@/lib/utils";
import { ApplicationsClient } from "@/app/(dashboard)/applications/applications-client";

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ search?: string; round?: string }>;
}

/**
 * Student Applications (fix plan 13.0): the firm-wide Applications views,
 * pinned to this student, with the student filter fixed and hidden. The
 * default view here is the list that also serves the student and family
 * portals: one row per college with deadline, stage, checklist and writing
 * progress, opening to the detail the separate Readiness tab used to hold.
 * Board and Timeline remain for moving applications between stages.
 */
export default async function StudentApplicationsPage({ params, searchParams }: Props) {
  const [{ id }, filters] = await Promise.all([params, searchParams]);
  const filtered = !!(filters.search || filters.round);
  const [student, applications, today, readiness, all] = await Promise.all([
    getStudentByIdCached(id),
    // Stage and deadline filter client-side so the overview counts the season.
    getApplications({
      search: filters.search,
      round: filters.round,
      studentId: id,
    }),
    getFirmTodayIso(),
    // Enforces staff assignment itself; null when this counselor may not see the student.
    getApplicationReadiness(id),
    // The list is never narrowed by the board's search and round filters.
    filtered ? getApplications({ studentId: id }) : null,
  ]);
  if (!student) return notFound();

  const overview = readiness?.surface === "staff"
    ? buildApplicationOverview(readiness, (all ?? applications).map((app) => ({
        id: app.id, submitted_at: app.submitted_on, submitted_is_day: true, decision_result: app.decision_result,
      })))
    : null;
  const started = new Set(readiness?.applications.map((app) => app.studentCollegeId));
  const waiting = readiness?.schools.filter((school) => !started.has(school.id)) ?? [];

  return (
    <ApplicationsClient
      applications={applications}
      students={[]}
      today={today}
      embed={{ studentId: id, basePath: `/students/${id}/applications` }}
      readiness={overview && (
        <div className="space-y-6">
          <ApplicationStats overview={overview} notStarted={waiting.length} />
          <ApplicationsBoard rows={overview.rows} surface="staff" />
          {waiting.length > 0 && (
            <SectionCard title="On the college list, not started" icon="colleges" count={waiting.length} headingId="not-started"
              action={<LinkButton size="sm" variant="ghost" href={`/students/${id}/colleges`} trailingIcon="next">College list</LinkButton>}>
              <p className="meta mb-3">Start an application from the row actions on the student&apos;s college list.</p>
              <ul className="row-list">
                {waiting.map((school) => (
                  <li key={school.id} className="list-row flex flex-wrap items-baseline justify-between gap-3">
                    <Link prefetch={false} className="link" href={collegeWorkspacePath(school.id, id, "staff")}>{school.name}</Link>
                    <span className="meta">
                      {school.round ? ROUND_FULL_LABELS[school.round] ?? humanizeToken(school.round) : "Round not set"}
                      {school.deadline && ` · Due ${formatCalendarDate(school.deadline)}`}
                    </span>
                  </li>
                ))}
              </ul>
            </SectionCard>
          )}
          <ApplicationExtras overview={overview} />
        </div>
      )}
    />
  );
}
