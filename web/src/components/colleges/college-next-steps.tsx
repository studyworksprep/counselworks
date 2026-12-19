import Link from "next/link";
import { StatCard } from "@/components/cards/stat-card";
import { Icon } from "@/components/ui/icon";
import type { CollegePlanRow, CollegePlanSummary } from "@/lib/colleges/plan";
import { cn, formatCalendarDate } from "@/lib/utils";

/**
 * Where the student's list stands, above the list: one card per part of the
 * platform the list feeds (applications, deadlines, writing), each a link
 * to that part. Built from the student-facing plan rows only
 * (lib/colleges/plan.ts), so nothing private to staff reaches it.
 */
export function CollegeListSummary({ summary }: { summary: CollegePlanSummary }) {
  const { nextDeadline: next, writing } = summary;
  return (
    <nav aria-label="College list progress" className="grid auto-rows-fr grid-cols-2 gap-3 lg:grid-cols-4">
      <StatCard title="On my list" value={summary.total} subtitle={summary.total === 1 ? "college" : "colleges"} icon="colleges" />
      <StatCard
        title="Next deadline"
        value={next ? formatCalendarDate(next.date).replace(/, \d{4}$/, "") : "—"}
        subtitle={next ? `${next.name} · ${next.timing}` : "No open deadlines"}
        icon="due"
        tone={next?.kind === "past" || next?.kind === "today" ? "rose" : "amber"}
        href={next?.href}
      />
      <StatCard
        title="Applications"
        value={summary.applications ? `${summary.submitted} of ${summary.applications}` : "—"}
        subtitle={summary.applications ? "submitted" : "None started yet"}
        icon="applications"
        href="/student-applications"
      />
      <StatCard
        title="Writing"
        value={writing.total ? `${writing.ready} of ${writing.total}` : "—"}
        subtitle={writing.total ? "approved or final" : "No essays assigned yet"}
        icon="essays"
        href="/student-essays/planning"
      />
    </nav>
  );
}

const step = "flex items-center gap-2 font-medium text-primary-700 hover:underline";

/**
 * The foot of a college card: this college's deadline, application and
 * writing, each a link to where the student works on it.
 */
export function CollegeCardProgress({ row }: { row: CollegePlanRow }) {
  const { application: app, writing } = row;
  if (!app && !writing) return null;
  const deadline = app?.deadline;
  const urgent = deadline && deadline.kind !== "later";
  return (
    <ul aria-label={`Progress at ${row.name}`} className="inset mt-3 space-y-1.5 text-sm">
      {deadline && (
        <li className={cn("flex items-center gap-2", urgent ? "font-semibold text-danger-700" : "text-gray-800")}>
          <Icon name="due" className="h-4 w-4 shrink-0" />
          <span>
            Due <time dateTime={deadline.date}>{formatCalendarDate(deadline.date)}</time> · {deadline.timing}
            {deadline.source !== "explicit" && <span className="font-normal text-warning-800"> · confirm date</span>}
          </span>
        </li>
      )}
      {app && (
        <li>
          <Link prefetch={false} className={step} href={app.href}>
            <Icon name="applications" className="h-4 w-4 shrink-0" />
            {app.status}
            {app.checklist && ` · ${app.checklist.done} of ${app.checklist.total} checklist items`}
          </Link>
        </li>
      )}
      {app?.next && (
        <li>
          <Link prefetch={false} className={step} href={app.next.href}>
            <Icon name="next" className="h-4 w-4 shrink-0" />
            {app.next.label}
          </Link>
        </li>
      )}
      {writing && (
        <li>
          <Link prefetch={false} className={step} href={`/student-essays/planning?college=${row.id}`}>
            <Icon name="essays" className="h-4 w-4 shrink-0" />
            Writing · {writing.ready} of {writing.total} approved or final
          </Link>
        </li>
      )}
    </ul>
  );
}
