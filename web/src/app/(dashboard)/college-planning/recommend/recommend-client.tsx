"use client";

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
import { Badge } from "@/components/ui/badge";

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
  usnews_national_rank: number | null;
  usnews_liberal_arts_rank: number | null;
  score: number;
  factors: string[];
  odds: "reach" | "target" | "likely" | null;
}

const ODDS_BADGE: Record<string, { label: string; variant: "danger" | "primary" | "success" }> = {
  reach: { label: "Reach", variant: "danger" },
  target: { label: "Target", variant: "primary" },
  likely: { label: "Likely", variant: "success" },
};

function pct(v: number | null) { return v == null ? "--" : `${(v * 100).toFixed(0)}%`; }
function usd(v: number | null) { return v == null ? "--" : `$${v.toLocaleString()}`; }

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

  const profile = studentData
    ? Array.isArray((studentData as Record<string, unknown>).student_profiles)
      ? ((studentData as Record<string, unknown>).student_profiles as Record<string, unknown>[])[0]
      : (studentData as Record<string, unknown>).student_profiles as Record<string, unknown> | null
    : null;

  return (
    <PageShell
      title="College Recommendations"
      description="Rule-based suggestions using profile information and direct interview preferences"
    >
      <CollegePlanningTabs />
      {/* Student selector */}
      <Card className="mb-6">
        <CardContent className="py-4">
          <div className="flex items-end gap-4">
            <Select
              label="Select a Student"
              placeholder="Choose a student..."
              value={selectedStudentId ?? ""}
              onChange={(e) => handleStudentChange(e.target.value)}
              options={students.map((s) => ({ value: s.id, label: s.name }))}
              className="max-w-sm"
            />
            {studentData && profile && (
              <div className="flex gap-4 text-sm text-gray-500">
                {(profile as Record<string, unknown>).sat_score != null && (
                  <span>{`SAT: ${(profile as Record<string, unknown>).sat_score}`}</span>
                )}
                {(profile as Record<string, unknown>).act_score != null && (
                  <span>{`ACT: ${(profile as Record<string, unknown>).act_score}`}</span>
                )}
                {(studentData as Record<string, unknown>).gpa_unweighted != null && (
                  <span>{`GPA: ${(studentData as Record<string, unknown>).gpa_unweighted}`}</span>
                )}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {selectedStudentId&&(interviewVersion===3
        ?<p className="mb-4 text-sm text-gray-600">Ranked by the student’s interview, academic profile and college data. Known conflicts with deal-breakers are excluded. Check any flagged requirements before recommending a school. Average net price is a general guide to cost. <CdsCredit /></p>
        :<p className="mb-4 text-sm text-gray-600">Direct student choices about size, setting, states and institution type can adjust ranking. Requirements that conflict with known college data appear after other options. Missing attributes remain unverified. Social life, learning style, support, programs and travel distance need counselor research and do not affect ranking. Average net price is not a personal aid offer. This student has not answered the new college-list questions yet.</p>)}
      {hasWrittenDealbreakers && (
        <p className="mb-4 text-sm text-gray-700">
          Review the student’s written deal-breakers in the interview. They don’t filter these results.
        </p>
      )}
      {!selectedStudentId ? (
        <EmptyState
          icon={<Icon name="students" />}
          title="Select a student"
          description="See personalized college recommendations based on their academic profile, test scores, geographic preferences, and financial needs."
        />
      ) : recommendations.length === 0 ? (
        <EmptyState
          icon={<Icon name="colleges" />}
          title="No recommendations found for this student."
          description="Make sure the student has test scores and preferences filled in, and that colleges have scorecard data synced."
        />
      ) : (
        <div className="space-y-4">
          {recommendations.map((rec, index) => {
            const rank = rec.usnews_national_rank
              ? `#${rec.usnews_national_rank}`
              : rec.usnews_liberal_arts_rank
                ? `#${rec.usnews_liberal_arts_rank} LAC`
                : null;

            return (
              <Card key={rec.id}>
                <CardContent className="py-4">
                  <div className="flex items-start justify-between">
                    <div className="flex items-start gap-4">
                      <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary-100 text-primary-700 flex items-center justify-center text-sm font-bold">
                        {index + 1}
                      </div>
                      <div>
                        <Link
                          href={`/college-planning/${rec.id}`}
                          className="text-lg font-semibold text-primary-600 hover:text-primary-700"
                        >
                          {rec.name}
                        </Link>
                        <p className="text-sm text-gray-500">
                          {[rec.city, rec.state_region].filter(Boolean).join(", ")}
                          {rec.institution_type && ` · ${rec.institution_type}`}
                        </p>
                        {rec.namedByStudent && (
                          <Badge variant="primary" className="mt-1 mr-1">
                            Named by the student
                          </Badge>
                        )}
                        {!!rec.unverifiedRequirements?.length && (
                          <Badge variant="warning" className="mt-1 mr-1">
                            {rec.unverifiedRequirements.length} {rec.unverifiedRequirements.length === 1 ? "requirement" : "requirements"} to verify
                          </Badge>
                        )}
                        {rec.odds && (
                          <Badge
                            variant={ODDS_BADGE[rec.odds].variant}
                            className="mt-1"
                          >
                            {ODDS_BADGE[rec.odds].label} for this student
                          </Badge>
                        )}
                        <div className="flex flex-wrap gap-1 mt-2">
                          {rec.factors.map((f, i) => (
                            <Badge key={i} variant="success">
                              {f}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0 ml-4 space-y-2">
                      <div>
                        <div className="text-2xl font-bold text-primary-600">
                          {rec.score}
                        </div>
                        <p className="text-xs text-gray-500">match score</p>
                      </div>
                      {selectedStudentId && (
                        <AddToListButton
                          collegeId={rec.id}
                          collegeName={rec.name}
                          studentId={selectedStudentId}
                        />
                      )}
                    </div>
                  </div>
                  {rec.fitComparisons.length>0&&(interviewVersion===3
                    ?<details className="mt-4 rounded-lg bg-gray-50 p-3"><summary className="cursor-pointer text-sm font-medium">Interview fit: {rec.fitComparisons.filter(f=>f.status==="match").length} fit, {rec.fitComparisons.filter(f=>f.status==="mismatch").length} don’t, {rec.fitComparisons.filter(f=>f.status==="verify").length} to check</summary><div className="mt-3 space-y-3">{FIT_GROUPS.map(group=>{const items=rec.fitComparisons.filter(f=>f.status===group.status);return items.length?<div key={group.status}><h4 className="eyebrow">{group.title}</h4><ul className="mt-1 space-y-1">{items.map((fit,i)=><li key={i} className="text-sm">{fit.reason}{fit.points?<span className="text-gray-500"> ({fit.points>0?"+":"−"}{Math.abs(fit.points)})</span>:null} <Link className="link" href={`/students/${selectedStudentId}/interview?question=${fit.questionKey}#interview-answer-${fit.answerId}`}>Source</Link></li>)}</ul></div>:null;})}</div></details>
                    :<details className="mt-4 rounded-lg bg-gray-50 p-3"><summary className="cursor-pointer text-sm font-medium">Interview fit: matches and questions to check</summary><ul className="mt-3 space-y-2">{rec.fitComparisons.map((fit,i)=><li key={i} className="text-sm"><span className="font-medium">{fit.status} · </span>{fit.reason} <Link className="link" href={`/students/${selectedStudentId}/interview?question=${fit.questionKey}#interview-answer-${fit.answerId}`}>Source {fit.questionKey}, v{fit.version}, revision {fit.revision}</Link></li>)}</ul></details>)}
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-5 mt-4 pt-3 border-t border-gray-100">
                    <div>
                      <p className="text-xs text-gray-500">Accept Rate</p>
                      <p className="text-sm font-medium">{pct(rec.acceptance_rate)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">SAT Avg</p>
                      <p className="text-sm font-medium">{rec.sat_avg ?? "--"}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Net Price</p>
                      <p className="text-sm font-medium">{usd(rec.net_price_avg)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Grad Rate</p>
                      <p className="text-sm font-medium">{pct(rec.graduation_rate)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Rank</p>
                      <p className="text-sm font-medium">{rank ?? "--"}</p>
                    </div>
                  </div>
                  <OfficialFacts facts={rec.officialFacts} compact />
                </CardContent>
              </Card>
            );
          })}
          {excluded && excluded.total > 0 && (
            <Card>
              <CardContent className="py-4">
                <details>
                  <summary className="cursor-pointer text-sm font-medium">
                    Excluded, and why: {excluded.total} college{excluded.total === 1 ? "" : "s"}
                  </summary>
                  <p className="mt-2 text-xs text-gray-500">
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
