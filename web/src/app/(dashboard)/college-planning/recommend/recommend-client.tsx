"use client";

import { PriorityDetails } from "@/components/colleges/priority-details";
import { OfficialFacts } from "@/components/colleges/official-facts";
import { EmptyState } from "@/components/ui/empty-state";
import { CdsCredit } from "@/components/colleges/cds-credit";
import { Icon } from "@/components/ui/icon";
import { CollegePlanningTabs } from "@/components/colleges/college-planning-tabs";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AddToListButton } from "@/components/colleges/add-to-list-button";
import { PageShell } from "@/components/layout/page-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Select } from "@/components/ui/select";
import { StatusChip, StatusIcon } from "@/components/ui/status-chip";
import type { StatusTone } from "@/lib/constants/tones";

type FitComparison = {
  questionKey: string;
  answerId: string;
  revision: number;
  version: number;
  status: string;
  reason: string;
  points?: number;
};
type Excluded = {
  total: number;
  reasons: { reason: string; count: number }[];
  colleges: { id: string; name: string; state_region: string | null; score: number; reasons: string[]; namedByStudent: boolean }[];
};
const FIT_GROUPS = [
  { status: "match", title: "Fits" },
  { status: "mismatch", title: "Doesn't fit" },
  { status: "verify", title: "To check at this college" },
  { status: "unknown", title: "Missing data" },
  { status: "flexible", title: "No preference" },
] as const;

interface Recommendation {
  officialFacts?: import("@/lib/colleges/official/types").OfficialFact[];
  fitComparisons: FitComparison[];
  requirementMismatches: number;
  unverifiedRequirements?: string[];
  namedByStudent?: boolean;
  id: string;
  name: string;
  city: string | null;
  state_region: string | null;
  acceptance_rate: number | null;
  sat_avg: number | null;
  act_avg: number | null;
  tuition_out_state: number | null;
  net_price_avg: number | null;
  graduation_rate: number | null;
  institution_type: string | null;
  priorities?: import("@/lib/colleges/list-fit").PriorityEffect[];
  score: number;
  factors: string[];
  odds: "reach" | "target" | "likely" | null;
}

const ODDS: Record<string, { label: string; tone: StatusTone }> = {
  reach: { label: "Reach", tone: "attention" },
  target: { label: "Target", tone: "active" },
  likely: { label: "Likely", tone: "done" },
};

function pct(v: number | null) { return v == null ? "—" : `${(v * 100).toFixed(0)}%`; }
function usd(v: number | null) { return v == null ? "—" : `$${v.toLocaleString()}`; }

