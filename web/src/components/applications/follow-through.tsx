"use client";
import { useEffect, useId, useState, useTransition } from "react";
import { PageShell } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/modals/modal";
import {
  saveApplicationTracking,
  shareApplicationTracking,
  createApplicationFollowUp,
} from "@/lib/actions/application-follow-through";
import {
  FOLLOW_THROUGH_STATUSES,
  followThroughResolved,
  followThroughStatusLabel,
  followThroughStatusTone,
  type FollowThroughKind,
} from "@/lib/applications/follow-through";
import { formatCalendarDate, formatDate } from "@/lib/utils";
import type { getApplicationFollowThrough } from "@/lib/db/queries";
import { ArrowLink } from "@/components/ui/arrow-link";
import type { AreaTone } from "@/components/ui/area-tones";
import type { IconName } from "@/components/ui/icon";
import { IconTile } from "@/components/ui/icon-tile";
import { StatusChip } from "@/components/ui/status-chip";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { StatCard } from "@/components/cards/stat-card";
import { StageTrack } from "@/components/structure/stage-track";
import {
  FollowUps,
  SharingNote,
  WorkspaceNotices,
} from "@/components/applications/workspace-parts";
import { followThroughSummary } from "@/lib/applications/workspace-summary";
import { ApplicationWorkspaceTabs } from "@/components/applications/application-workspace-tabs";
import { Timeline } from "@/components/structure/timeline";

type Data = NonNullable<
  Awaited<ReturnType<typeof getApplicationFollowThrough>>
