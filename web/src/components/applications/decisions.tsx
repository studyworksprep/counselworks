"use client";
import { useEffect, useId, useState, useTransition } from "react";
import { PageShell } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/modals/modal";
import {
  recordApplicationDecision,
  saveApplicationNextStep,
  shareApplicationNextStep,
  scheduleApplicationNextStep,
  createDecisionLetter,
  addDecisionChecklist,
} from "@/lib/actions/application-decisions";
import {
  NEXT_STEP_LABELS,
  NEXT_STEP_STATUSES,
  NEXT_STEP_STATUS_TONES,
} from "@/lib/applications/decisions";
import {
  DECISION_RESULTS,
  DECISION_TONES,
  DEPOSIT_STATUS_LABELS,
  DEPOSIT_STATUS_OPTIONS,
  STAGE_LABELS,
} from "@/lib/constants/applications";
import { cn, formatCalendarDate, formatDate, humanizeToken } from "@/lib/utils";
import type { getApplicationDecisions } from "@/lib/db/queries";
import { ArrowLink } from "@/components/ui/arrow-link";
import { Icon } from "@/components/ui/icon";
import { IconTile } from "@/components/ui/icon-tile";
import { StatusChip } from "@/components/ui/status-chip";
import { TONE_ICON, TONE_SURFACE } from "@/components/ui/tones";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { ProgressBar } from "@/components/structure/progress-bar";
import {
  DateTile,
  FollowUps,
  SharingNote,
  WorkspaceNotices,
} from "@/components/applications/workspace-parts";
import { ESSAY_STATUS_LABELS, ESSAY_STATUS_PORTAL_LABELS } from "@/lib/constants/essays";
import { nextStepResolved, nextStepSummary } from "@/lib/applications/workspace-summary";
import { ApplicationWorkspaceTabs } from "@/components/applications/application-workspace-tabs";
import { Timeline } from "@/components/structure/timeline";

type Data = NonNullable<Awaited<ReturnType<typeof getApplicationDecisions>>>;
type Item = Data["items"][number];
type Result = { error?: string; data?: Data | null };
const field = "field mt-1";
const decisionLabel = (value: string | null) =>
  DECISION_RESULTS.find((d) => d.value === value)?.label ?? "Not recorded";
const enrollmentLabel = (value: string | null) =>
  (value && DEPOSIT_STATUS_LABELS[value]) || "Not recorded";
function useUnsaved(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
}

