import Link from "next/link";
import { SectionCard } from "@/components/cards/section-card";
import { PageShell } from "@/components/layout/page-shell";
import { Alert } from "@/components/ui/alert";
import { ArrowLink } from "@/components/ui/arrow-link";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { StatusChip } from "@/components/ui/status-chip";
import { taskDue } from "@/lib/tasks/portal-board";
import { formatCalendarDate } from "@/lib/utils";

type Name = { first_name: string; last_name: string };

export interface ReviewQueueTask {
  id: string;
  title: string;
  needs_attention: boolean | null;
  due_on: string | null;
  due_at: string | null;
  students: Name | Name[] | null;
}

function QueueRow({ task, timezone }: { task: ReviewQueueTask; timezone: string }) {
  const student = Array.isArray(task.students) ? task.students[0] : task.students;
  const { day } = taskDue(task, timezone);
  return (
    <li className="list-row group relative py-3 transition-colors hover:border-primary-300">
      <div className="min-w-0 flex-1 basis-56">
        <Link
          className="font-semibold text-gray-900 after:absolute after:inset-0 after:rounded-xl [overflow-wrap:anywhere] group-hover:text-primary-700"
          href={`/tasks/${task.id}`}
        >
          {task.title}
        </Link>
        <p className="meta mt-0.5">
          {[
            student && `${student.first_name} ${student.last_name}`,
            day && `Due ${formatCalendarDate(day)}`,
            task.needs_attention && "Prerequisite reopened, check preserved work",
          ].filter(Boolean).join(" · ") || "Firm task"}
        </p>
      </div>
      {task.needs_attention ? (
        <StatusChip tone="attention">Needs attention</StatusChip>
      ) : (
        <StatusChip tone="active">To review</StatusChip>
      )}
      <Icon name="next" className="h-4 w-4 text-gray-500 transition-transform group-hover:translate-x-0.5" />
    </li>
  );
}

/** The review queue, drawn from already-loaded data. */
export function ReviewQueueView({
  available,
  tasks,
  timezone,
}: {
  available: boolean;
  tasks: ReviewQueueTask[];
  timezone: string;
}) {
  const groups = [
    { id: "to-review", title: "Submitted to you", icon: "approve", rows: tasks.filter((t) => !t.needs_attention) },
    { id: "attention", title: "Plans needing attention", icon: "workflows", rows: tasks.filter((t) => t.needs_attention) },
  ] as const;

  return (
    <PageShell title="Needs review" description="Your submitted reviews and accessible plans needing attention">
      <ArrowLink back href="/tasks" className="mb-5">All tasks</ArrowLink>
      {!available && (
        <Alert className="mb-6">
          The review queue is temporarily unavailable. <Link href="/tasks/review" className="link">Try again</Link> or{" "}
          <Link href="/dashboard" className="link">return to the dashboard</Link>.
        </Alert>
      )}
      {available && tasks.length === 0 && (
        <div className="surface">
          <EmptyState
            icon={<Icon name="approve" className="h-6 w-6" />}
            title="You're all caught up"
            description="No work is waiting for your review."
          />
        </div>
      )}
      <div className="space-y-6">
        {groups.map(({ id, title, icon, rows }) => rows.length > 0 && (
          <SectionCard key={id} title={title} icon={icon} tone="amber" count={rows.length} headingId={`queue-${id}`}>
            <ul className="row-list">
              {rows.map((task) => <QueueRow key={task.id} task={task} timezone={timezone} />)}
            </ul>
          </SectionCard>
        ))}
      </div>
    </PageShell>
  );
}