>;
type Item = Data["items"][number];
type Result = { error?: string; data?: Data | null };
const field = "field mt-1";
const labels = {
  receipt: "Application acknowledgment",
  portal: "Applicant portal",
  material: "Material",
};
function TrackingEditor({
  data,
  item,
  kind,
  onClose,
  onSaved,
}: {
  data: Data;
  item?: Item;
  kind: FollowThroughKind;
  onClose: () => void;
  onSaved: (data: Data) => void;
}) {
  const id = useId();
  const [form, setForm] = useState({
    title: item?.title ?? (kind === "material" ? "" : labels[kind]),
    status: item?.status ?? FOLLOW_THROUGH_STATUSES[kind][0][0],
    sentOn: item?.sent_on ?? "",
    receivedOn: item?.received_on ?? "",
    checkedOn: item?.checked_on ?? "",
    portalUrl: item?.portal_url ?? "",
    notes: item?.notes ?? "",
    documentId: item?.attachmentUnavailable
      ? "keep"
      : (item?.evidence_document_id ?? ""),
  });
  const [original] = useState(JSON.stringify(form)),
    dirty = original !== JSON.stringify(form);
  const [discard, setDiscard] = useState(false),
    [error, setError] = useState(""),
    [pending, start] = useTransition();
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const close = () => {
    if (pending) return;
    if (dirty) setDiscard(true);
    else onClose();
  };
  const change = (key: keyof typeof form, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    setDiscard(false);
  };
  return (
    <Modal
      open
      trapFocus
      onClose={close}
      title={`${item ? "Edit" : "Add"} ${labels[kind].toLowerCase()}`}
      size="lg"
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          setError("");
          start(async () => {
            try {
              const result = await saveApplicationTracking({
                ...form,
                applicationId: data.application.id,
                id: item?.id,
                revision: item?.revision ?? 0,
                kind,
                sentOn: form.sentOn || null,
                receivedOn: form.receivedOn || null,
                checkedOn: form.checkedOn || null,
                documentId:
                  form.documentId === "keep"
                    ? undefined
                    : form.documentId || null,
              });
              if (result.error) setError(result.error);
              else if (result.data) {
                onSaved(result.data);
                onClose();
              }
            } catch {
              setError("Unable to save. Your edits are still here; try again.");
            }
          });
        }}
      >
        <p className="text-sm text-gray-600">
          Shared with the student and counseling team. Changes pause parent
          access until the student shares this item again.
        </p>
        <fieldset disabled={pending} className="space-y-4">
          <label className="block text-sm font-medium" htmlFor={`${id}-title`}>
            Item name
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
            Tracking status
            <select
              id={`${id}-status`}
              aria-label="Tracking status"
              className={field}
              value={form.status}
              onChange={(e) => {
                change("status", e.target.value);
                if (e.target.value !== "received") change("receivedOn", "");
              }}
            >
              {FOLLOW_THROUGH_STATUSES[kind].map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            {kind === "material" && (
              <label
                className="block text-sm font-medium"
                htmlFor={`${id}-sent`}
              >
                Date sent
                <input
                  id={`${id}-sent`}
                  className={field}
                  type="date"
                  max={data.today}
                  required={form.status === "sent"}
                  value={form.sentOn}
                  onChange={(e) => change("sentOn", e.target.value)}
                />
              </label>
            )}
            {form.status === "received" && (
              <label
                className="block text-sm font-medium"
                htmlFor={`${id}-received`}
              >
                Receipt confirmed on
                <input
                  id={`${id}-received`}
                  className={field}
                  type="date"
                  max={data.today}
                  required
                  value={form.receivedOn}
                  onChange={(e) => change("receivedOn", e.target.value)}
                />
              </label>
            )}
            <label
              className="block text-sm font-medium"
              htmlFor={`${id}-checked`}
            >
              Last checked
              <input
                id={`${id}-checked`}
                className={field}
                type="date"
                max={data.today}
                value={form.checkedOn}
                onChange={(e) => change("checkedOn", e.target.value)}
              />
            </label>
          </div>
          {kind === "portal" && (
            <label className="block text-sm font-medium" htmlFor={`${id}-url`}>
              Applicant portal address
              <input
                id={`${id}-url`}
                aria-label="Applicant portal address"
                className={field}
                type="url"
                placeholder="https://"
                value={form.portalUrl}
                onChange={(e) => change("portalUrl", e.target.value)}
              />
              <span className="font-normal text-gray-600">
                Use the public login address. Keep passwords and sign-in tokens
                out of this workspace.
              </span>
            </label>
          )}
          <label className="block text-sm font-medium" htmlFor={`${id}-notes`}>
            Tracking notes or confirmation reference
            <textarea
              id={`${id}-notes`}
              aria-label="Tracking notes or confirmation reference"
              className={field}
              rows={3}
              maxLength={4000}
              value={form.notes}
              onChange={(e) => change("notes", e.target.value)}
            />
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
              {item?.attachmentUnavailable && (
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
            <span className="font-normal text-gray-600">
              Upload documents in Documents first. Linking keeps each document’s
              own sharing permissions.
            </span>
          </label>
        </fieldset>
        {error && (
          <p role="alert" className="callout callout-danger">
            {error}
          </p>
        )}
        <div className="form-actions">
          <Button type="submit" loading={pending}>
            Save tracking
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
              Discard tracking edits
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
}
const KIND_ICONS: Record<FollowThroughKind, { icon: IconName; tone: AreaTone }> = {
  receipt: { icon: "email", tone: "emerald" },
  portal: { icon: "link", tone: "violet" },
  material: { icon: "documents", tone: "sky" },
};

/** One tracked item: its status, dates, links, who can see it and its follow-ups. */
function TrackingCard({
  data,
  item,
  editable,
  pending,
  onEdit,
  onShare,
  onSaved,
}: {
  data: Data;
  item: Item;
  editable: boolean;
  pending: boolean;
  onEdit: () => void;
  onShare: () => void;
  onSaved: (result: Result) => void;
}) {
  // Only materials are sent, and a portal has no receipt to confirm.
  const dates: [string, string | null][] = [
    ...(item.kind === "material" ? [["Sent", item.sent_on] as [string, string | null]] : []),
    ...(item.kind !== "portal"
      ? [["Receipt confirmed", item.received_on] as [string, string | null]]
      : []),
    ["Last checked", item.checked_on],
  ];
  return (
    <section
      id={`tracking-${item.id}`}
      aria-labelledby={`tracking-title-${item.id}`}
      className="panel scroll-mt-24 space-y-3 p-4 target:border-primary-400"
    >
      <div className="flex flex-wrap items-start gap-3">
        <IconTile {...KIND_ICONS[item.kind]} />
        <div className="min-w-0 flex-1 basis-32">
          <h3 id={`tracking-title-${item.id}`} className="subsection-title">
            {item.title}
          </h3>
          <p className="meta">Updated {formatDate(item.updated_at)}</p>
        </div>
        <StatusChip tone={followThroughStatusTone(item.kind, item.status)}>
          {followThroughStatusLabel(item.kind, item.status)}
        </StatusChip>
      </div>
      <dl className="stat-strip auto-cols-fr grid-flow-col grid-cols-none">
        {dates.map(([label, date]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className={date ? "tabular-nums" : "font-medium text-gray-600"}>
              {date ? formatCalendarDate(date) : "Not recorded"}
            </dd>
          </div>
        ))}
      </dl>
      {item.notes && (
        <p className="whitespace-pre-wrap text-sm text-gray-700">{item.notes}</p>
      )}
      {(item.portal_url || item.evidence) && (
        <div className="flex flex-wrap gap-2">
          {item.portal_url && (
            <ArrowLink external href={item.portal_url}>
              Open applicant portal
            </ArrowLink>
          )}
          {item.evidence && (
            <ArrowLink icon="documents" href={item.evidence.href}>
              Supporting document: {item.evidence.title}
            </ArrowLink>
          )}
        </div>
      )}
      {item.attachmentUnavailable && (
        <p className="meta">
          The attached document is currently unavailable. Its sharing has not
          changed.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {editable && (
          <Button icon="edit" size="sm" variant="outline" onClick={onEdit}>
            Edit tracking
          </Button>
        )}
        {data.surface === "student" && (data.submitted || item.family_shared) && (
          <Button
            icon={item.family_shared ? "undo" : "families"}
            size="sm"
            variant="outline"
            disabled={pending}
            onClick={onShare}
          >
            {item.family_shared ? "Stop sharing with parents" : "Share item with parents"}
          </Button>
        )}
        {data.surface !== "family" && <SharingNote shared={item.family_shared} />}
      </div>
      <FollowUps
        tasks={item.tasks}
        owners={data.owners}
        today={data.today}
        noun="item"
        shared={item.family_shared}
        editable={editable}
        staff={data.surface === "staff"}
        resolved={followThroughResolved(item.kind, item.status)}
        revision={item.revision}
        save={(input) =>
          createApplicationFollowUp({
            applicationId: data.application.id,
            id: item.id,
            revision: item.revision,
            ...input,
          })
        }
        onSaved={onSaved}
      />
    </section>
  );
}

/** Dated events from the tracked items, newest first. */
function milestones(items: Item[]) {
  return items
    .flatMap((item) =>
      (
        [
          ["sent", item.sent_on, "sent", "active"],
          ["received", item.received_on, "receipt confirmed", "done"],
          ["checked", item.checked_on, "last checked", "neutral"],
        ] as const
      ).flatMap(([key, date, label, tone]) =>
        date ? [{ id: `${item.id}-${key}`, date, label: `${item.title}: ${label}`, tone }] : [],
      ),
    )
    .sort((a, b) => b.date.localeCompare(a.date) || a.label.localeCompare(b.label));
}

export function ApplicationFollowThrough({
  initialData,
}: {
  initialData: Data;
}) {
  const [data, setData] = useState(initialData),
    [editor, setEditor] = useState<{
      kind: FollowThroughKind;
      item?: Item;
    } | null>(null),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [pending, start] = useTransition();
  const editable = data.canEdit && data.submitted;
  const family = data.surface === "family";
  const result = (r: Result) => {
    if (r.error) setError(r.error);
    else if (r.data) {
      setData(r.data);
      setNotice("Follow-through updated.");
    }
  };
  const share = (item: Item) => {
    setError("");
    start(async () => {
      try {
        result(
          await shareApplicationTracking({
            applicationId: data.application.id,
            id: item.id,
            revision: item.revision,
            shared: !item.family_shared,
          }),
        );
      } catch {
        setError("Unable to change sharing. Try again.");
      }
    });
  };
  const summary = followThroughSummary(data.items, data.today);
  const timeline = milestones(data.items);
  const materials = data.items.filter((item) => item.kind === "material");
  // The acknowledgment leads, then the portal, whichever was added first.
  const college = (["receipt", "portal"] as const).flatMap((kind) =>
    data.items.filter((item) => item.kind === kind),
  );
  const missing = (["receipt", "portal"] as const).filter(
    (kind) => !data.items.some((item) => item.kind === kind),
  );
  const addButton = (kind: FollowThroughKind) => (
    <Button key={kind} icon="add" size="sm" variant="outline" onClick={() => setEditor({ kind })}>
      Add {labels[kind].toLowerCase()}
    </Button>
  );
  const cards = (items: Item[]) => (
    <div className="space-y-3">
      {items.map((item) => (
        <TrackingCard
          key={item.id}
          data={data}
          item={item}
          editable={editable}
          pending={pending}
          onEdit={() => setEditor({ kind: item.kind, item })}
          onShare={() => share(item)}
          onSaved={result}
        />
      ))}
    </div>
  );
  return (
    <PageShell
      title="Application follow-through"
      description={`${data.application.student} · ${data.application.college}`}
    >
      <div className="min-w-0 space-y-6 break-words [overflow-wrap:anywhere]">
        <div>
          <ApplicationWorkspaceTabs
            applicationId={data.application.id}
            studentId={data.application.studentId}
            surface={data.surface}
            current="follow"
            extra={<ArrowLink icon="documents" href={data.documentsHref}>Documents</ArrowLink>}
          />
          <WorkspaceNotices notice={notice} error={error} />
        </div>

        {!data.submitted && (
          <p className="callout callout-warning">
            Record submission in the handoff or application tracker before
            adding follow-through. Follow-up reminders pause when the
            application is no longer submitted. You can still withdraw parent
            sharing.
          </p>
        )}

        {data.items.length > 0 && (
          <div className="grid auto-rows-fr grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              title="Confirmed"
              icon="approve"
              tone="emerald"
              value={`${summary.confirmed} of ${summary.total}`}
              subtitle={summary.confirmed === summary.total ? "Everything is settled" : "Received, active or waived"}
            />
            <StatCard
              title="Waiting on college"
              icon="followThrough"
              value={summary.awaiting}
              subtitle={summary.awaiting ? "Not confirmed yet" : "Nothing outstanding"}
            />
            <StatCard
              title="Still to send"
              icon="send"
              tone={summary.toSend ? "sky" : "slate"}
              value={summary.toSend}
              subtitle={summary.toSend ? "Needed or requested" : "No materials left to send"}
            />
            <StatCard
              title="Open follow-ups"
              icon="due"
              tone={summary.overdue ? "rose" : summary.followUps ? "amber" : "slate"}
              value={summary.followUps}
              subtitle={
                summary.overdue
                  ? `${summary.overdue} overdue`
                  : summary.nextDue
                    ? `Next due ${formatCalendarDate(summary.nextDue, "MMM d")}`
                    : "None scheduled"
              }
            />
          </div>
        )}

        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
          <div className="min-w-0 space-y-6">
            {!data.items.length && (
              <SectionEmpty>
                {family
                  ? "No follow-through items are currently shared with you."
                  : "No follow-through items yet. Start with the application acknowledgment, then track the portal and required materials."}
              </SectionEmpty>
            )}
            {(college.length > 0 || (editable && missing.length > 0)) && (
              <SectionCard title="College confirmation" icon="colleges" headingId="tracking-college">
                <div className="space-y-4">
                  {college.length > 0 && cards(college)}
                  {editable && missing.length > 0 && (
                    <div className="flex flex-wrap gap-2">{missing.map(addButton)}</div>
                  )}
                </div>
              </SectionCard>
            )}
            {(materials.length > 0 || editable) && (
              <SectionCard
                title="Materials"
                icon="documents"
                headingId="tracking-materials"
                count={materials.length || undefined}
                action={editable && addButton("material")}
              >
                {materials.length > 0 ? (
                  cards(materials)
                ) : (
                  <SectionEmpty>
                    Track transcripts, score reports, recommendations and
                    anything else the college asks for.
                  </SectionEmpty>
                )}
              </SectionCard>
            )}
          </div>

          <div className="space-y-6">
            <SectionCard title="Application status" icon="applications" headingId="tracking-status">
              <StageTrack stage={data.application.stage} />
              <p className="mt-4 text-sm text-gray-600">
                Record what the college confirms after submission. Sending a
                document, completing a task, and receiving an acknowledgment are
                separate steps.
              </p>
            </SectionCard>
            {timeline.length > 0 && (
              <SectionCard title="Recorded milestones" icon="due" tone="slate" headingId="tracking-timeline">
                <Timeline
                  label="Recorded milestones"
                  items={timeline.map((event) => ({
                    id: event.id,
                    date: formatCalendarDate(event.date),
                    title: event.label,
                    tone: event.tone,
                  }))}
                />
              </SectionCard>
            )}
            <SectionCard title="Who can see this" icon="families" headingId="tracking-sharing">
              <p className="text-sm text-gray-600">
                {family
                  ? "You see items the student has approved for parents. Open a follow-up assigned to you to mark your work complete. Documents and submission packets retain their own sharing controls."
                  : "Tracking starts with student and counselor access. Only the student can share each item with parents. Editing an item pauses parent access, including its tasks and reminders, until the student shares it again."}
              </p>
            </SectionCard>
          </div>
        </div>

        {editor && (
          <TrackingEditor
            key={editor.item?.id ?? editor.kind}
            data={data}
            item={editor.item}
            kind={editor.kind}
            onClose={() => setEditor(null)}
            onSaved={(d) => {
              setData(d);
              setNotice(
                "Tracking saved. Parent sharing requires a fresh student approval after changes.",
              );
            }}
          />
        )}
      </div>
    </PageShell>
  );
}
