import { EssayRowList } from "@/components/essays/essay-row-list";
import { SectionCard } from "@/components/cards/section-card";
import { StatCard } from "@/components/cards/stat-card";
import { PageShell } from "@/components/layout/page-shell";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { LinkButton } from "@/components/ui/link-button";
import { essayPlanningPath } from "@/lib/essays/planning";
import { getApplicationReadiness, getInterviewStudents } from "@/lib/db/queries";

const FINISHED = new Set(["approved", "final"]);

/**
 * Shared Essays: every essay a student's counselor has shared with the
 * family, grouped by college, each opening the read-only essay page. It
 * loads nothing new: the rows come from the readiness projection, which
 * already returns only family-visible essays for a parent
 * (getApplicationReadiness), so student-private and staff-private drafts
 * never reach this page, by title or by count.
 */
export default async function FamilyEssaysPage() {
  const students = await getInterviewStudents();
  const sections = (await Promise.all(students.map(async (student) => {
    const data = await getApplicationReadiness(student.id);
    if (!data || data.surface !== "family") return null;
    const shared = data.rows.filter((row) => row.essay);
    const groups = [
      { id: null as string | null, name: "General essays", rows: shared.filter((row) => !row.schoolId) },
      ...data.schools.map((school) => ({ id: school.id as string | null, name: school.name, rows: shared.filter((row) => row.schoolId === school.id) })),
    ].filter((group) => group.rows.length > 0);
    return { student, shared, groups };
  }))).filter((section) => section !== null);
  const several = sections.length > 1;
  const total = sections.reduce((sum, section) => sum + section.shared.length, 0);

  return (
    <PageShell title="Shared Essays" icon="essays"
      description="Essays your student's counselor has shared with your family. Read only.">
      {total === 0 ? (
        <div className="surface max-w-3xl">
          <EmptyState
            icon={<Icon name="essays" className="h-6 w-6" />}
            title="No essays have been shared yet"
            description="Drafts stay between your student and their counselor until the counselor shares one with your family. Shared essays will appear here."
          />
        </div>
      ) : (
        <div className="space-y-8">
          {sections.map(({ student, shared, groups }) => {
            const name = `${student.first_name} ${student.last_name}`;
            const finished = shared.filter((row) => FINISHED.has(row.essay!.status)).length;
            return (
              <section key={student.id} aria-label={`${name} shared essays`} className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {several ? <h2 className="section-title">{name}</h2> : <span />}
                  <LinkButton size="sm" variant="outline" icon="essayPlanning" href={essayPlanningPath(student.id, "family")}>
                    Essay planning
                  </LinkButton>
                </div>
                <div className="grid auto-rows-fr grid-cols-2 gap-3 lg:grid-cols-3">
                  <StatCard title="Shared with you" value={shared.length} icon="essays" tone="indigo"
                    subtitle={shared.length === 1 ? "essay" : "essays"} />
                  <StatCard title="Finished" value={finished} icon="approve" tone="emerald" subtitle="Approved or final" />
                  <StatCard title="In progress" value={shared.length - finished} icon="edit" tone="sky"
                    subtitle="Still being written or reviewed" className="col-span-2 lg:col-span-1" />
                </div>
                {!shared.length && <p className="inset text-sm text-gray-700">No essays have been shared for {student.first_name} yet.</p>}
                {groups.map((group) => (
                  <SectionCard key={group.id ?? "general"} headingId={`essays-${student.id}-${group.id ?? "general"}`}
                    title={group.name} icon={group.id ? "colleges" : "essays"}
                    count={`${group.rows.filter((row) => FINISHED.has(row.essay!.status)).length} of ${group.rows.length} finished`}>
                    <EssayRowList rows={group.rows.map((row) => ({
                      id: row.essay!.id, href: `/family-essays/${row.essay!.id}`, title: row.title, status: row.essay!.status,
                    }))} />
                  </SectionCard>
                ))}
              </section>
            );
          })}
          <p className="meta">This is a partial family view. Private drafts are not listed or counted here.</p>
        </div>
      )}
    </PageShell>
  );
}