export function RecommendClient({
  students,
  selectedStudentId,
  studentData,
  recommendations,
  excluded,
  interviewVersion,
  hasWrittenDealbreakers,
}: {
  students: { id: string; name: string }[];
  selectedStudentId: string | null;
  studentData: Record<string, unknown> | null;
  recommendations: Recommendation[];
  excluded: Excluded | null;
  interviewVersion: 2 | 3;
  hasWrittenDealbreakers: boolean;
}) {
  const router = useRouter();

  function handleStudentChange(studentId: string) {
    if (studentId) {
      router.push(`/college-planning/recommend?student_id=${studentId}`);
    } else {
      router.push("/college-planning/recommend");
    }
  }

  const record = studentData as Record<string, unknown> | null;
  const profiles = record?.student_profiles as Record<string, unknown> | Record<string, unknown>[] | null | undefined;
  const profile = Array.isArray(profiles) ? profiles[0] : profiles;
  const scores = record
    ? [
        { label: "SAT", value: profile?.sat_score },
        { label: "ACT", value: profile?.act_score },
        { label: "GPA", value: record.gpa_unweighted },
      ].filter((score) => score.value != null)
    : [];

  return (
    <PageShell
      title="College Recommendations"
      description="Suggestions from the student's profile and interview answers"
    >
      <CollegePlanningTabs />
      <div className="surface mb-6 flex flex-wrap items-end gap-x-6 gap-y-3 p-5 sm:px-6">
        <div className="min-w-0 flex-1 basis-60 sm:max-w-sm">
          <Select
            id="recommend-student"
            label="Student"
            placeholder="Choose a student..."
            value={selectedStudentId ?? ""}
            onChange={(e) => handleStudentChange(e.target.value)}
            options={students.map((s) => ({ value: s.id, label: s.name }))}
          />
        </div>
        {scores.length > 0 && (
          <dl className="flex flex-wrap gap-2 text-sm">
            {scores.map((score) => (
              <div key={score.label} className="flex items-baseline gap-1.5 rounded-xl bg-canvas px-3 py-2">
                <dt className="text-gray-600">{score.label}</dt>
                <dd className="font-semibold tabular-nums text-ink-900">{String(score.value)}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      {selectedStudentId&&(interviewVersion===3
        ?<p className="mb-4 max-w-prose text-sm text-gray-600">The student’s choices and academic profile guide these matches. Missing information carries no penalty. Known conflicts with deal-breakers are excluded. Check any flagged requirements before recommending a school. Average net price is a general guide to cost. <CdsCredit /></p>
        :<p className="mb-4 max-w-prose text-sm text-gray-600">Direct student choices about size, setting, states and institution type can adjust ranking. Requirements that conflict with known college data appear after other options. Missing attributes remain unverified. Social life, learning style, support, programs and travel distance need counselor research and do not affect ranking. Average net price is not a personal aid offer. This student has not answered the new college-list questions yet.</p>)}
      {hasWrittenDealbreakers && (
        <p className="callout callout-info mb-4 text-sm">
          Review the student’s written deal-breakers in the interview. They don’t filter these results.
        </p>
      )}
      {!selectedStudentId ? (
        <EmptyState
          icon={<Icon name="students" className="h-6 w-6" />}
          title="Choose a student"
          description="You'll see colleges that fit their scores, preferences and interview answers."
        />
      ) : recommendations.length === 0 ? (
        <EmptyState
          icon={<Icon name="colleges" className="h-6 w-6" />}
          title="No recommendations yet"
          description="Add the student's test scores and preferences, and check that college data is synced."
        />
      ) : (
        <div className="space-y-4">
          {recommendations.map((rec, index) => {
            return (
              <Card key={rec.id}>
                <CardContent>
                  <div className="flex flex-wrap items-start gap-x-4 gap-y-3">
                    <span className="step-badge bg-primary-50 text-primary-700 ring-primary-200" aria-hidden="true">{index + 1}</span>
                    <div className="min-w-0 flex-1 basis-56">
                      <h2 className="section-title">
                        <Link href={`/college-planning/${rec.id}`} className="hover:text-primary-700 hover:underline">
                          {rec.name}
                        </Link>
                      </h2>
                      <p className="meta">
                        {[rec.city, rec.state_region].filter(Boolean).join(", ")}
                        {rec.institution_type && ` · ${rec.institution_type}`}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {rec.namedByStudent && <StatusChip tone="active" icon="person">Named by the student</StatusChip>}
                        {rec.odds && (
                          <StatusChip tone={ODDS[rec.odds].tone} icon="half">{ODDS[rec.odds].label} for this student</StatusChip>
                        )}
                        {!!rec.unverifiedRequirements?.length && (
                          <StatusChip tone="attention">
                            {rec.unverifiedRequirements.length} {rec.unverifiedRequirements.length === 1 ? "requirement" : "requirements"} to verify
                          </StatusChip>
                        )}
                      </div>
                      {rec.factors.length > 0 && (
                        <ul className="mt-3 space-y-1 text-sm text-gray-700">
                          {rec.factors.map((f, i) => (
                            <li key={i} className="flex items-start gap-1.5">
                              <StatusIcon name="check" className="mt-1 text-success-700" />
                              {f}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div className="flex items-center gap-4 max-sm:w-full max-sm:justify-between sm:flex-col sm:items-end sm:gap-3">
                      <p className="flex items-baseline gap-1.5 sm:flex-col sm:items-end sm:gap-0">
                        <span className="text-2xl font-bold tabular-nums text-primary-700">{rec.score}</span>
                        <span className="meta">match score</span>
                      </p>
                      {selectedStudentId && (
                        <AddToListButton
                          collegeId={rec.id}
                          collegeName={rec.name}
                          studentId={selectedStudentId}
                        />
                      )}
                    </div>
                  </div>
                  {!!rec.priorities?.length && <div className="mt-3"><PriorityDetails priorities={rec.priorities} staff /></div>}
                  {rec.fitComparisons.length>0&&(interviewVersion===3
                    ?<details className="inset mt-3"><summary className="cursor-pointer text-sm font-medium">Interview fit: {rec.fitComparisons.filter(f=>f.status==="match").length} fit, {rec.fitComparisons.filter(f=>f.status==="mismatch").length} don’t, {rec.fitComparisons.filter(f=>f.status==="verify" || f.status==="unknown").length} to check</summary><div className="mt-3 space-y-3">{FIT_GROUPS.map(group=>{const items=rec.fitComparisons.filter(f=>f.status===group.status);return items.length?<div key={group.status}><h4 className="eyebrow">{group.title}</h4><ul className="mt-1 space-y-1">{items.map((fit,i)=><li key={i} className="text-sm">{fit.reason}{fit.points?<span className="text-gray-500"> ({fit.points>0?"+":"−"}{Math.abs(fit.points)})</span>:null} <Link className="link" href={`/students/${selectedStudentId}/interview?question=${fit.questionKey}#interview-answer-${fit.answerId}`}>Source</Link></li>)}</ul></div>:null;})}</div></details>
                    :<details className="inset mt-3"><summary className="cursor-pointer text-sm font-medium">Interview fit: matches and questions to check</summary><ul className="mt-3 space-y-2">{rec.fitComparisons.map((fit,i)=><li key={i} className="text-sm"><span className="font-medium">{FIT_GROUPS.find((g) => g.status === fit.status)?.title ?? fit.status} · </span>{fit.reason} <Link className="link" href={`/students/${selectedStudentId}/interview?question=${fit.questionKey}#interview-answer-${fit.answerId}`}>Source {fit.questionKey}, v{fit.version}, revision {fit.revision}</Link></li>)}</ul></details>)}
                  <dl className="detail-grid mt-4 grid-cols-2 sm:grid-cols-4">
                    <div><dt>Accept rate</dt><dd>{pct(rec.acceptance_rate)}</dd></div>
                    <div><dt>SAT average</dt><dd>{rec.sat_avg ?? "—"}</dd></div>
                    <div><dt>Net price</dt><dd>{usd(rec.net_price_avg)}</dd></div>
                    <div><dt>Grad rate</dt><dd>{pct(rec.graduation_rate)}</dd></div>
                  </dl>
                  <OfficialFacts facts={rec.officialFacts} compact />
                </CardContent>
              </Card>
            );
          })}
          {excluded && excluded.total > 0 && (
            <Card>
              <CardContent className="py-4">
                <details>
                  <summary className="cursor-pointer font-semibold text-ink-900">
                    Excluded, and why: {excluded.total} college{excluded.total === 1 ? "" : "s"}
                  </summary>
                  <p className="meta mt-2">
                    Removed by a deal-breaker that catalog data contradicts, or ruled out by the student. Change the answer in the interview to bring a college back.
                  </p>
                  <ul className="mt-3 space-y-1 text-sm">
                    {excluded.reasons.map((r) => (
                      <li key={r.reason}>
                        {r.count} · {r.reason}
                      </li>
                    ))}
                  </ul>
                  {excluded.colleges.length > 0 && (
                    <>
                      <h4 className="mt-4 eyebrow">Highest-scoring excluded colleges</h4>
                      <ul className="mt-1 space-y-2 text-sm">
                        {excluded.colleges.map((c) => (
                          <li key={c.id} className="flex flex-wrap items-center justify-between gap-2">
                            <span>
                              <Link href={`/college-planning/${c.id}`} className="link">{c.name}</Link>
                              {c.namedByStudent && " · named by the student"}
                              <span className="text-gray-500"> · {c.reasons.join(" ")}</span>
                            </span>
                            {selectedStudentId && (
                              <AddToListButton collegeId={c.id} collegeName={c.name} studentId={selectedStudentId} />
                            )}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </details>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </PageShell>
  );
}
