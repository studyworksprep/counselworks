import { SectionCard } from "@/components/cards/section-card";
import { PageShell } from "@/components/layout/page-shell";
import { ArrowLink } from "@/components/ui/arrow-link";
import { Button } from "@/components/ui/button";
import { DateTile } from "@/components/ui/date-tile";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { LinkButton } from "@/components/ui/link-button";
import { StatusChip } from "@/components/ui/status-chip";
import { CASELOAD_FILTERS, type CaseloadFilters, type CaseloadIssue, type CaseloadRow } from "@/lib/applications/caseload";
import { STAGE_LABELS, STAGE_TONES } from "@/lib/constants/applications";
import type { getCounselorCaseload } from "@/lib/db/queries";
import { formatCalendarDate } from "@/lib/utils";

type CaseloadData = NonNullable<Awaited<ReturnType<typeof getCounselorCaseload>>>;

function pageHref(filters: CaseloadFilters, page: number) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value && key !== "page") params.set(key, value);
  params.set("page", String(page));
  return `/caseload?${params}`;
}

/** The caseload's own ranking: 0 is already late, 1 is close. */
function UrgencyChip({ issue }: { issue: CaseloadIssue }) {
  if (issue.priority === 0) return <StatusChip tone="problem">Overdue</StatusChip>;
  if (issue.priority === 1) return <StatusChip tone="attention" icon="clock">Due soon</StatusChip>;
  return null;
}

function FilterSelect({
  label,
  name,
  value,
  all,
  options,
}: {
  label: string;
  name: string;
  value?: string;
  /** The empty choice; left out where there is always a filter. */
  all?: string;
  options: readonly (readonly [string, string])[];
}) {
  return (
    <label className="block">
      <span className="field-label">{label}</span>
      <select className="field" aria-label={label} name={name} defaultValue={value ?? ""}>
        {all && <option value="">{all}</option>}
        {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </label>
  );
}

function CaseCard({ row }: { row: CaseloadRow }) {
  const late = row.issues.some((issue) => issue.kind === "overdue");
  return (
    <SectionCard
      title={`${row.student} · ${row.college}`}
      icon={row.collegeId ? "applications" : "tasks"}
      headingId={`case-${row.id}`}
      action={
        <LinkButton size="sm" variant="outline" icon="applications" href={row.readinessHref}>
          Open student applications
        </LinkButton>
      }
      className="[overflow-wrap:anywhere]"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        {row.collegeId && row.deadline && <DateTile date={row.deadline.slice(0, 10)} tone={late ? "danger" : undefined} />}
        <div className="min-w-0 flex-1 basis-56">
          {row.collegeId ? (
            <p className="flex flex-wrap items-center gap-2 text-sm text-gray-900">
              <span className="font-semibold">
                Deadline: {row.deadline ? formatCalendarDate(row.deadline) : "Not recorded"}
                {row.estimated && " (estimated — verify)"}
              </span>
              <StatusChip tone={row.stage ? STAGE_TONES[row.stage] ?? "neutral" : "neutral"}>
                {row.stage ? STAGE_LABELS[row.stage] ?? row.stage : "Application not started"}
              </StatusChip>
            </p>
          ) : (
            <p className="text-sm font-semibold text-gray-900">General essays and linked tasks</p>
          )}
          <p className="meta mt-0.5">
            Class of {row.year} ·{" "}
            {row.counselors.length ? `Counselor: ${row.counselors.map((c) => c.name).join(", ")}` : "No counselor assigned"}
          </p>
        </div>
      </div>
      {row.issues.length > 0 ? (
        <>
          <h3 className="eyebrow mb-2 mt-5">Next actions</h3>
          <ul className="row-list">
            {row.issues.map((issue, i) => (
              <li key={`${issue.kind}-${i}`} className="list-row">
                <ArrowLink href={issue.href}>{issue.label}</ArrowLink>
                <span className="flex flex-wrap items-center gap-2 text-sm text-gray-600">
                  <UrgencyChip issue={issue} />
                  {issue.owner}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="inset mt-4 text-sm text-gray-600">
          No tracked attention flags. Open the student&apos;s applications to review everything.
        </p>
      )}
      <ArrowLink icon={row.collegeId ? "colleges" : "essays"} href={row.workspaceHref} className="mt-4">
        {row.collegeId ? "Open college or application" : "Open essays"}
      </ArrowLink>
    </SectionCard>
  );
}

/** The counselor caseload, drawn from already-loaded data. */
export function CaseloadView({ data, filters }: { data: CaseloadData; filters: CaseloadFilters }) {
  return (
    <PageShell
      title="Counselor caseload"
      description="See who needs attention and open the work that moves each application forward."
    >
      <div className="space-y-6">
        <form key={JSON.stringify(filters)} action="/caseload" className="surface p-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
            <label className="block">
              <span className="field-label">Student name</span>
              <input className="field" aria-label="Student name" name="search" defaultValue={filters.search ?? ""} placeholder="Search students" />
            </label>
            <FilterSelect label="Counselor" name="counselor" value={filters.counselor} all="All accessible counselors" options={data.counselors.map((c) => [c.id, c.name])} />
            <FilterSelect label="Graduation year" name="year" value={filters.year} all="All years" options={data.years.map((y) => [String(y), String(y)])} />
            <FilterSelect label="College" name="college" value={filters.college} all="All colleges" options={data.colleges.map((c) => [c.id, c.name])} />
            <FilterSelect label="Attention needed" name="attention" value={data.attention} options={CASELOAD_FILTERS} />
          </div>
          <div className="form-actions items-center pt-4">
            <Button size="sm" icon="filter" type="submit">Apply filters</Button>
            <LinkButton size="sm" variant="ghost" icon="close" href="/caseload">Reset filters</LinkButton>
          </div>
        </form>

        <div>
          <p className="text-sm font-semibold text-gray-900" role="status">
            {data.total} matching work {data.total === 1 ? "group" : "groups"} across {data.students}{" "}
            {data.students === 1 ? "student" : "students"}
          </p>
          <p className="meta mt-0.5">
            {data.firmWide ? "Showing students you can access across the firm." : "Showing only students assigned to you."}{" "}
            Archived students are excluded. Sorted by urgency, then deadline, as of {formatCalendarDate(data.today)}.
            Priorities reflect recorded work; they do not certify that an application is complete.
          </p>
        </div>

        {data.rows.length === 0 ? (
          <div className="surface">
            <EmptyState
              icon={<Icon name="caseload" className="h-6 w-6" />}
              title="No work matches these filters"
              description="Try a broader filter or choose All work."
            />
          </div>
        ) : (
          <div className="space-y-4">{data.rows.map((row) => <CaseCard key={row.id} row={row} />)}</div>
        )}

        {data.pages > 1 && (
          <nav aria-label="Caseload pages" className="flex flex-wrap items-center gap-4 text-sm text-gray-700">
            {data.page > 1 && <ArrowLink back href={pageHref(filters, data.page - 1)}>Previous page</ArrowLink>}
            <span className="tabular-nums">Page {data.page} of {data.pages}</span>
            {data.page < data.pages && <ArrowLink href={pageHref(filters, data.page + 1)}>Next page</ArrowLink>}
          </nav>
        )}
      </div>
    </PageShell>
  );
}
