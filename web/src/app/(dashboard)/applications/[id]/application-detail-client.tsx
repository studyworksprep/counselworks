"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useWriteRefresh } from "@/lib/hooks/use-write-refresh";
import Link from "next/link";
import { PageShell } from "@/components/layout/page-shell";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { SummaryPanel } from "@/components/cards/summary-panel";
import { stageIcon } from "@/components/applications/stage-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/modals/modal";
import { ArrowLink } from "@/components/ui/arrow-link";
import { StatusChip } from "@/components/ui/status-chip";
import { ESSAY_STATUS_LABELS, ESSAY_STATUS_TONES } from "@/lib/constants/essays";
import { WORKFLOW_STATUS_LABELS, WORKFLOW_STATUS_TONES } from "@/lib/constants/tasks";
import { COLLEGE_LIST_CATEGORY_LABELS } from "@/lib/constants/colleges";
import { formatCalendarDate, formatDate, humanizeToken } from "@/lib/utils";
import {
  updateApplicationDetails,
  previewApplicationSchedule,
  updateApplicationDecision,
  updateApplicationChecklist,
} from "@/lib/actions/applications";
import { updateEssayLink } from "@/lib/actions/essays";
import {
  APPLICATION_ROUNDS,
  ROUND_FULL_LABELS,
  DECISION_LABELS,
  DECISION_RESULTS,
  DECISION_TONES,
  DEPOSIT_STATUS_LABELS,
  DEPOSIT_STATUS_OPTIONS,
  STAGE_LABELS,
  STAGE_TONES,
  buildDefaultChecklist,
  parseChecklist,
  submissionState,
  type ChecklistItem,
} from "@/lib/constants/applications";
import {
  AidAwardsCard,
  type AidAwardItem,
} from "@/components/aid/aid-awards-card";
import { pickTuitionEstimate } from "@/lib/constants/aid";
import { QuickLinks } from "@/components/ui/quick-links";

interface EssayRow {
  id: string;
  title: string;
  essay_type: string;
  status: string;
  visibility_scope: string;
  current_version_number: number;
  updated_at: string;
}

interface ApplicationDetail {
  id: string;
  application_type: string;
  stage: string;
  deadline_at: string | null;
  submitted_at: string | null;
  decision_at: string | null;
  decision_result: string | null;
  decision_revision: number;
  today: string;
  financial_aid_required: boolean;
  checklist_json: unknown;
  cost_of_attendance: number | null;
  student_college_id: string;
  student_id: string;
  college_id: string;
  students: unknown;
  colleges: unknown;
  student_colleges: unknown;
  aid_awards: AidAwardItem[];
  essays: EssayRow[];
  supplementWorkflows: { id: string; name: string; status: string }[];
  unlinkedEssays: { id: string; title: string; essay_type: string }[];
}

function one<T>(value: unknown): T | null {
  if (!value) return null;
  return (Array.isArray(value) ? value[0] : value) as T;
}

