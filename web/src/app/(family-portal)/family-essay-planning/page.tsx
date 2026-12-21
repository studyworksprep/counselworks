import { redirect } from "next/navigation";
import { PageShell } from "@/components/layout/page-shell";
import { IconTile } from "@/components/ui/icon-tile";
import { LinkButton } from "@/components/ui/link-button";
import { getInterviewStudents } from "@/lib/db/queries";

/** Essay planning for a family: straight to the board with one student, a short chooser with several. */
export default async function FamilyEssayPlanningIndex() {
  const students = await getInterviewStudents();
  if (students.length === 1) redirect(`/family-essay-planning/${students[0].id}`);
  return (
    <PageShell title="Essay planning" icon="essayPlanning" description="Choose a student to see their family-shared writing plans.">
      <ul className="grid gap-4 sm:grid-cols-2">
        {students.map((student) => (
          <li key={student.id} className="surface flex flex-wrap items-center gap-3 p-5">
            <IconTile icon="essayPlanning" />
            <div className="min-w-0 flex-1 basis-40">
              <p className="subsection-title">{student.first_name} {student.last_name}</p>
              <p className="meta">Shared essays, approved planning notes, stories and narratives</p>
            </div>
            <LinkButton size="sm" trailingIcon="next" href={`/family-essay-planning/${student.id}`}
              aria-label={`Open essay planning for ${student.first_name} ${student.last_name}`}>Open</LinkButton>
          </li>
        ))}
      </ul>
      {!students.length && <p className="inset text-sm text-gray-600">No student is linked to this account yet.</p>}
    </PageShell>
  );
}
