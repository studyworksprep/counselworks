"use client";
import { ArrowLink } from "@/components/ui/arrow-link";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { PageShell } from "@/components/layout/page-shell";
import Link from "next/link";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { CategoryLabel } from "@/components/colleges/category-label";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Select } from "@/components/ui/select";
import { StatusChip } from "@/components/ui/status-chip";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/modals/modal";
import { syncCollegeScorecard, addCollegeResearchNote } from "@/lib/actions/colleges";
import { cn, formatDate, humanizeToken } from "@/lib/utils";
import type { StatusTone } from "@/lib/constants/tones";
import { Scattergram } from "@/components/colleges/scattergram";
import type { CollegeScattergramData } from "@/lib/db/queries";

interface CollegeData {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  state_region: string | null;
  country: string | null;
  website_url: string | null;
  application_platform: string | null;
  acceptance_rate: number | null;
  sat_avg: number | null;
  act_avg: number | null;
  undergraduate_size: number | null;
  tuition_in_state: number | null;
  tuition_out_state: number | null;
  net_price_avg: number | null;
  graduation_rate: number | null;
  retention_rate: number | null;
  earnings_median_10yr: number | null;
  median_debt: number | null;
  federal_loan_rate: number | null;
  institution_type: string | null;
  locale_type: string | null;
  scorecard_synced_at: string | null;
  usnews_national_rank: number | null;
  usnews_liberal_arts_rank: number | null;
  usnews_business_rank: number | null;
}

interface FitDimension {
  label: string;
  score: "strong" | "moderate" | "weak" | "unknown";
  detail: string;
}

interface FitStudent {
  student_college_id: string;
  student_id: string;
  student_name: string;
  category: string;
  counselor_fit_rating: number | null;
  dimensions: FitDimension[];
}

interface ResearchNote {
  id: string;
  title: string | null;
  body: string;
  note_type: string;
  created_at: string;
  author_name: string;
  student_name: string | null;
}

function pct(value: number | null) {
  if (value == null) return "—";
  return `${(value * 100).toFixed(1)}%`;
}

function usd(value: number | null) {
  if (value == null) return "—";
  return `$${value.toLocaleString()}`;
}

function num(value: number | null) {
  if (value == null) return "—";
  return value.toLocaleString();
}

/** Label-over-value facts; a sublabel says how to read the number. */
function Facts({ items, className }: {
  items: { label: string; value: React.ReactNode; sublabel?: string }[];
  className?: string;
}) {
  return (
    <dl className={cn("detail-grid grid-cols-2 sm:grid-cols-3", className)}>
      {items.map((item) => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd className="text-lg font-bold tracking-tight">{item.value}</dd>
          {item.sublabel && <dd className="meta font-normal">{item.sublabel}</dd>}
        </div>
      ))}
    </dl>
  );
}

const FIT_SCORES: Record<FitDimension["score"], { label: string; tone: StatusTone }> = {
  strong: { label: "Strong", tone: "done" },
  moderate: { label: "Moderate", tone: "attention" },
  weak: { label: "Weak", tone: "problem" },
  unknown: { label: "No data", tone: "neutral" },
};

