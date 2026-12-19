import { redirect } from "next/navigation";
import Link from "next/link";
import { PageShell } from "@/components/layout/page-shell";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ApplicationsIcon } from "@/components/icons";
import { ApplicationCard } from "@/components/applications/application-card";
import { submissionState } from "@/lib/constants/applications";
import { getFirmTodayIso, getStudentApplications, getStudentCollegeList } from "@/lib/db/queries";
import { PLAN_HREF } from "@/lib/colleges/research-links";
import { CollegePlan } from "./college-plan";
import { formatCalendarDate } from "@/lib/utils";

const SUBMITTED_STAGES = new Set(["submitted", "under_review", "decision_received"]);

type Props = { searchParams: Promise<{ view?: string | string[] }> };

export default async function StudentApplicationsPage({ searchParams }: Props) {
  const planning = (await searchParams).view === "plan";
  const [applications, today, list] = await Promise.all([
    getStudentApplications(),
    getFirmTodayIso(),
    // The Planning view lists every college on the list, with or without
    // an application, so it reads the student-facing plan rows.
    planning ? getStudentCollegeList(true) : null,
  ]);

  if (!applications) redirect("/sign-in");
  const plan = list?.plan ?? null;
  const layout = (
    <nav aria-label="Applications layout" className="pill-tabs">
      <Link href="/student-applications" className="pill-tab" prefetch={false}
        aria-current={!planning ? "page" : undefined}>Cards</Link>
      <Link href={PLAN_HREF} className="pill-tab" prefetch={false}
        aria-current={planning ? "page" : undefined}>Planning view</Link>
    </nav>
  );

  const submitted = applications.filter(
    (app) => SUBMITTED_STAGES.has(app.stage) || (app.stage === "withdrawn" && app.submitted_at)
  ).length;
  // The next deadline still ahead of an application that isn't in yet.
  const next = applications
    .filter(
      (app) =>
        app.deadline_at &&
        app.deadline_at.slice(0, 10) >= today &&
        submissionState(app) === "open"
    )
    .sort((a, b) => a.deadline_at!.localeCompare(b.deadline_at!))[0];

  return (
    <PageShell
      title="My Applications"
      description="Track the status of your college applications"
    >
      {planning ? (
        <div className="space-y-6">
          {layout}
          {plan?.length ? <CollegePlan rows={plan} /> : (
            <Card className="max-w-3xl">
              <EmptyState
                icon={<ApplicationsIcon className="h-5 w-5" />}
                title="No colleges on your list yet"
                description="The planning view lists every college on your list with its deadline and next steps."
                actionLabel="View your college list"
                actionHref="/student-colleges"
              />
            </Card>
          )}
        </div>
      ) : applications.length === 0 ? (
        <Card className="max-w-3xl">
          <EmptyState
            icon={<ApplicationsIcon className="h-5 w-5" />}
            title="No applications yet"
            description="Your counselor will help you build your college list."
            actionLabel="View your college list"
            actionHref="/student-colleges"
          />
        </Card>
      ) : (
        <div className="space-y-6">
          <dl className="grid overflow-hidden surface sm:grid-cols-3">
            <div className="border-b border-gray-100 px-5 py-4 sm:border-b-0 sm:border-r">
              <dt className="text-xs font-medium text-gray-600">Applications</dt>
              <dd className="mt-0.5 text-xl font-bold tabular-nums text-gray-900">
                {applications.length}
              </dd>
            </div>
            <div className="border-b border-gray-100 px-5 py-4 sm:border-b-0 sm:border-r">
              <dt className="text-xs font-medium text-gray-600">Submitted</dt>
              <dd className="mt-0.5 text-xl font-bold tabular-nums text-gray-900">
                {submitted}
              </dd>
            </div>
            <div className="px-5 py-4">
              <dt className="text-xs font-medium text-gray-600">Next deadline</dt>
              <dd className="mt-0.5 flex flex-wrap items-baseline gap-x-2">
                {next ? (
                  <>
                    <span className="text-xl font-bold tabular-nums text-gray-900">
                      {formatCalendarDate(next.deadline_at!)}
                    </span>
                    <span className="text-sm text-gray-600">{next.college_name}</span>
                  </>
                ) : (
                  <span className="text-sm text-gray-600">None upcoming</span>
                )}
              </dd>
            </div>
          </dl>

          {layout}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
            {applications.map((app) => (
              <ApplicationCard key={app.id} app={app} surface="student" today={today} />
            ))}
          </div>
        </div>
      )}
    </PageShell>
  );
}
