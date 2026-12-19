import Link from "next/link";
import { StatCard } from "@/components/cards/stat-card";
import { Icon } from "@/components/ui/icon";
import { StatusIcon } from "@/components/ui/status-chip";
import type { CollegePlanRow, CollegePlanSummary } from "@/lib/colleges/plan";
import { PrivatePlanForm } from "./private-plan-form";
import { StartApplicationButton } from "./student-list-actions";
import { cn } from "@/lib/utils";

/**
 * Where the student's research stands, above the list. My College List is
 * for weighing the pool of colleges; the step-by-step work of applying
 * lives on Applications, so the only application figure here is the count
 * that hands off to that page. Built from the student-facing plan rows only
 * (lib/colleges/plan.ts), so nothing private to staff reaches it.
 */
export function CollegeListSummary({ summary }: { summary: CollegePlanSummary }) {
  const { total } = summary;
  return (
    <nav aria-label="College list research" className="grid auto-rows-fr grid-cols-2 gap-3 lg:grid-cols-4">
      <StatCard
        title="On my list"
        value={total}
        subtitle={summary.researching ? `${summary.researching} still researching` : total === 1 ? "college" : "colleges"}
        icon="colleges"
      />
      <StatCard
        title="Interest rated"
        value={`${summary.rated} of ${total}`}
        subtitle={summary.rated < total ? `${total - summary.rated} still to rate` : "All rated"}
        icon="approve"
        tone="teal"
      />
      <StatCard
        title="Open questions"
        value={summary.questions}
        subtitle={summary.questions === 1 ? "college to look into" : "colleges to look into"}
        icon="search"
        tone="amber"
      />
      <StatCard
        title="Applying"
        value={summary.applications}
        subtitle="Track steps in Applications"
        icon="applications"
        tone="slate"
        href="/student-applications"
      />
    </nav>
  );
}

/**
 * The foot of a college card: the student's own read on this college
 * (interest and open questions, both private to them) and, once there is
 * an application, one link over to it. Both are edited in place. Deadlines, checklists and writing
 * are tracked on Applications, not here; a college without an application
 * offers "Start application" to send it there.
 */
export function CollegeCardResearch({ row }: { row: CollegePlanRow }) {
  const app = row.application;
  return (
    <div className="inset mt-3 space-y-2 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className="flex items-center gap-2 text-gray-800">
          <StatusIcon name="lock" className="h-4 w-4 shrink-0 text-primary-700" />
          <span className="font-medium">My interest</span>
          {row.interest ? (
            <span role="img" aria-label={`${row.interest} out of 5`} className="flex gap-1">
              {[1, 2, 3, 4, 5].map((n) => (
                <span key={n} className={cn("h-2 w-2 rounded-full", n <= row.interest! ? "bg-primary-600" : "bg-gray-300")} />
              ))}
            </span>
          ) : (
            <span className="text-gray-600">Not rated</span>
          )}
        </p>
      </div>
      {row.questions && (
        <p className="line-clamp-2 whitespace-pre-wrap text-gray-700">
          <span className="font-medium text-gray-800">Open questions · </span>{row.questions}
        </p>
      )}
      <details>
        <summary className="cursor-pointer font-medium text-primary-700">
          {row.interest || row.questions ? "Edit interest and questions" : "Rate interest, add questions"}
          <span className="sr-only"> for {row.name}</span>
        </summary>
        <PrivatePlanForm row={row} stacked className="mt-2 border border-gray-200 bg-white" />
      </details>
      {!app && (
        <div className="border-t border-gray-200 pt-2">
          <StartApplicationButton studentCollegeId={row.id} collegeName={row.name} round={row.roundValue} />
        </div>
      )}
      {app && (
        <Link prefetch={false} href={app.href}
          className="flex items-center gap-2 border-t border-gray-200 pt-2 font-medium text-primary-700 hover:underline">
          <Icon name="applications" className="h-4 w-4 shrink-0" />
          <span>Application · {app.status}</span>
          <Icon name="next" className="ml-auto h-4 w-4 shrink-0" />
        </Link>
      )}
    </div>
  );
}
