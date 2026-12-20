import Link from "next/link";
import { SectionCard } from "@/components/cards/section-card";
import { StatCard } from "@/components/cards/stat-card";
import type { ApplicationOverview } from "@/lib/applications/overview";
import { ESSAY_STATUS_LABELS, ESSAY_STATUS_PORTAL_LABELS } from "@/lib/constants/essays";
import { taskPath, type TaskSurface } from "@/lib/constants/task-links";
import { TASK_STATUS_LABELS } from "@/lib/constants/tasks";
import { formatCalendarDate, formatDate, humanizeToken } from "@/lib/utils";

const shortDay = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

const ESSAY_BASE: Record<TaskSurface, string> = { staff: "/essays", student: "/student-essays", family: "/family-essays" };

/**
 * The four figures above an applications list: how many, how many handed
 * in, the next deadline and what needs attention. Shared by the student,
 * family and counselor pages so the three read the same way.
 */
export function ApplicationStats({ overview, notStarted = 0 }: { overview: ApplicationOverview; notStarted?: number }) {
  const { summary, surface } = overview;
  return (
    <div className="grid auto-rows-fr grid-cols-2 gap-3 lg:grid-cols-4">
      <StatCard title="Applications" value={summary.total} icon="applications"
        subtitle={notStarted ? `${notStarted} more not started` : summary.total === 1 ? "college" : "colleges"} />
      <StatCard title="Submitted" value={`${summary.submitted} of ${summary.total}`} icon="send" tone="emerald"
        subtitle={summary.decided ? `${summary.decided} with a decision`
          : surface === "staff" ? "Recorded on each application" : "Recorded by your counselor"} />
      <StatCard title="Next deadline" value={summary.next ? shortDay(summary.next.date) : "None"} icon="due"
        subtitle={summary.next ? `${summary.next.name}${summary.next.timing ? `, ${summary.next.timing}` : ""}` : "Nothing upcoming"} />
      <StatCard title="Needs attention" value={summary.attention} icon="warning" tone={summary.attention ? "rose" : "slate"}
        subtitle={summary.attention ? "Due soon, past due or to confirm" : "Nothing urgent"} />
    </div>
  );
}

/**
 * What belongs to the application season but to no single row of the
 * list: essays not tied to one college, and linked tasks the list could
 * not place. `idPrefix` keeps heading ids unique when a page shows more
 * than one student.
 */
export function ApplicationExtras({ overview, idPrefix = "" }: { overview: ApplicationOverview; idPrefix?: string }) {
  const { surface } = overview;
  const essayLabels = surface === "staff" ? ESSAY_STATUS_LABELS : ESSAY_STATUS_PORTAL_LABELS;
  return (
    <>
      {overview.generalEssays.length > 0 && (
        <SectionCard title={surface === "family" ? "Shared general essays" : "General essays"} icon="essays"
          count={overview.generalEssays.length} headingId={`${idPrefix}general-essays`}>
          <p className="meta mb-3">Essays that are not linked to one college, such as the personal statement.</p>
          <ul className="row-list">
            {overview.generalEssays.map((essay) => (
              <li key={essay.id} className="list-row flex flex-wrap items-baseline justify-between gap-3">
                <Link prefetch={false} className="link" href={`${ESSAY_BASE[surface]}/${essay.id}`}>{essay.title}</Link>
                <span className="meta">{essayLabels[essay.status] ?? humanizeToken(essay.status)}</span>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}
      {overview.otherTasks.length > 0 && (
        <SectionCard title="Other application tasks" icon="tasks" count={overview.otherTasks.length} headingId={`${idPrefix}other-tasks`}>
          <ul className="row-list">
            {overview.otherTasks.map((task) => (
              <li key={task.id} className="list-row flex flex-wrap items-baseline justify-between gap-3">
                <Link prefetch={false} className="link" href={taskPath(task.id, surface)}>{task.title}</Link>
                <span className="meta">
                  {TASK_STATUS_LABELS[task.status] ?? humanizeToken(task.status)}
                  {task.due && ` · Due ${task.dueIsDay ? formatCalendarDate(task.due) : formatDate(task.due)}`}
                </span>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}
    </>
  );
}
