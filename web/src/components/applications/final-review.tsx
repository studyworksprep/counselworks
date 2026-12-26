"use client";
import { buttonClasses } from "@/components/ui/button-styles";
import { Icon } from "@/components/ui/icon";

import { useState, useTransition } from "react";
import { ArrowLink } from "@/components/ui/arrow-link";
import { IconTile } from "@/components/ui/icon-tile";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { WorkspaceNotices } from "@/components/applications/workspace-parts";
import { StageTrack } from "@/components/structure/stage-track";
import { ApplicationWorkspaceTabs } from "@/components/applications/application-workspace-tabs";
import { ProcessSteps, type ProcessStep } from "@/components/structure/process-steps";
import { SignOffPair } from "@/components/structure/sign-off";
import { WordMeter } from "@/components/structure/word-meter";
import { Button } from "@/components/ui/button";
import { PageShell } from "@/components/layout/page-shell";
import {
  prepareApplicationPacket,
  previewApplicationReview,
  updateApplicationPacket,
} from "@/lib/actions/application-review";
import {
  SUBMISSION_PLATFORMS,
  type PacketEssay,
  type REVIEW_ACTIONS,
} from "@/lib/applications/final-review";
import { essayPlanningPath } from "@/lib/essays/planning";
import { formatCalendarDate, formatDate } from "@/lib/utils";
import type { getApplicationFinalReview } from "@/lib/db/queries";

type Data = NonNullable<Awaited<ReturnType<typeof getApplicationFinalReview>>>;
const field = "field mt-1";

/** The exact saved writing, one row per response; open rows show the text. */
function Responses({
  essays,
  open = true,
  copy,
}: {
  essays: PacketEssay[];
  open?: boolean;
  copy?: (body: string) => void;
}) {
  if (!essays.length)
    return (
      <SectionEmpty>
        No writing responses are included. Confirm that this college does not
        require a personal statement or supplemental response.
      </SectionEmpty>
    );
  return (
    <div className="space-y-3">
      {essays.map((e) => (
        <details key={e.id} className="panel group" open={open}>
          <summary className="flex flex-wrap items-center gap-x-3 gap-y-1 p-4">
            <IconTile icon="essays" size="sm" />
            <span className="min-w-0 flex-1 basis-40">
              <span className="block text-sm font-semibold text-gray-900 [overflow-wrap:anywhere]">
                {e.title}
              </span>
              <span className="meta block">
                Saved version {e.version} · {e.words} words
                {e.general && " · General essay selected for this application"}
              </span>
            </span>
            <Icon
              name="next"
              className="h-4 w-4 shrink-0 text-gray-500 transition-transform group-open:rotate-90"
            />
          </summary>
          <div className="space-y-4 border-t border-gray-100 p-4">
            <WordMeter
              className="max-w-md"
              words={e.words}
              limit={e.wordLimit}
              characters={e.characters}
              characterLimit={e.characterLimit}
            />
            {e.prompt && (
              <div className="inset">
                <p className="eyebrow">Prompt</p>
                <p className="mt-1 whitespace-pre-wrap text-sm text-gray-700">{e.prompt}</p>
              </div>
            )}
            <div className="max-w-3xl whitespace-pre-wrap break-words text-sm leading-7 text-gray-900">
              {e.body || "No saved writing yet."}
            </div>
            {copy && (
              <Button
                icon="copy"
                variant="outline"
                size="sm"
                onClick={() => copy(e.body)}
                aria-label={`Copy response: ${e.title}`}
              >
                Copy response only
              </Button>
            )}
          </div>
        </details>
      ))}
    </div>
  );
}

