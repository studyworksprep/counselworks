"use client";

import Link from "next/link";
import { useState } from "react";
import { CompareToggle } from "@/components/colleges/comparison-picker";
import { PrivatePlanForm } from "@/components/colleges/private-plan-form";
import { Select } from "@/components/ui/select";
import { StatusIcon } from "@/components/ui/status-chip";
import { sortCollegePlan, type CollegePlanRow } from "@/lib/colleges/plan";
import { PLAN_HREF, profileHref } from "@/lib/colleges/research-links";
import { formatCalendarDate } from "@/lib/utils";

const linkStyle = "font-semibold text-primary-700 underline underline-offset-2";
const sorts = [
  { value: "interest", label: "Highest interest" },
  { value: "deadline", label: "Application deadline" },
  { value: "round", label: "Round (A–Z)" },
  { value: "name", label: "College name" },
];
function PrivatePlan({ row }: { row: CollegePlanRow }) {
  return (
    <details className="mt-2">
      <summary className="cursor-pointer py-1 text-sm font-medium text-primary-700">
        Open questions · Edit plan<span className="sr-only"> for {row.name}</span>
        {row.questions && (
          <span className="mt-1 line-clamp-1 whitespace-pre-wrap font-normal text-gray-700">{row.questions}</span>
        )}
      </summary>
      <PrivatePlanForm row={row} className="mt-2" />
    </details>
  );
}

function NextSteps({ row }: { row: CollegePlanRow }) {
  const { application: app, writing } = row;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 lg:flex-col lg:items-start">
      {row.researching ? (
        <div className="flex flex-wrap items-center gap-x-2">
          <Link prefetch={false} className={linkStyle} href={profileHref(row.collegeId, PLAN_HREF)}>Research profile</Link>
          <CompareToggle collegeId={row.collegeId} collegeName={row.name} />
        </div>
      ) : app ? (
        <>
          <Link prefetch={false} className={linkStyle} href={app.href}>
            Application{app.checklist && ` · ${app.checklist.done} of ${app.checklist.total} complete`}
          </Link>
          {app.next && <Link prefetch={false} className={linkStyle} href={app.next.href}>{app.next.label}</Link>}
        </>
      ) : (
        <span>No linked application. Check with your counselor.</span>
      )}
      {writing ? (
        <Link prefetch={false} className={linkStyle} href={`/student-essays/planning?college=${row.id}`}>
          Writing · {writing.ready} of {writing.total} approved or final
        </Link>
      ) : row.applying ? (
        <Link prefetch={false} className={linkStyle} href={`/student-colleges/${row.id}#writing`}>Check writing requirements</Link>
      ) : null}
    </div>
  );
}

function Deadline({ row }: { row: CollegePlanRow }) {
  const deadline = row.application?.deadline;
  if (!deadline) return row.application?.open ? "Not set" : "None active";
  return (
    <>
      <time dateTime={deadline.date} className="font-semibold">{formatCalendarDate(deadline.date)}</time>
      <span className={deadline.kind === "past" ? "block text-xs font-semibold text-danger-700" : "meta block"}>
        {deadline.timing}
      </span>
      {deadline.source !== "explicit" && (
        <span className="block text-xs text-warning-800">
          {deadline.source === "estimate" ? "Estimate · confirm date" : "Confirm date"}
        </span>
      )}
    </>
  );
}

export function CollegePlan({ rows }: { rows: CollegePlanRow[] }) {
  const [sort, setSort] = useState("interest");
  return (
    <section aria-labelledby="plan-title" data-testid="college-plan" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="plan-title" className="section-title">My plan</h2>
          <p className="mt-1 flex items-start gap-2 text-sm text-gray-700">
            <StatusIcon name="lock" className="mt-0.5 h-4 w-4 shrink-0 text-primary-700" />
            Only you can see your interest ratings and open questions.
          </p>
        </div>
        <div className="w-full sm:w-56">
          <Select label="Sort colleges by" id="college-sort" options={sorts} value={sort}
            onChange={(event) => setSort(event.target.value)} />
        </div>
      </div>
      <ul className="surface divide-y divide-gray-200">
        {sortCollegePlan(rows, sort).map((row) => (
          <li key={row.id} className="min-w-0 p-4 text-sm text-gray-800 [overflow-wrap:anywhere]">
            <div className="grid items-start gap-3 lg:grid-cols-[1fr_1.55fr_1.05fr]">
              <div className="min-w-0">
                <h3 className="subsection-title">
                  <Link prefetch={false} className={linkStyle} href={`/student-colleges/${row.id}`}>{row.name}</Link>
                </h3>
                <p className="meta mt-1">{row.category} · {row.status}</p>
              </div>
              <dl className="grid grid-cols-[1fr_0.85fr_1.55fr] gap-2 tabular-nums">
                <div><dt className="meta">My interest</dt><dd>{row.interest ? `${row.interest}/5` : "Unrated"}</dd></div>
                <div><dt className="meta">Round</dt><dd>{row.round ?? "Not set"}</dd></div>
                <div><dt className="meta">Application deadline</dt><dd><Deadline row={row} /></dd></div>
              </dl>
              <NextSteps row={row} />
            </div>
            <PrivatePlan row={row} />
          </li>
        ))}
      </ul>
    </section>
  );
}