function DecisionEditor({
  data,
  onClose,
  onSaved,
}: {
  data: Data;
  onClose: () => void;
  onSaved: (d: Data) => void;
}) {
  const id = useId(),
    [pending, start] = useTransition(),
    [error, setError] = useState(""),
    [discard, setDiscard] = useState(false);
  const [revision] = useState(data.application.revision);
  const [form, setForm] = useState({
    result: data.application.result ?? "accepted",
    decidedOn: data.application.decidedOn ?? data.today,
    depositStatus: data.application.depositStatus,
    prepareFollowUp: false,
  });
  const [original] = useState(JSON.stringify(form)),
    dirty = original !== JSON.stringify(form);
  useUnsaved(dirty);
  const close = () => {
    if (pending) return;
    if (dirty) setDiscard(true);
    else onClose();
  };
  return (
    <Modal
      open
      trapFocus
      onClose={close}
      title="Record decision and enrollment"
      size="lg"
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setError("");
          start(async () => {
            try {
              const r = await recordApplicationDecision({
                ...form,
                applicationId: data.application.id,
                revision,
              });
              if (r.error) setError(r.error);
              else if (r.data) {
                onSaved(r.data);
                onClose();
              }
            } catch {
              setError("Unable to save. Your edits are still here.");
            }
          });
        }}
      >
        <p className="text-sm text-gray-600">
          Decision facts and enrollment status are visible to the student and
          linked parents. A new dated entry preserves the previous record.
          Earlier next-step reminders pause for review.
        </p>
        <p className="text-sm">
          Record the college’s actual decision and any externally confirmed
          enrollment. Deposits and college responses happen in the college’s
          portal.
        </p>
        <fieldset disabled={pending} className="space-y-3">
          <label className="block text-sm font-medium" htmlFor={`${id}-result`}>
            Decision
            <select
              id={`${id}-result`}
              aria-label="Decision"
              className={field}
              value={form.result}
              onChange={(e) =>
                setForm({
                  ...form,
                  result: e.target.value,
                  depositStatus:
                    e.target.value === "accepted" ? form.depositStatus : "",
                  prepareFollowUp: false,
                })
              }
            >
              {DECISION_RESULTS.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium" htmlFor={`${id}-date`}>
            Decision date
            <input
              id={`${id}-date`}
              className={field}
              type="date"
              required
              max={data.today}
              value={form.decidedOn}
              onChange={(e) => setForm({ ...form, decidedOn: e.target.value })}
            />
          </label>
          {form.result === "accepted" && (
            <label
              className="block text-sm font-medium"
              htmlFor={`${id}-deposit`}
            >
              Deposit / enrollment
              <select
                id={`${id}-deposit`}
                aria-label="Deposit / enrollment"
                className={field}
                value={form.depositStatus}
                onChange={(e) =>
                  setForm({ ...form, depositStatus: e.target.value })
                }
              >
                {DEPOSIT_STATUS_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {["waitlisted", "deferred"].includes(form.result) && (
            <label className="check-row">
              <input
                type="checkbox"
                checked={form.prepareFollowUp}
                onChange={(e) =>
                  setForm({ ...form, prepareFollowUp: e.target.checked })
                }
              />
              Prepare a response-planning next step
            </label>
          )}
        </fieldset>
        {error && (
          <p role="alert" className="callout callout-danger">
            {error}
          </p>
        )}
        <div className="form-actions">
          <Button type="submit" loading={pending}>
            Save decision
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={close}
            disabled={pending}
          >
            Cancel
          </Button>
          {discard && (
            <Button type="button" variant="danger" onClick={onClose}>
              Discard decision edits
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
}
function StepEditor({
  data,
  item,
  onClose,
  onSaved,
}: {
  data: Data;
  item?: Item;
  onClose: () => void;
  onSaved: (d: Data) => void;
}) {
  const id = useId(),
    [pending, start] = useTransition(),
    [error, setError] = useState(""),
    [discard, setDiscard] = useState(false);
  const [decisionRevision] = useState(data.application.revision),
    [revision] = useState(item?.revision ?? 0);
  const [form, setForm] = useState({
    title: item?.title ?? "",
    status: item?.current ? item.status : "needed",
    dueOn: item?.due_on ?? "",
    completedOn: item?.current ? (item.completed_on ?? "") : "",
    notes: item?.notes ?? "",
    essayId: item?.essayUnavailable ? "keep" : (item?.essay_id ?? ""),
    documentId: item?.documentUnavailable ? "keep" : (item?.document_id ?? ""),
  });
  const [original] = useState(JSON.stringify(form)),
    dirty = original !== JSON.stringify(form);
  useUnsaved(dirty);
  const change = (key: keyof typeof form, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setDiscard(false);
  };
  const close = () => {
    if (pending) return;
    if (dirty) setDiscard(true);
    else onClose();
  };
  return (
    <Modal
      open
      trapFocus
      onClose={close}
      title={
        item && !item.current
          ? "Review step for current decision"
          : item
            ? "Edit next step"
            : "Add next step"
      }
      size="lg"
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setError("");
          start(async () => {
            try {
              const r = await saveApplicationNextStep({
                ...form,
                applicationId: data.application.id,
                id: item?.id,
                revision,
                decisionRevision,
                kind: item?.kind ?? data.kind,
                dueOn: form.dueOn || null,
                completedOn: form.completedOn || null,
                essayId:
                  form.essayId === "keep" ? undefined : form.essayId || null,
                documentId:
                  form.documentId === "keep"
                    ? undefined
                    : form.documentId || null,
              });
              if (r.error) setError(r.error);
              else if (r.data) {
                onSaved(r.data);
                onClose();
              }
            } catch {
              setError("Unable to save. Your edits are still here.");
            }
          });
        }}
      >
        <p className="text-sm text-gray-600">
          Shared with the student and counseling team. Changes pause parent
          access until the student shares this step again. Documents and writing
          keep their own permissions.
        </p>
        {item && !item.current && (
          <p className="text-sm font-medium">
            Check the deadline, instructions and linked work against the new
            decision. Completion starts as Needed; earlier task history is
            preserved.
          </p>
        )}
        <fieldset disabled={pending} className="space-y-3">
          <label className="block text-sm font-medium" htmlFor={`${id}-title`}>
            Step name
            <input
              id={`${id}-title`}
              className={field}
              required
              maxLength={160}
              value={form.title}
              onChange={(e) => change("title", e.target.value)}
            />
          </label>
          <label className="block text-sm font-medium" htmlFor={`${id}-status`}>
            Step status
            <select
              id={`${id}-status`}
              aria-label="Step status"
              className={field}
              value={form.status}
              onChange={(e) => {
                change("status", e.target.value);
                if (e.target.value !== "completed") change("completedOn", "");
              }}
            >
              {NEXT_STEP_STATUSES.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium" htmlFor={`${id}-due`}>
            College response or requirement deadline
            <input
              id={`${id}-due`}
              className={field}
              type="date"
              value={form.dueOn}
              onChange={(e) => change("dueOn", e.target.value)}
            />
          </label>
          <p className="text-xs text-gray-600">
            Use the deadline verified in the college portal. Schedule a separate
            follow-up below to choose who receives reminders.
          </p>
          {form.status === "completed" && (
            <label
              className="block text-sm font-medium"
              htmlFor={`${id}-completed`}
            >
              Confirmed complete on
              <input
                id={`${id}-completed`}
                className={field}
                type="date"
                required
                max={data.today}
                value={form.completedOn}
                onChange={(e) => change("completedOn", e.target.value)}
              />
            </label>
          )}
          <label className="block text-sm font-medium" htmlFor={`${id}-notes`}>
            Step notes or confirmation reference
            <textarea
              id={`${id}-notes`}
              aria-label="Step notes or confirmation reference"
              className={field}
              rows={3}
              maxLength={4000}
              value={form.notes}
              onChange={(e) => change("notes", e.target.value)}
            />
          </label>
          <label className="block text-sm font-medium" htmlFor={`${id}-essay`}>
            Linked writing
            <select
              id={`${id}-essay`}
              aria-label="Linked writing"
              className={field}
              value={form.essayId}
              onChange={(e) => change("essayId", e.target.value)}
            >
              <option value="">No writing linked</option>
              {item?.essayUnavailable && (
                <option value="keep">
                  Keep existing writing (currently unavailable)
                </option>
              )}
              {data.essays.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title}
                </option>
              ))}
            </select>
          </label>
          <label
            className="block text-sm font-medium"
            htmlFor={`${id}-document`}
          >
            Supporting document
            <select
              id={`${id}-document`}
              aria-label="Supporting document"
              className={field}
              value={form.documentId}
              onChange={(e) => change("documentId", e.target.value)}
            >
              <option value="">No document</option>
              {item?.documentUnavailable && (
                <option value="keep">
                  Keep existing attachment (currently unavailable)
                </option>
              )}
              {data.documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </select>
          </label>
        </fieldset>
        {error && (
          <p role="alert" className="callout callout-danger">
            {error}
          </p>
        )}
        <div className="form-actions">
          <Button type="submit" loading={pending}>
            Save next step
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={close}
          >
            Cancel
          </Button>
          {discard && (
            <Button type="button" variant="danger" onClick={onClose}>
              Discard next-step edits
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
}
/** One next step: its deadline, what it links to, who can see it and its follow-ups. */
function NextStepCard({
  data,
  item,
  pending,
  run,
  onEdit,
  onSaved,
}: {
  data: Data;
  item: Item;
  pending: boolean;
  run: (action: () => Promise<Result>) => void;
  onEdit: () => void;
  onSaved: (result: Result) => void;
}) {
  const resolved = nextStepResolved(item);
  const overdue = item.current && !resolved && !!item.due_on && item.due_on < data.today;
  const reference = {
    applicationId: data.application.id,
    id: item.id,
    revision: item.revision,
  };
  return (
    <section
      id={`next-step-${item.id}`}
      aria-labelledby={`next-step-title-${item.id}`}
      className={cn(
        "panel scroll-mt-24 space-y-3 p-4 target:border-primary-400",
        overdue && "border-danger-200",
        !item.current && "bg-canvas",
      )}
    >
      <div className="flex flex-wrap items-start gap-3">
        {item.due_on ? (
          <DateTile
            date={item.due_on}
            tone={overdue ? "danger" : item.current && !resolved ? "warning" : undefined}
          />
        ) : (
          <IconTile icon="due" tone="slate" className="h-11 w-11" />
        )}
        <div className="min-w-0 flex-1 basis-40">
          <h3 id={`next-step-title-${item.id}`} className="subsection-title">
            {item.title}
          </h3>
          <p className="meta mt-0.5">
            Deadline:{" "}
            {item.due_on
              ? formatCalendarDate(item.due_on)
              : "Not recorded — verify with the college"}
            {overdue && <span className="font-semibold text-danger-700"> · Overdue</span>}
          </p>
          {item.completed_on && (
            <p className="meta mt-0.5">
              Confirmed complete: {formatCalendarDate(item.completed_on)}
            </p>
          )}
        </div>
        <StatusChip tone={NEXT_STEP_STATUS_TONES[item.status] ?? "neutral"}>
          {NEXT_STEP_STATUSES.find(([v]) => v === item.status)?.[1] ??
            humanizeToken(item.status)}
        </StatusChip>
      </div>
      {!item.current && (
        <p className="callout callout-warning">
          Previous decision plan. Follow-up reminders are paused; review this
          step for the current decision before reusing it.
        </p>
      )}
      {item.notes && (
        <p className="whitespace-pre-wrap text-sm text-gray-700">{item.notes}</p>
      )}
      {(item.essay || item.document) && (
        <div className="flex flex-wrap items-center gap-2">
          {item.essay && (
            <>
              <ArrowLink icon="essays" href={item.essay.href}>
                Open writing: {item.essay.title}
              </ArrowLink>
              <span className="meta">
                {item.essay.application_phase === "post_decision"
                  ? "Post-decision letter · "
                  : ""}
                {(data.surface === "staff" ? ESSAY_STATUS_LABELS : ESSAY_STATUS_PORTAL_LABELS)[item.essay.status] ?? humanizeToken(item.essay.status)}
              </span>
            </>
          )}
          {item.document && (
            <ArrowLink icon="documents" href={item.document.href}>
              Supporting document: {item.document.title}
            </ArrowLink>
          )}
        </div>
      )}
      {(item.essayUnavailable || item.documentUnavailable) && (
        <p className="meta">
          A linked resource is currently unavailable. Its permissions have not
          changed.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {data.canEdit && data.active && item.kind === data.kind && (
          <Button icon="edit" size="sm" variant="outline" onClick={onEdit}>
            {item.current ? "Edit next step" : "Review for current decision"}
          </Button>
        )}
        {data.canRecord &&
          item.current &&
          item.kind !== "enrollment" &&
          !item.essay_id &&
          !item.essayUnavailable && (
            <Button
              icon="add"
              size="sm"
              variant="outline"
              disabled={pending}
              onClick={() => run(() => createDecisionLetter(reference))}
            >
              Create letter draft
            </Button>
          )}
        {data.surface === "student" && (item.current || item.family_shared) && (
          <Button
            icon={item.family_shared ? "undo" : "families"}
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={() =>
              run(() =>
                shareApplicationNextStep({ ...reference, shared: !item.family_shared }),
              )
            }
          >
            {item.family_shared ? "Stop sharing with parents" : "Share step with parents"}
          </Button>
        )}
        {data.surface !== "family" && <SharingNote shared={item.family_shared} />}
      </div>
      <FollowUps
        tasks={item.tasks}
        owners={data.owners}
        today={data.today}
        noun="step"
        shared={item.family_shared}
        editable={item.current && data.canEdit}
        staff={data.surface === "staff"}
        resolved={resolved}
        revision={item.revision}
        save={(input) => scheduleApplicationNextStep({ ...reference, ...input })}
        onSaved={onSaved}
      />
    </section>
  );
}

export function ApplicationDecisions({ initialData }: { initialData: Data }) {
  const [data, setData] = useState(initialData),
    [decisionEditor, setDecisionEditor] = useState(false),
    [stepEditor, setStepEditor] = useState<{ item?: Item } | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [pending, start] = useTransition();
  const result = (r: Result) => {
    if (r.error) setError(r.error);
    else if (r.data) {
      setData(r.data);
      setNotice("Decision workspace updated.");
    }
  };
  const run = (action: () => Promise<Result>) => {
    setError("");
    start(async () => {
      try {
        result(await action());
      } catch {
        setError("Unable to save. Please try again.");
      }
    });
  };
  const { application: app } = data;
  const tone = (app.result && DECISION_TONES[app.result]) || "neutral";
  const summary = nextStepSummary(data.items);
  const current = data.items.filter((item) => item.current);
  const earlier = data.items.filter((item) => !item.current);
  const card = (item: Item) => (
    <NextStepCard
      key={item.id}
      data={data}
      item={item}
      pending={pending}
      run={run}
      onEdit={() => setStepEditor({ item })}
      onSaved={result}
    />
  );
  return (
    <PageShell
      title="Decision and enrollment"
      description={`${app.student} · ${app.college}`}
    >
      <div className="min-w-0 space-y-6 break-words [overflow-wrap:anywhere]">
        <div>
          <ApplicationWorkspaceTabs
            applicationId={app.id}
            studentId={app.studentId}
            surface={data.surface}
            current="decision"
            extra={
              <>
                {data.surface === "staff" && (
                  <ArrowLink href={data.applicationHref}>Application checklist</ArrowLink>
                )}
                {data.costHref && (
                  <ArrowLink icon="billing" href={data.costHref}>
                    Compare recorded costs and aid
                  </ArrowLink>
                )}
              </>
            }
          />
          <WorkspaceNotices notice={notice} error={error} />
        </div>

        <section
          className={cn("surface space-y-5 p-5 sm:p-6", app.result && TONE_SURFACE[tone])}
          aria-labelledby="current-outcome"
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <span
              aria-hidden="true"
              className={cn(
                "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset",
                TONE_ICON[tone],
              )}
            >
              <Icon name="decisions" className="h-6 w-6" />
            </span>
            <div className="min-w-0 flex-1 basis-48">
              <h2 id="current-outcome" className="eyebrow font-sans text-gray-600">
                Current outcome
              </h2>
              <p className="font-display text-2xl font-bold leading-tight text-ink-900">
                {app.result ? decisionLabel(app.result) : "No decision recorded"}
              </p>
              {app.decidedOn && (
                <p className="mt-0.5 text-sm text-gray-700">
                  Decided {formatCalendarDate(app.decidedOn)}
                </p>
              )}
            </div>
            {data.canRecord && (
              <Button
                icon="stageDecision"
                variant={app.result ? "outline" : "primary"}
                onClick={() => setDecisionEditor(true)}
              >
                Record decision or enrollment
              </Button>
            )}
          </div>
          <dl className="detail-grid grid-cols-2 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none [&>div]:bg-white [&>div]:ring-1 [&>div]:ring-inset [&>div]:ring-gray-200">
            <div>
              <dt>Application status</dt>
              <dd>{STAGE_LABELS[app.stage] ?? humanizeToken(app.stage)}</dd>
            </div>
            {app.result === "accepted" && (
              <div>
                <dt>Enrollment</dt>
                <dd>{enrollmentLabel(app.depositStatus)}</dd>
              </div>
            )}
            {summary.total > 0 && (
              <>
                <div>
                  <dt>{data.surface === "family" ? "Shared next steps" : "Next steps"}</dt>
                  <dd>{summary.done} of {summary.total} complete</dd>
                </div>
                <div>
                  <dt>Next deadline</dt>
                  <dd>
                    {summary.nextDeadline
                      ? formatCalendarDate(summary.nextDeadline)
                      : "None recorded"}
                  </dd>
                </div>
              </>
            )}
          </dl>
          <p className="text-sm text-gray-700">
            Your counseling team records factual outcomes here. Deposits,
            waitlist responses and enrollment happen in the college’s portal;
            record their confirmation in this workspace.
          </p>
        </section>

        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
          <SectionCard
            title={data.kind ? NEXT_STEP_LABELS[data.kind] : "Decision next steps"}
            icon="readiness"
            headingId="next-steps"
          >
            <div className="space-y-5">
              {summary.total > 0 && (
                <ProgressBar
                  label="Steps complete"
                  value={summary.done}
                  max={summary.total}
                  tone={summary.done === summary.total ? "done" : "active"}
                />
              )}
              {!data.active && (
                <p className="callout">
                  New steps become available for an active waitlist, deferral or
                  acceptance.{data.items.length > 0 && " Previous work remains below."}
                </p>
              )}
              {data.active && data.canEdit && (
                <div className="flex flex-wrap gap-2">
                  <Button icon="add" size="sm" variant="outline" onClick={() => setStepEditor({})}>
                    Add next step
                  </Button>
                  <Button
                    icon="add"
                    size="sm"
                    variant="outline"
                    disabled={pending}
                    onClick={() =>
                      run(() =>
                        addDecisionChecklist({
                          applicationId: app.id,
                          revision: app.revision,
                        }),
                      )
                    }
                  >
                    Add suggested checklist
                  </Button>
                </div>
              )}
              {!data.items.length && (data.active || data.surface === "family") && (
                <SectionEmpty>
                  {data.surface === "family"
                    ? "No next steps are currently shared with you."
                    : "No next steps yet. Add the college’s requirements or start with a suggested checklist."}
                </SectionEmpty>
              )}
              {current.length > 0 && <div className="space-y-3">{current.map(card)}</div>}
              {earlier.length > 0 && (
                <div className="space-y-3">
                  <p className="eyebrow">From an earlier decision ({earlier.length})</p>
                  {earlier.map(card)}
                </div>
              )}
              {data.surface !== "family" && (
                <p className="meta">
                  Verify each college’s instructions and deadlines. Suggested
                  steps are a starting point, not a statement of the college’s
                  requirements.
                </p>
              )}
            </div>
          </SectionCard>

          <div className="space-y-6">
            <SectionCard title="Decision history" icon="due" tone="slate" headingId="decision-history">
              {data.history.length ? (
                <Timeline
                  label="Decision history"
                  items={data.history.map((e, index) => ({
                    id: e.id,
                    date: e.decided_on
                      ? formatCalendarDate(e.decided_on)
                      : "Decision date not recorded",
                    title: decisionLabel(e.result),
                    tone: index === 0 ? "done" : "neutral",
                    detail:
                      e.result === "accepted"
                        ? `Enrollment: ${enrollmentLabel(e.deposit_status)}`
                        : undefined,
                    meta:
                      e.origin === "existing_record"
                        ? "Existing record captured when history tracking began; earlier changes are unknown."
                        : `Recorded ${formatDate(e.recorded_at)}${e.recordedBy ? ` by ${e.recordedBy}` : ""} · Entry ${e.revision}`,
                  }))}
                />
              ) : (
                <SectionEmpty>
                  No decision history yet. New entries will be kept here in order.
                </SectionEmpty>
              )}
            </SectionCard>
            <SectionCard title="Who can see this" icon="families" headingId="decision-sharing">
              <p className="text-sm text-gray-600">
                {data.surface === "family"
                  ? "You see steps the student has shared with parents. You can complete follow-up tasks assigned to you; writing and documents keep their own permissions."
                  : "Parents can see the decision and enrollment. Notes and checklist details start with student and counseling-team access. Only the student can share a step with parents; edits require fresh approval."}
              </p>
            </SectionCard>
          </div>
        </div>

        {decisionEditor && (
          <DecisionEditor
            data={data}
            onClose={() => setDecisionEditor(false)}
            onSaved={(d) => {
              setData(d);
              setNotice(
                "Decision recorded. Earlier next steps need review before reminders resume.",
              );
            }}
          />
        )}
        {stepEditor && (
          <StepEditor
            key={stepEditor.item?.id ?? "new"}
            data={data}
            item={stepEditor.item}
            onClose={() => setStepEditor(null)}
            onSaved={(d) => {
              setData(d);
              setNotice(
                "Next step saved. Parent sharing requires fresh student approval after changes.",
              );
            }}
          />
        )}
      </div>
    </PageShell>
  );
}