export function FinalApplicationReview({ initialData }: { initialData: Data }) {
  const [data, setData] = useState(initialData);
  const [selected, setSelected] = useState(
    initialData.preview?.manifest.generalEssayIds ?? [],
  );
  const [confirmed, setConfirmed] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submittedOn, setSubmittedOn] = useState(initialData.today);
  const [platform, setPlatform] =
    useState<(typeof SUBMISSION_PLATFORMS)[number]>("Common App");
  const [reference, setReference] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const { application: app, preview, surface } = data;
  const family = surface === "family",
    student = surface === "student",
    packet = data.packets[0];
  const dirty =
    JSON.stringify([...selected].sort()) !==
    JSON.stringify([...(preview?.manifest.generalEssayIds ?? [])].sort());
  const active = !["withdrawn", "under_review", "decision_received"].includes(
    app.stage,
  );
  const ready =
    !!packet?.student_approved_at &&
    !!packet.counselor_approved_at &&
    packet.current === true;
  const canApprove =
    data.canEdit &&
    active &&
    !!packet?.current &&
    !preview?.blockers.length &&
    !dirty &&
    !packet.submitted_on;
  const mine = student
    ? packet?.student_approved_at
    : packet?.counselor_approved_at;
  const refresh = async () => {
    const result = await previewApplicationReview({
      applicationId: app.id,
      generalEssayIds: selected,
    });
    if (result.error || !result.data)
      throw new Error(result.error || "Unable to refresh review");
    setData(result.data);
    setConfirmed(false);
    setSubmitted(false);
  };
  const run = (work: () => Promise<void>) => {
    setError("");
    setMessage("");
    startTransition(async () => {
      try {
        await work();
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Unable to save. Try again.",
        );
      }
    });
  };
  const act = (action: (typeof REVIEW_ACTIONS)[number]) =>
    run(async () => {
      if (!packet) return;
      const result = await updateApplicationPacket({
        applicationId: app.id,
        packetId: packet.id,
        revision: packet.revision,
        action,
        confirmed: true,
        ...(action === "submit"
          ? { submittedOn, platform, confirmation: reference }
          : {}),
      });
      if (result.error) throw new Error(result.error);
      await refresh();
      setMessage(
        action === "submit"
          ? "Submission recorded. The college's receipt remains your confirmation of delivery."
          : "Review updated.",
      );
    });
  const copy = (body: string) => {
    void navigator.clipboard.writeText(body).then(
      () => setMessage("Response copied."),
      () =>
        setError(
          "Copy was unavailable. Select the response text or download the packet.",
        ),
    );
  };
  const statusNote =
    "CounselWorks does not submit to colleges. The student submits in the application portal and records the result here.";
  // Where the three-part handoff stands (prepare → approve → submit).
  const recorded = !!packet?.submitted_on;
  const blockers = preview?.blockers.length ?? 0;
  const processSteps: ProcessStep[] = [
    {
      key: "materials",
      title: "Review materials",
      state: recorded || packet?.current ? "done" : blockers ? "attention" : "current",
      detail:
        recorded || packet?.current
          ? `Packet ${packet!.number} prepared ${formatDate(packet!.created_at)}`
          : blockers
            ? `${blockers} ${blockers === 1 ? "item" : "items"} to resolve`
            : packet
              ? "Materials changed — prepare an updated packet"
              : "Prepare a review packet",
    },
    {
      key: "approve",
      title: "Approve the packet",
      state: recorded || ready ? "done" : packet?.current ? "current" : "upcoming",
      detail:
        recorded || ready
          ? "Student and counselor approved"
          : !packet?.current
            ? "After the packet is prepared"
            : packet.student_approved_at
              ? "Student approved · awaiting counselor"
              : packet.counselor_approved_at
                ? "Counselor approved · awaiting student"
                : "Awaiting both approvals",
    },
    {
      key: "submit",
      title: "Submit in the portal",
      state: recorded ? "done" : ready ? "current" : "upcoming",
      detail: recorded
        ? `Recorded ${formatCalendarDate(packet!.submitted_on!)}`
        : ready
          ? "Student submits and records it"
          : "After both approvals",
    },
  ];
  return (
    <PageShell
      title="Final application review"
      description={`${app.studentName} · ${app.college}`}
    >
      <div className="min-w-0 space-y-6 break-words [overflow-wrap:anywhere]">
        <div>
          <ApplicationWorkspaceTabs
            applicationId={app.id}
            studentId={app.studentId}
            surface={surface}
            current="review"
            extra={
              <>
                <ArrowLink icon="essayPlanning" href={essayPlanningPath(app.studentId, surface)}>
                  Essay planning board
                </ArrowLink>
                {surface === "staff" && (
                  <ArrowLink href={`/applications/${app.id}`}>
                    Application checklist
                  </ArrowLink>
                )}
              </>
            }
          />
          <WorkspaceNotices notice={message} error={error} />
        </div>

        {family ? (
          <SectionCard title="Where this application stands" icon="applications" headingId="family-handoff">
            <div className="space-y-4">
              <StageTrack stage={app.stage} className="max-w-xl" />
              {!packet && (
                <p className="callout callout-info">
                  No submission packet is currently shared with you.
                </p>
              )}
              {app.submittedAt && !packet?.submitted_on && (
                <p className="text-sm text-gray-700">
                  The application tracker records a submission on{" "}
                  {formatDate(app.submittedAt)}. A shared packet confirmation is
                  not available here.
                </p>
              )}
              <p className="text-sm text-gray-600">{statusNote}</p>
              <p className="text-sm text-gray-600">
                Final review belongs to the student and counseling team. You can
                read a packet only after the student approves parent access and
                every included essay still permits family sharing. Private notes,
                feedback and source interviews stay private.
              </p>
            </div>
          </SectionCard>
        ) : (
          <section aria-label="Review progress" className="surface p-5 sm:p-6">
            <ProcessSteps label="Final review steps" steps={processSteps} />
            <div className="mt-5 grid gap-x-8 gap-y-3 border-t border-gray-100 pt-4 md:grid-cols-[16rem_minmax(0,1fr)] md:items-center">
              <StageTrack stage={app.stage} />
              <p className="text-sm text-gray-600">{statusNote}</p>
            </div>
          </section>
        )}

        {!family && (
          <SectionCard
            title="1. Review the application materials"
            icon="essays"
            headingId="review-materials"
            action={
              <Button
                icon="refresh"
                variant="outline"
                size="sm"
                loading={pending}
                onClick={() => run(refresh)}
              >
                Refresh review checks
              </Button>
            }
          >
            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
              <div className="min-w-0 space-y-4">
                <p className="text-sm text-gray-600">
                  Linked responses are included automatically. Select any general
                  essay this college requires. Save the current writing in each
                  essay editor before preparing a packet.
                </p>
                {!!preview?.blockers.length && (
                  <div className="callout callout-danger">
                    <h3 className="font-semibold text-danger-900">
                      Resolve before approval ({preview.blockers.length})
                    </h3>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-danger-800">
                      {preview.blockers.map((item, index) => (
                        <li key={index}>{item}</li>
                      ))}
                    </ul>
                    <p className="mt-3 text-gray-700">
                      Use the essay planning board for writing and revision
                      tasks, or ask your counselor to update the application
                      checklist.
                    </p>
                  </div>
                )}
                {!!data.generalEssays.length && (
                  <fieldset
                    className="space-y-2"
                    disabled={pending || !data.canEdit || !!packet?.submitted_on}
                  >
                    <legend className="eyebrow mb-2">General essays to include</legend>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {data.generalEssays.map((e) => (
                        <label key={e.id} className="option-card">
                          <input
                            type="checkbox"
                            className="mt-0.5"
                            checked={selected.includes(e.id)}
                            onChange={(event) =>
                              setSelected((ids) =>
                                event.target.checked
                                  ? [...ids, e.id]
                                  : ids.filter((id) => id !== e.id),
                              )
                            }
                          />
                          {e.title}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                )}
                {dirty && (
                  <p className="callout callout-warning">
                    Refresh to review your changed essay selection.
                  </p>
                )}
                {preview && (
                  <div className="space-y-2">
                    <h3 className="eyebrow">Responses ({preview.manifest.essays.length})</h3>
                    {/* A current packet below holds this same text, so these start closed. */}
                    <Responses
                      key={packet?.current ? "packet" : "preview"}
                      essays={preview.manifest.essays}
                      open={!packet?.current}
                    />
                  </div>
                )}
                {data.canEdit && active && !packet?.submitted_on && !packet?.current && (
                  <Button
                    icon="readiness"
                    loading={pending}
                    disabled={dirty || !preview || !!preview.blockers.length}
                    onClick={() =>
                      run(async () => {
                        if (!preview) return;
                        const result = await prepareApplicationPacket({
                          applicationId: app.id,
                          generalEssayIds: selected,
                          fingerprint: preview.fingerprint,
                        });
                        if (result.error) throw new Error(result.error);
                        await refresh();
                        setMessage(
                          "Packet prepared. Student and counselor can now review and approve these exact saved versions.",
                        );
                      })
                    }
                  >
                    {packet ? "Prepare updated packet" : "Prepare review packet"}
                  </Button>
                )}
              </div>
              <div className="callout callout-warning">
                <h3 className="flex items-center gap-2 font-semibold text-warning-900">
                  <Icon name="warning" className="h-4 w-4 shrink-0" />
                  Check against the application portal
                </h3>
                <ul className="mt-2 list-disc space-y-1.5 pl-5">
                  {(preview?.warnings ?? []).map((warning, index) => (
                    <li key={index}>{warning}</li>
                  ))}
                  <li>
                    Confirm program-specific questions, selected optional
                    responses, the personal statement, recommendations, fees and
                    all non-writing requirements.
                  </li>
                  <li>
                    Check the portal&apos;s word and character counters and final
                    formatting after pasting.
                  </li>
                </ul>
              </div>
            </div>
          </SectionCard>
        )}

        {packet && (
          <SectionCard
            title={`${family ? "Shared packet" : "2. Approve the saved packet"} · Packet ${packet.number}`}
            icon="finalReview"
            headingId="packet-approval"
            action={<span className="meta">Prepared {formatDate(packet.created_at)}</span>}
          >
            <div className="space-y-5">
              {packet.current === false && !packet.submitted_on && (
                <p role="status" className="callout callout-warning">
                  Outdated packet. Application materials or review checks changed.
                  Earlier approvals apply only to the saved packet below; prepare
                  an updated packet for a fresh review.
                </p>
              )}
              <SignOffPair
                items={[
                  {
                    label: "Student approval",
                    done: !!packet.student_approved_at,
                    detail: packet.student_approved_at
                      ? `Approved ${formatDate(packet.student_approved_at)}`
                      : "Awaiting student approval",
                  },
                  {
                    label: "Counselor approval",
                    done: !!packet.counselor_approved_at,
                    detail: packet.counselor_approved_at
                      ? `Approved ${formatDate(packet.counselor_approved_at)}`
                      : "Awaiting counselor approval",
                  },
                ]}
              />
              <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
                <Responses essays={packet.manifest.essays} copy={copy} />
                <div className="space-y-4 xl:sticky xl:top-6">
                  {canApprove && !mine && (
                    <div className="panel space-y-3 border-primary-200 bg-primary-50 p-4">
                      <h3 className="subsection-title">Your approval</h3>
                      <label className="flex items-start gap-2 text-sm text-gray-800">
                        <input
                          className="mt-1"
                          type="checkbox"
                          disabled={pending}
                          checked={confirmed}
                          onChange={(e) => setConfirmed(e.target.checked)}
                        />
                        {student
                          ? "I reviewed these exact saved responses, confirm they represent my own work, and checked the application requirements and selected responses."
                          : "I reviewed these exact saved responses and checked current college requirements, limits, optional/program-specific responses and non-writing requirements against the application portal."}
                      </label>
                      <Button
                        icon="approve"
                        loading={pending}
                        disabled={!confirmed}
                        onClick={() =>
                          act(student ? "approve_student" : "approve_counselor")
                        }
                      >
                        {student ? "Approve as student" : "Approve as counselor"}
                      </Button>
                    </div>
                  )}
                  {student && packet.student_approved_at && (
                    <div className="panel space-y-3 p-4">
                      <h3 className="subsection-title">Parent access to this packet</h3>
                      <p className="text-sm text-gray-600">
                        {packet.family_shared
                          ? "Parent sharing is enabled. Access pauses if an included essay changes or family access is withdrawn."
                          : "This packet is private to you and your counseling team. Sharing an essay alone does not share this packet."}
                      </p>
                      <Button
                        icon={packet.family_shared ? "undo" : "families"}
                        variant="outline"
                        size="sm"
                        loading={pending}
                        disabled={!packet.family_shared && (!packet.current || dirty)}
                        onClick={() => act(packet.family_shared ? "unshare" : "share")}
                      >
                        {packet.family_shared
                          ? "Stop sharing packet with parents"
                          : "Share approved packet with parents"}
                      </Button>
                    </div>
                  )}
                  {packet.student_approved_at &&
                    packet.counselor_approved_at &&
                    (packet.current !== false || packet.submitted_on) && (
                      <a
                        className={buttonClasses({ variant: "outline", size: "sm" })}
                        href={`/api/application-packets/${packet.id}?application=${app.id}`}
                        download
                      >
                        <Icon name="download" className="h-4 w-4 shrink-0 text-primary-600" />
                        Download clean submission packet (.txt)
                      </a>
                    )}
                  {!family && data.canEdit && mine && !packet.submitted_on && (
                    <Button
                      icon="reject"
                      variant="outline"
                      size="sm"
                      loading={pending}
                      onClick={() =>
                        act(student ? "withdraw_student" : "withdraw_counselor")
                      }
                    >
                      Withdraw my approval
                    </Button>
                  )}
                  <p className="meta">
                    The packet includes prompts and response text only. Copy
                    buttons copy just the response. Approvals do not confirm that
                    a college has received an application.
                  </p>
                </div>
              </div>
            </div>
          </SectionCard>
        )}

        {packet && (
          <SectionCard
            title={family ? "Submission record" : "3. Submit in the application portal"}
            icon="stageSubmitted"
            tone={packet.submitted_on ? "emerald" : "violet"}
            headingId="submission-handoff"
          >
            {packet.submitted_on ? (
              <div className="callout callout-success space-y-2">
                <p className="font-semibold text-success-800">
                  Student recorded submission on{" "}
                  {formatCalendarDate(packet.submitted_on)} via{" "}
                  {packet.submission_platform}.
                </p>
                {packet.submission_confirmation && (
                  <p className="text-gray-900">
                    Confirmation reference: {packet.submission_confirmation}
                  </p>
                )}
                <p className="text-gray-700">
                  Recorded {formatDate(packet.recorded_at!)} for packet{" "}
                  {packet.number}. Keep the college&apos;s receipt; this is a
                  student-reported record.
                </p>
                {packet.current === false && !family && (
                  <p className="text-warning-800">
                    Current workspace materials differ from the submitted
                    snapshot. The recorded packet and approvals are preserved.
                  </p>
                )}
              </div>
            ) : student && ready && !dirty && active ? (
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (submitted) act("submit");
                }}
              >
                <p className="text-sm text-gray-600">
                  Copy the approved responses, check the final preview, and
                  submit through the college&apos;s application platform. Return
                  here after submission.
                </p>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <label className="text-sm font-medium">
                    Submission date
                    <input
                      className={field}
                      type="date"
                      required
                      min={packet.preparedOn}
                      max={data.today}
                      value={submittedOn}
                      onChange={(e) => setSubmittedOn(e.target.value)}
                    />
                  </label>
                  <label className="text-sm font-medium">
                    Application platform
                    <select
                      className={field}
                      value={platform}
                      onChange={(e) =>
                        setPlatform(e.target.value as typeof platform)
                      }
                    >
                      {SUBMISSION_PLATFORMS.map((item) => (
                        <option key={item}>{item}</option>
                      ))}
                    </select>
                  </label>
                  <label className="text-sm font-medium sm:col-span-2 lg:col-span-1">
                    Confirmation reference (optional)
                    <input
                      className={field}
                      maxLength={200}
                      value={reference}
                      onChange={(e) => setReference(e.target.value)}
                      placeholder="Receipt or confirmation number"
                    />
                  </label>
                </div>
                <label className="flex items-start gap-2 text-sm">
                  <input
                    className="mt-1"
                    type="checkbox"
                    disabled={pending}
                    checked={submitted}
                    onChange={(e) => setSubmitted(e.target.checked)}
                    required
                  />
                  I submitted this packet&apos;s exact responses in the
                  application portal and received its confirmation. I understand
                  that this record cannot be edited.
                </label>
                <Button icon="stageSubmitted" type="submit" loading={pending} disabled={!submitted}>
                  Record my submission
                </Button>
              </form>
            ) : (
              <SectionEmpty>
                {family
                  ? "The student has not shared a packet submission confirmation here."
                  : ready
                    ? "The approved packet is ready for the student to submit and record the result from their portal."
                    : "Student and counselor approval of the current packet is required before recording a submission."}
              </SectionEmpty>
            )}
          </SectionCard>
        )}

        {!family && data.packets.length > 1 && (
          <SectionCard title="Earlier packets" icon="archive" tone="slate" headingId="earlier-packets" count={data.packets.length - 1}>
            <p className="mb-4 text-sm text-gray-600">
              Earlier approvals remain tied to their original writing. Only the
              latest current packet can be used for a new handoff. Showing the
              20 most recent packets.
            </p>
            <div className="row-list">
              {data.packets.slice(1).map((old) => (
                <details key={old.id} className="panel p-3">
                  <summary className="text-sm font-medium">
                    Packet {old.number} · {formatDate(old.created_at)} · Student{" "}
                    {old.student_approved_at ? "approved" : "not approved"} ·
                    Counselor{" "}
                    {old.counselor_approved_at ? "approved" : "not approved"}
                  </summary>
                  <div className="mt-3">
                    <Responses essays={old.manifest.essays} open={false} />
                  </div>
                </details>
              ))}
            </div>
          </SectionCard>
        )}
      </div>
    </PageShell>
  );
}