export function ApplicationDetailClient({
  application,
}: {
  application: ApplicationDetail;
}) {
  const router = useRouter();
  const [showEdit, setShowEdit] = useState(false);
  const [showDecision, setShowDecision] = useState(false);
  const [decisionResult, setDecisionResult] = useState(application.decision_result ?? "accepted");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  // Repaints after writes go through useWriteRefresh: the action's own
  // revalidation payload is intermittently discarded client-side (PR #17).
  const commitWrite = useWriteRefresh();

  const student = one<{
    id: string;
    first_name: string;
    last_name: string;
    graduation_year: number;
    families: unknown;
  }>(application.students);
  const studentHomeState =
    one<{ state_region: string | null }>(student?.families)?.state_region ??
    null;
  const college = one<{
    id: string;
    name: string;
    city: string | null;
    state_region: string | null;
    application_platform: string | null;
    tuition_in_state: number | null;
    tuition_out_state: number | null;
    net_price_avg: number | null;
  }>(application.colleges);
  const listRow = one<{
    id: string;
    category: string;
    deposit_status: string | null;
  }>(application.student_colleges);

  // Optimistic checklist (fix plan 8.10): toggles apply instantly to local
  // state; a short debounce batches the write into one round-trip.
  const [checklist, setChecklist] = useState<ChecklistItem[]>(
    () =>
      parseChecklist(application.checklist_json) ??
      buildDefaultChecklist({
        round: application.application_type,
        financialAidRequired: application.financial_aid_required,
      })
  );
  const checklistFlush = useRef<ReturnType<typeof setTimeout> | null>(null);
  const doneCount = checklist.filter((c) => c.done).length;

  function handleToggle(key: string, done: boolean) {
    setChecklist((prev) => {
      const next = prev.map((item) =>
        item.key === key ? { ...item, done } : item
      );
      if (checklistFlush.current) clearTimeout(checklistFlush.current);
      checklistFlush.current = setTimeout(async () => {
        const result = await updateApplicationChecklist(application.id, next);
        if ("error" in result && result.error) {
          setError(result.error);
          router.refresh();
        }
      }, 600);
      return next;
    });
  }

  const [schedulePreview,setSchedulePreview]=useState<Awaited<ReturnType<typeof previewApplicationSchedule>>["preview"]>();
  function handleEditSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();setError(null);const formData=new FormData(e.currentTarget);
    startTransition(async()=>{
      if(!schedulePreview){const result=await previewApplicationSchedule(application.id,formData);if(result.error)setError(result.error);else setSchedulePreview(result.preview);return;}
      formData.set("schedule_preview",JSON.stringify(schedulePreview));
      const result=await updateApplicationDetails(application.id,formData);
      if(result.error){setError(result.error);setSchedulePreview(undefined);return;}
      setSchedulePreview(undefined);commitWrite(()=>setShowEdit(false));
    });
  }

  function handleDecisionSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await updateApplicationDecision(
        application.id,
        (formData.get("decision_result") as string) || "",
        {
          revision: application.decision_revision,
          decisionDate: (formData.get("decision_at") as string) || undefined,
          depositStatus:
            (formData.get("deposit_status") as string) || undefined,
          createFollowUpTask: formData.get("create_follow_up") === "on",
        }
      );
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      commitWrite(() => setShowDecision(false));
    });
  }

  function handleLinkEssay(essayId: string) {
    if (!essayId) return;
    startTransition(async () => {
      const result = await updateEssayLink(essayId, application.student_college_id);
      if (result && "error" in result && result.error) {
        setError(result.error);
        return;
      }
      commitWrite();
    });
  }

  // Deadlines are calendar dates: the due day itself is not late yet.
  const overdue =
    !!application.deadline_at &&
    submissionState(application) === "open" &&
    application.deadline_at.slice(0, 10) < application.today;
  const decision = application.decision_result;

  function openEdit() {
    setError(null);
    setShowEdit(true);
  }

  function openDecision() {
    setError(null);
    setDecisionResult(decision ?? "accepted");
    setShowDecision(true);
  }

  return (
    <PageShell
      title={college?.name ?? "Application"}
      description={[
        student && `${student.first_name} ${student.last_name}`,
        student && `Class of ${student.graduation_year}`,
        ROUND_FULL_LABELS[application.application_type] ?? application.application_type,
      ]
        .filter(Boolean)
        .join(" · ")}
      actions={
        <Button icon="edit" variant="outline" onClick={openEdit}>
          Edit Details
        </Button>
      }
    >
      <ArrowLink back href="/applications" className="mb-5">All applications</ArrowLink>
      {error && !showEdit && !showDecision && <Alert className="mb-5">{error}</Alert>}
      <SummaryPanel
        headingId="application-status"
        icon={stageIcon(application.stage)}
        tone={
          decision
            ? DECISION_TONES[decision] ?? "neutral"
            : overdue
              ? "problem"
              : STAGE_TONES[application.stage] ?? "neutral"
        }
        tinted={!!decision || overdue || application.stage !== "not_started"}
        label={decision ? "Decision" : "Stage"}
        title={
          decision
            ? DECISION_LABELS[decision] ?? humanizeToken(decision)
            : STAGE_LABELS[application.stage] ?? humanizeToken(application.stage)
        }
        detail={
          decision
            ? application.decision_at && `Received ${formatCalendarDate(application.decision_at)}`
            : overdue && "The deadline has passed and no submission is recorded."
        }
        action={
          <Button
            icon={decision ? "edit" : "stageDecision"}
            variant={!decision && submissionState(application) === "closed" ? "primary" : "outline"}
            onClick={openDecision}
          >
            {decision ? "Update decision" : "Record Decision"}
          </Button>
        }
        facts={[
          {
            label: "Deadline",
            value: application.deadline_at ? formatCalendarDate(application.deadline_at) : "Not set",
          },
          {
            label: "Submitted",
            value: application.submitted_at ? formatDate(application.submitted_at) : "Not yet",
          },
          {
            label: "Financial aid forms",
            value: application.financial_aid_required ? "Required" : "Not required",
          },
          ...(listRow?.deposit_status
            ? [{
                label: "Deposit",
                value: DEPOSIT_STATUS_LABELS[listRow.deposit_status] ?? humanizeToken(listRow.deposit_status),
              }]
            : []),
        ]}
      />
      {/* The application's workspaces, as icon-led buttons (design refresh). */}
      <QuickLinks
        className="my-6"
        label="Application workspaces"
        links={[
          { href: `/applications/${application.id}/review`, label: "Final review & handoff", icon: "finalReview", prefetch: false },
          { href: `/applications/${application.id}/follow-through`, label: "Application follow-through", icon: "followThrough" },
          { href: `/applications/${application.id}/decisions`, label: "Decision and enrollment", icon: "decisions" },
          ...(student
            ? [{ href: `/students/${student.id}/colleges/${application.student_college_id}`, label: "College workspace", icon: "colleges" as const, prefetch: false }]
            : []),
        ]}
      />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <SectionCard
            title="Requirements checklist"
            icon="tasks"
            headingId="requirements"
            action={
              <span className="meta tabular-nums">
                {doneCount}/{checklist.length} complete
              </span>
            }
          >
            <div className="meter mb-4" aria-hidden="true">
              <div
                className="bg-primary-600"
                style={{ width: `${(doneCount / Math.max(checklist.length, 1)) * 100}%` }}
              />
            </div>
            <ul className="grid gap-2 sm:grid-cols-2">
              {checklist.map((item) => (
                <li key={item.key}>
                  <label className="option-card h-full">
                    <input
                      type="checkbox"
                      checked={item.done}
                      disabled={isPending}
                      onChange={(e) => handleToggle(item.key, e.target.checked)}
                    />
                    {item.label}
                  </label>
                </li>
              ))}
            </ul>
          </SectionCard>

          <SectionCard
            title="Essays"
            icon="essays"
            headingId="application-essays"
            count={application.essays.length || undefined}
          >
            {application.essays.length === 0 ? (
              <SectionEmpty>No essays linked to this application yet.</SectionEmpty>
            ) : (
              <ul className="row-list">
                {application.essays.map((essay) => (
                  <li
                    key={essay.id}
                    className="list-row group relative py-3 transition-colors hover:border-primary-300"
                  >
                    <div className="min-w-0 flex-1 basis-48">
                      <Link
                        href={`/essays/${essay.id}`}
                        className="font-semibold text-gray-900 after:absolute after:inset-0 after:rounded-xl [overflow-wrap:anywhere] group-hover:text-primary-700"
                      >
                        {essay.title}
                      </Link>
                      <p className="meta">
                        Version {essay.current_version_number} · updated {formatDate(essay.updated_at)}
                      </p>
                    </div>
                    <StatusChip tone={ESSAY_STATUS_TONES[essay.status] ?? "neutral"}>
                      {ESSAY_STATUS_LABELS[essay.status] ?? humanizeToken(essay.status)}
                    </StatusChip>
                  </li>
                ))}
              </ul>
            )}
            {application.unlinkedEssays.length > 0 && (
              <div className="mt-5">
                <label htmlFor="link-essay-select" className="field-label">
                  Link an existing essay
                </label>
                <select
                  id="link-essay-select"
                  key={application.unlinkedEssays.length}
                  onChange={(e) => handleLinkEssay(e.target.value)}
                  disabled={isPending}
                  defaultValue=""
                  className="field"
                >
                  <option value="">Select an essay…</option>
                  {application.unlinkedEssays.map((essay) => (
                    <option key={essay.id} value={essay.id}>
                      {essay.title}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </SectionCard>

          {/* Financial aid (fix plan 10.6; in-state basis 11.4) */}
          <AidAwardsCard
            applicationId={application.id}
            costOfAttendance={application.cost_of_attendance}
            tuitionEstimate={pickTuitionEstimate(college, studentHomeState)}
            awards={application.aid_awards ?? []}
          />
        </div>

        <div className="min-w-0 space-y-6">
          <SectionCard title="College" icon="colleges" headingId="application-college">
            <p className="font-semibold text-gray-900">{college?.name}</p>
            <p className="meta mt-0.5">
              {[
                [college?.city, college?.state_region].filter(Boolean).join(", "),
                college?.application_platform && `via ${college.application_platform}`,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {listRow && (
              <p className="meta">
                On the college list as{" "}
                {(COLLEGE_LIST_CATEGORY_LABELS[listRow.category] ?? humanizeToken(listRow.category)).toLowerCase()}
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              {college && (
                <ArrowLink icon="colleges" href={`/college-planning/${college.id}`}>College profile</ArrowLink>
              )}
              {student && (
                <ArrowLink href={`/students/${student.id}/colleges`}>Full college list</ArrowLink>
              )}
            </div>
          </SectionCard>

          <SectionCard title="Supplement plan" icon="workflows" headingId="application-supplements">
            {application.supplementWorkflows.length === 0 ? (
              <SectionEmpty>
                None yet. Add one from the student&apos;s college list to plan
                supplement drafts against this deadline.
              </SectionEmpty>
            ) : (
              <ul className="row-list">
                {application.supplementWorkflows.map((wf) => (
                  <li key={wf.id} className="list-row">
                    <span className="min-w-0 flex-1 basis-32 text-sm font-semibold text-gray-900 [overflow-wrap:anywhere]">
                      {wf.name}
                    </span>
                    <StatusChip tone={WORKFLOW_STATUS_TONES[wf.status] ?? "neutral"}>
                      {WORKFLOW_STATUS_LABELS[wf.status] ?? humanizeToken(wf.status)}
                    </StatusChip>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        </div>
      </div>

      {/* Edit details modal */}
      <Modal
        open={showEdit}
        onClose={() => !isPending && setShowEdit(false)}
        title="Edit application details"
      >
        <form onSubmit={handleEditSubmit} onChange={()=>setSchedulePreview(undefined)} className="space-y-4">
          {error && (
            <Alert>{error}</Alert>
          )}
          <Select
            id="application_type"
            name="application_type"
            label="Application round"
            defaultValue={application.application_type}
            options={APPLICATION_ROUNDS.map((r) => ({
              value: r.value,
              label: r.label,
            }))}
          />
          <Input
            id="deadline_at"
            name="deadline_at"
            label="Deadline"
            type="date"
            defaultValue={
              application.deadline_at
                ? application.deadline_at.slice(0, 10)
                : ""
            }
          />
          <label className="check-row">
            <input
              type="checkbox"
              name="financial_aid_required"
              defaultChecked={application.financial_aid_required}
            />
            Financial aid application required (adds FAFSA/CSS to new
            checklists)
          </label>
          {schedulePreview && <div className="inset space-y-2 text-sm text-gray-700">
            <p>Confirm the deadline with the college. Accepting saves the application and these open plan dates together. Completed work and manual dates are preserved.</p>
            {!schedulePreview.deadline && <p>No confirmed deadline. Linked dates will be cleared until a deadline is entered.</p>}
            {schedulePreview.changes.length===0 && <p>No linked open dates need updating.</p>}
            {schedulePreview.changes.map(c=><p key={c.id}>{c.title}: {c.old_date ?? 'No date'} → {c.new_date ?? 'No date'}</p>)}
          </div>}
          <div className="form-actions">
            <Button icon={schedulePreview ? "approve" : "preview"} type="submit" loading={isPending}>
              {schedulePreview ? 'Accept changes' : 'Preview changes'}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowEdit(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Modal>

      {/* Decision modal */}
      <Modal
        open={showDecision}
        onClose={() => !isPending && setShowDecision(false)}
        title="Record decision"
        description="Updates the application, the college list, and the decision reports."
      >
        <form onSubmit={handleDecisionSubmit} className="space-y-4">
          {error && (
            <Alert>{error}</Alert>
          )}
          <Select
            id="decision_result"
            name="decision_result"
            label="Decision"
            defaultValue={application.decision_result ?? "accepted"}
            onChange={(e) => setDecisionResult(e.target.value)}
            options={DECISION_RESULTS.map((d) => ({
              value: d.value,
              label: d.label,
            }))}
          />
          <Input
            id="decision_at"
            name="decision_at"
            label="Decision date"
            type="date"
            required
            max={application.today}
            defaultValue={
              application.decision_at
                ? application.decision_at.slice(0, 10)
                : application.today
            }
          />
          {decisionResult === "accepted" && (
            <Select
              id="deposit_status"
            name="deposit_status"
              label="Deposit / enrollment"
              defaultValue={listRow?.deposit_status ?? ""}
              options={[...DEPOSIT_STATUS_OPTIONS]}
            />
          )}
          {(decisionResult === "waitlisted" ||
            decisionResult === "deferred") && (
            <label className="check-row">
              <input
                type="checkbox"
                name="create_follow_up"
                defaultChecked
              />
              Prepare a follow-up in the decision workspace
            </label>
          )}
          <div className="form-actions">
            <Button icon="stageDecision" type="submit" loading={isPending}>
              Record decision
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowDecision(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Modal>
    </PageShell>
  );
}