function AddNoteModal({
  open,
  onClose,
  studentCollegeId,
  students,
}: {
  open: boolean;
  onClose: () => void;
  /** Fixed when opened from a student's row; otherwise the note asks who it is for. */
  studentCollegeId: string | null;
  students: FitStudent[];
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    if (studentCollegeId) formData.set("student_college_id", studentCollegeId);
    startTransition(async () => {
      const result = await addCollegeResearchNote(formData);
      if (result.error) {
        setError(result.error);
      } else {
        onClose();
        router.refresh();
      }
    });
  }

  return (
    <Modal open={open} onClose={onClose} title="Add Research Note">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <Alert>{error}</Alert>
        )}
        {!studentCollegeId && (
          <Select
            id="note-student"
            name="student_college_id"
            label="Student"
            required
            placeholder="Who is this note about?"
            options={students.map((s) => ({ value: s.student_college_id, label: s.student_name }))}
          />
        )}
        <Input id="note-title" name="title" label="Title" placeholder="Optional title" />
        <Textarea
          id="note-body"
          name="body"
          label="Note"
          required
          rows={4}
          placeholder="Research notes, observations, impressions..."
        />
        <div className="form-actions">
          <Button icon="add" type="submit" loading={isPending}>
            Add Note
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function CollegeDetailClient({
  college,
  fitStudents = [],
  researchNotes = [],
  scattergram,
}: {
  college: CollegeData;
  fitStudents?: FitStudent[];
  researchNotes?: ResearchNote[];
  /** The firm's decision history here (fix plan 13.2). */
  scattergram: CollegeScattergramData;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [syncError, setSyncError] = useState<string | null>(null);
  const [noteModal, setNoteModal] = useState<{ studentCollegeId: string | null } | null>(null);

  function handleSync() {
    setSyncError(null);
    startTransition(async () => {
      const result = await syncCollegeScorecard(college.id);
      if (result.error) {
        setSyncError(result.error);
      } else {
        router.refresh();
      }
    });
  }

  const hasData = !!college.scorecard_synced_at;
  const syncDate = college.scorecard_synced_at
    ? new Date(college.scorecard_synced_at).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : null;

  const location = [college.city, college.state_region]
    .filter(Boolean)
    .join(", ");

  const rankings = [
    { label: "National University", value: college.usnews_national_rank },
    { label: "Liberal Arts College", value: college.usnews_liberal_arts_rank },
    { label: "Undergrad Business", value: college.usnews_business_rank },
  ].filter((rank) => rank.value);

  return (
    <PageShell
      title={college.name}
      description={location || "College Research"}
      actions={
        <Button icon="refresh" variant="outline" onClick={handleSync} loading={isPending}>
          {isPending
            ? "Syncing..."
            : hasData
              ? "Refresh Scorecard Data"
              : "Fetch Scorecard Data"}
        </Button>
      }
    >
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <ArrowLink back href="/college-planning">All college lists</ArrowLink>
        {college.website_url && (
          <ArrowLink external icon="colleges" href={college.website_url}>Website</ArrowLink>
        )}
      </div>
      {syncError && (
        <Alert className="mb-4">{syncError}</Alert>
      )}

      <div className="space-y-6">
        {rankings.length > 0 && (
          <SectionCard title="US News Rankings" icon="reports" headingId="college-rankings">
            <Facts items={rankings.map((rank) => ({ label: rank.label, value: `#${rank.value}` }))} />
          </SectionCard>
        )}

        {!hasData ? (
          <Card>
            <EmptyState
              icon={<Icon name="colleges" className="h-6 w-6" />}
              title="No College Scorecard data yet"
              description="Fetch it to see admissions, cost and outcome figures for this college."
            />
          </Card>
        ) : (
          <>
            <SectionCard title="Overview" icon="colleges" headingId="college-overview">
              <Facts
                items={[
                  { label: "Type", value: college.institution_type ?? "—" },
                  { label: "Setting", value: college.locale_type ?? "—" },
                  { label: "Undergraduates", value: num(college.undergraduate_size) },
                  ...(college.application_platform
                    ? [{ label: "Application platform", value: humanizeToken(college.application_platform) }]
                    : []),
                ]}
              />
              <p className="meta mt-3">Data from College Scorecard · Last synced {syncDate}</p>
            </SectionCard>

            <SectionCard title="Admissions" icon="applications" headingId="college-admissions">
              <Facts
                items={[
                  { label: "Acceptance Rate", value: pct(college.acceptance_rate) },
                  { label: "Average SAT", value: college.sat_avg ?? "—", sublabel: "Composite" },
                  { label: "Average ACT", value: college.act_avg ?? "—", sublabel: "Composite midpoint" },
                ]}
              />
            </SectionCard>

            <SectionCard title="Cost and financial aid" icon="billing" headingId="college-cost">
              <Facts
                items={[
                  { label: "Tuition (In-State)", value: usd(college.tuition_in_state) },
                  { label: "Tuition (Out-of-State)", value: usd(college.tuition_out_state) },
                  { label: "Average net price", value: usd(college.net_price_avg), sublabel: "After financial aid" },
                  { label: "Median debt", value: usd(college.median_debt), sublabel: "At graduation" },
                  { label: "Federal loans", value: pct(college.federal_loan_rate), sublabel: "Share of students borrowing" },
                ]}
              />
            </SectionCard>

            <SectionCard title="Outcomes" icon="decisions" headingId="college-outcomes">
              <Facts
                items={[
                  { label: "Graduation Rate", value: pct(college.graduation_rate) },
                  { label: "Retention Rate", value: pct(college.retention_rate), sublabel: "First to second year" },
                  { label: "Median Earnings", value: usd(college.earnings_median_10yr), sublabel: "10 years after enrollment" },
                ]}
              />
            </SectionCard>
          </>
        )}

        {/* Admission outcomes — the firm's own scattergram (fix plan 13.2).
            Always rendered: the empty state tells staff how it fills. */}
        <div id="admissions-history" className="scroll-mt-6">
          <SectionCard
            title={`Admission outcomes at ${college.name}`}
            icon="viewTimeline"
            headingId="college-history"
          >
            <p className="-mt-2 mb-4 text-sm text-gray-600">
              Every decision your firm has recorded here, by test score and
              GPA. Students and families see the same history anonymized.
            </p>
            {scattergram.points.length === 0 ? (
              <SectionEmpty>
                No decisions recorded at this college yet. Record decisions
                on applications and they appear here.
              </SectionEmpty>
            ) : (
              <Scattergram
                points={scattergram.points}
                classYears={scattergram.classYears}
                showNames
                title={`Admission outcomes at ${college.name}: test score by GPA`}
              />
            )}
          </SectionCard>
        </div>

        {fitStudents.length > 0 && (
          <SectionCard title="Student fit" icon="students" headingId="college-fit" count={fitStudents.length}>
            <p className="-mt-2 mb-4 text-sm text-gray-600">
              How well this college matches each student who has it on their list.
            </p>
            <ul className="space-y-4">
              {fitStudents.map((fs) => (
                <li key={fs.student_college_id} className="tile-box p-4">
                  <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                    <div className="min-w-0 flex-1 basis-40">
                      <h3 className="font-semibold text-gray-900">
                        <Link href={`/students/${fs.student_id}/colleges/${fs.student_college_id}`} className="hover:underline">
                          {fs.student_name}
                        </Link>
                      </h3>
                      <p className="text-sm text-gray-700"><CategoryLabel category={fs.category} /></p>
                    </div>
                    <Button
                      icon="add"
                      variant="outline"
                      size="sm"
                      aria-label={`Add note about ${fs.student_name}`}
                      onClick={() => setNoteModal({ studentCollegeId: fs.student_college_id })}
                    >
                      Add Note
                    </Button>
                  </div>
                  <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {fs.dimensions.map((dim) => (
                      <div key={dim.label} className="inset">
                        <dt className="flex flex-wrap items-center justify-between gap-1 text-sm font-semibold text-gray-900">
                          {dim.label}
                          <StatusChip tone={FIT_SCORES[dim.score].tone}>{FIT_SCORES[dim.score].label}</StatusChip>
                        </dt>
                        <dd className="meta mt-1">{dim.detail}</dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ul>
          </SectionCard>
        )}

        <SectionCard
          title="Research notes"
          icon="edit"
          headingId="college-notes"
          count={researchNotes.length || undefined}
          action={
            fitStudents.length > 0 ? (
              <Button
                icon="add"
                variant="outline"
                size="sm"
                onClick={() =>
                  setNoteModal({
                    studentCollegeId: fitStudents.length === 1 ? fitStudents[0].student_college_id : null,
                  })
                }
              >
                Add Note
              </Button>
            ) : undefined
          }
        >
          {researchNotes.length === 0 ? (
            <SectionEmpty>
              No research notes yet.
              {fitStudents.length === 0 &&
                " Add this college to a student's list to start adding notes."}
            </SectionEmpty>
          ) : (
            <ul className="row-list">
              {researchNotes.map((note) => (
                <li key={note.id} className="list-row">
                  <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                    {note.title && <p className="font-semibold text-gray-900">{note.title}</p>}
                    <p className="whitespace-pre-wrap text-sm text-gray-700">{note.body}</p>
                    <p className="meta mt-1">
                      {[note.author_name, note.student_name && `about ${note.student_name}`, formatDate(note.created_at)]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      {noteModal && (
        <AddNoteModal
          open={!!noteModal}
          onClose={() => setNoteModal(null)}
          studentCollegeId={noteModal.studentCollegeId}
          students={fitStudents}
        />
      )}
    </PageShell>
  );
}
