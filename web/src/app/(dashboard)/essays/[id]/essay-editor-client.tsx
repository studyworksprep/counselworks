"use client";
import { ArrowLink } from "@/components/ui/arrow-link";
import { EssayWritingContext } from "@/components/essays/essay-writing-context";
import { EssayVersionCompare } from "@/components/essays/essay-version-compare";
import type { EssayDraftingData } from "@/lib/essays/drafting";

import { WordMeter } from "@/components/essays/word-meter";
import { EssayPromptSource } from "@/components/essays/prompt-source";

import { useState, useTransition, useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useWriteRefresh } from "@/lib/hooks/use-write-refresh";
import { format, parseISO } from "date-fns";
import { PageShell } from "@/components/layout/page-shell";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { EssayStatusHeader } from "@/components/essays/essay-status-header";
import { TONE_EDGE } from "@/components/ui/area-tones";
import { cn } from "@/lib/utils";
import { Modal } from "@/components/modals/modal";
import {
  updateEssayDraft,
  updateEssayStatus,
  updateEssayVisibility,
  updateEssayLink,
  updateEssayTitle,
  deleteEssayDraft,
} from "@/lib/actions/essays";
import { AiAssistPanel } from "./ai-assist-panel";
import { useUnsavedChangesWarning } from "@/lib/hooks/use-unsaved-changes-warning";
import {
  FeedbackPanel,
  type SelectionAnchor,
} from "@/components/essays/feedback-panel";
import type { EssayFeedbackRow } from "@/lib/db/queries";
import {
  ESSAY_STATUSES,
  ESSAY_STATUS_AREA_TONES,
  ESSAY_TYPE_LABELS,
  resolveWordLimit,
} from "@/lib/constants/essays";
import type {
  EarlierEssayPlanningResult,
  CoachReviewResult,
  OutlineResult,
  PromptAnalysis,
} from "@/lib/ai/schemas";

export type StoredCoachReview = {
  id: string;
  content: CoachReviewResult & { dismissed_suggestion_indices?: number[] };
  created_at: string;
};

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface EssayVersion {
  id: string;
  version_number: number;
  body: string;
  commentary: string | null;
  created_at: string;
  author_name: string;
}

interface EssayData {
  submitted_version_id: string | null;
  id: string;
  title: string;
  essay_type: string;
  status: string;
  prompt_text: string | null;
  body: string;
  word_count: number;
  word_count_target: number | null;
  current_version_number: number;
  visibility_scope: string;
  student_college_id: string | null;
  application_phase: string;
  created_at: string;
  updated_at: string;
  student_id: string;
  student_name: string;
  created_by: string;
  current_user_id: string;
  prompt_analysis: PromptAnalysis | null;
  prompt_analysis_at: string | null;
  prompt_type: string | null;
  word_count_limit: number | null;
  character_count_limit: number | null;
  library_prompt_snapshot: unknown;
  earlier_planning: EarlierEssayPlanningResult[];
  latest_outline:
    | { id: string; content: OutlineResult; created_at: string }
    | null;
  latest_coach_review: StoredCoachReview | null;
  versions: EssayVersion[];
}

function countWords(text: string): number {
  return text
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0).length;
}

// ---------------------------------------------------------------------------
// Version History Modal
// ---------------------------------------------------------------------------
function VersionHistoryModal({
  open,
  onClose,
  versions,
  onRestore,
}: {
  open: boolean;
  onClose: () => void;
  versions: EssayVersion[];
  onRestore: (body: string) => void;
}) {
  const [selectedVersion, setSelectedVersion] = useState<EssayVersion | null>(
    null
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Version History"
      size="lg"
    >
      <div className="grid grid-cols-1 gap-4 sm:min-h-[300px] sm:grid-cols-3">
        {/* Version list */}
        <div className="max-h-48 space-y-1 overflow-y-auto border-gray-200 max-sm:border-b max-sm:pb-3 sm:max-h-[400px] sm:border-r sm:pr-4">
          {versions.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={selectedVersion?.id === v.id}
              onClick={() => setSelectedVersion(v)}
              className={cn(
                "w-full rounded-lg px-3 py-2 text-left text-sm transition-colors",
                selectedVersion?.id === v.id ? "bg-primary-50 text-primary-800" : "hover:bg-gray-50"
              )}
            >
              <span className="block font-semibold">Version {v.version_number}</span>
              <span className="meta block">
                {v.author_name} · {format(parseISO(v.created_at), "MMM d, h:mm a")}
              </span>
            </button>
          ))}
        </div>

        {/* Version preview */}
        <div className="sm:col-span-2">
          {selectedVersion ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="subsection-title">
                  Version {selectedVersion.version_number}
                </h3>
                <Button icon="undo"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    onRestore(selectedVersion.body);
                    onClose();
                  }}
                >
                  Restore This Version
                </Button>
              </div>
              {selectedVersion.commentary && (
                <div className="callout callout-warning">
                  <p className="font-semibold">Version note</p>
                  <p className="text-sm">{selectedVersion.commentary}</p>
                </div>
              )}
              <div className="inset max-h-[300px] overflow-y-auto">
                <p className="text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">
                  {selectedVersion.body || "(empty)"}
                </p>
              </div>
              <p className="meta">
                {countWords(selectedVersion.body)} words
              </p>
            </div>
          ) : (
            <div className="flex h-full items-center justify-center">
              <p className="text-sm text-gray-600">
                Select a version to preview
              </p>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Main Editor
// ---------------------------------------------------------------------------
export function EssayEditorClient({
  essay,
  collegeOptions,
  canReview,
  feedback = [],
  drafting,
}: {
  essay: EssayData;
  collegeOptions: { id: string; name: string }[];
  canReview: boolean;
  feedback?: EssayFeedbackRow[];
  drafting: EssayDraftingData | null;
}) {
  const confirmDialog = useConfirm();
  const router = useRouter();
  const [body, setBody] = useState(essay.body);
  const [title, setTitle] = useState(essay.title);
  const [commentary, setCommentary] = useState("");
  const [showVersions, setShowVersions] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  // Repaints after writes go through useWriteRefresh: the action's own
  // revalidation payload is intermittently discarded client-side (PR #17).
  const commitWrite = useWriteRefresh();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // "Unsaved" is derived from the last saved body. Re-baseline during render
  // when the server-provided draft changes (e.g. after revalidation).
  const [savedBody, setSavedBody] = useState(essay.body);
  const [prevEssayBody, setPrevEssayBody] = useState(essay.body);
  if (prevEssayBody !== essay.body) {
    setPrevEssayBody(essay.body);
    setSavedBody(essay.body);
  }
  const hasUnsaved = body !== savedBody;
  const savedVersion = drafting?.versions.find(v=>v.number===essay.current_version_number);
  const hasUnversioned = !!drafting && (!savedVersion || body !== savedVersion.body);
  useUnsavedChangesWarning(hasUnsaved);

  // Autosave (fix plan 10.3): persist the working body 15s after the last
  // keystroke without minting a version; explicit Save snapshots history.
  useEffect(() => {
    if (!hasUnsaved) return;
    const t = setTimeout(async () => {
      const result = await updateEssayDraft(essay.id, body, undefined, {
        autosave: true,
      });
      if (!("error" in result && result.error)) {
        setSavedBody(body);
        setSaveError(null);
        setSaveMessage("Autosaved");
        commitWrite();
        setTimeout(() => setSaveMessage(null), 2000);
      } else {
        setSaveError(`Autosave didn't work. ${result.error}`);
      }
    }, 15000);
    return () => clearTimeout(t);
  }, [body, hasUnsaved, essay.id, commitWrite]);

  function getTextareaSelection(): SelectionAnchor | null {
    const ta = textareaRef.current;
    if (!ta) return null;
    const start = ta.selectionStart;
    const end = ta.selectionEnd;
    if (start === end) return null;
    return {
      quotedText: body.slice(start, end),
      anchorStart: start,
      anchorEnd: end,
    };
  }

  const wordCount = countWords(body);
  // One limit rule shared with the portal editor (fix plan 7.7).
  const wordLimit = resolveWordLimit(essay);
  const overLimit = wordLimit != null && wordCount > wordLimit;

  // Auto-resize textarea
  useEffect(() => {
    const ta = textareaRef.current;
    if (ta) {
      ta.style.height = "auto";
      ta.style.height = `${Math.max(ta.scrollHeight, 400)}px`;
    }
  }, [body]);

  const handleSave = useCallback(() => {
    setSaveMessage(null);
    setSaveError(null);
    startTransition(async () => {
      const result = await updateEssayDraft(
        essay.id,
        body,
        commentary || undefined
      );
      if (result.error) {
        setSaveError(result.error);
      } else {
        setSaveMessage(`Saved as v${result.version}`);
        setCommentary("");
        setSavedBody(body);
        commitWrite();
        setTimeout(() => setSaveMessage(null), 3000);
      }
    });
  }, [essay.id, body, commentary, commitWrite]);

  function handleVisibilityChange(visibility: string) {
    startTransition(async () => {
      setSettingsError(null);
      const result = await updateEssayVisibility(essay.id, visibility);
      if (result.error) setSettingsError(result.error);
      else commitWrite();
    });
  }

  function handleLinkChange(studentCollegeId: string) {
    startTransition(async () => {
      setSettingsError(null);
      const result = await updateEssayLink(essay.id, studentCollegeId || null);
      if (result.error) setSettingsError(result.error);
      else commitWrite();
    });
  }

  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [reviewFeedback, setReviewFeedback] = useState("");
  const [reviewError, setReviewError] = useState<string | null>(null);
  function handleStatusChange(status: string) {
    startTransition(async () => {
      const result = await updateEssayStatus(essay.id, status, essay.submitted_version_id, reviewFeedback);
      setReviewError(result.error ?? null);
      if (!result.error) commitWrite();
    });
  }

  function handleTitleBlur() {
    if (title !== essay.title) {
      startTransition(async () => {
        setSaveError(null);
        const result = await updateEssayTitle(essay.id, title);
        if (result.error) {
          setSaveError(result.error);
          setTitle(essay.title);
        } else commitWrite();
      });
    }
  }

  async function handleDelete() {
    if (!(await confirmDialog({ title: "Delete this essay draft?", body: "All versions will be deleted. This cannot be undone.", destructive: true, confirmLabel: "Delete" }))) return;
    startTransition(async () => {
      setDeleteError(null);
      const result = await deleteEssayDraft(essay.id);
      if (result.error) { setDeleteError(result.error); return; }
      router.push("/essays");
    });
  }

  function handleRestore(restoredBody: string) {
    setBody(restoredBody);
  }

  // Keyboard shortcut: Ctrl/Cmd+S to save
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        if (hasUnsaved) handleSave();
      }
    }
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [hasUnsaved, handleSave]);

  // A change after submission withdraws it (write_essay): say so next to the
  // status control, where an attempted review would otherwise just be refused.
  const latestSubmitted = drafting?.versions.find((v) => v.latestSubmitted) ?? null;
  const changedSinceSubmission =
    ["draft", "revision_requested"].includes(essay.status) &&
    !!latestSubmitted &&
    latestSubmitted.body !== essay.body;

  return (
    <PageShell
      title={essay.student_name}
      description={[
        ESSAY_TYPE_LABELS[essay.essay_type] ?? essay.essay_type,
        collegeOptions.find((c) => c.id === essay.student_college_id)?.name,
      ]
        .filter(Boolean)
        .join(" · ")}
      icon="essays"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {/* Check access on navigation; do not cache a session-refresh redirect. */}
          {essay.student_college_id && <ArrowLink back prefetch={false} href={`/students/${essay.student_id}/colleges/${essay.student_college_id}`}>Back to college workspace</ArrowLink>}
          <ArrowLink back href={`/students/${essay.student_id}/essays`}>Student essays</ArrowLink>
          {saveMessage && (
            <span role="status" className="text-sm font-medium text-success-700">{saveMessage}</span>
          )}
          <Button icon="due"
            variant="outline"
            size="sm"
            onClick={() => setShowVersions(true)}
          >
            History (v{essay.current_version_number})
          </Button>
          <Button
            onClick={handleSave}
            disabled={isPending || (!hasUnsaved && !hasUnversioned)}
            size="sm"
          >
            {isPending ? "Saving..." : hasUnsaved || hasUnversioned ? "Save Draft" : "Saved"}
          </Button>
        </div>
      }
    >
      {saveError && <Alert className="mb-5">{saveError}</Alert>}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
        {/* Editor (main area) */}
        <div className="space-y-5 xl:col-span-3">
          <div className={cn("accent-card", TONE_EDGE[ESSAY_STATUS_AREA_TONES[essay.status] ?? "slate"])}>
            {/* Title bar */}
            <div className="px-5 pt-4 sm:px-6">
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={handleTitleBlur}
                aria-label="Essay title"
                className="w-full rounded-md font-display text-xl font-bold text-ink-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                placeholder="Essay title..."
              />
            </div>
            <EssayStatusHeader
              status={essay.status}
              meta={[
                `v${essay.current_version_number}`,
                wordLimit ? `${wordLimit} word limit` : null,
                essay.character_count_limit ? `${essay.character_count_limit} character limit` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            >
              {essay.prompt_text && (
                <div className="inset mt-4">
                  <p className="eyebrow">Prompt</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-gray-700">
                    {essay.prompt_text}
                  </p>
                </div>
              )}
              <div className="mt-2">
                <EssayPromptSource snapshot={essay.library_prompt_snapshot} />
              </div>
            </EssayStatusHeader>

            {/* Editor area */}
            <div className="px-5 py-4 sm:px-6">
              <textarea
                ref={textareaRef}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Start writing..."
                aria-label="Essay draft"
                className="w-full resize-none text-base leading-7 text-gray-900 focus:outline-none"
                style={{ minHeight: 400 }}
              />
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-200 px-5 py-3 sm:px-6">
              <div className="flex flex-wrap items-center gap-4">
                <span
                  className={`text-sm font-medium ${
                    overLimit ? "text-danger-600" : "text-gray-600"
                  }`}
                >
                  {wordCount} words
                  {wordLimit && (
                    <span className="text-gray-500"> / {wordLimit}</span>
                  )}
                </span>
                {essay.character_count_limit && <span className={`text-sm ${body.length > essay.character_count_limit ? "font-medium text-danger-600" : "text-gray-500"}`}>
                  {body.length} / {essay.character_count_limit} characters{body.length > essay.character_count_limit && " — over limit"}
                </span>}
                {wordLimit && <WordMeter count={wordCount} limit={wordLimit} className="w-32" />}
              </div>
              {hasUnsaved && (
                <span className="text-xs text-warning-700">Unsaved changes</span>
              )}
            </div>
          </div>

          {/* Commentary for next save */}
          {hasUnsaved && (
            <Card className="mt-4">
              <CardContent>
                <label htmlFor="version-note" className="field-label">
                  Version note (optional)
                </label>
                <input
                  id="version-note"
                  value={commentary}
                  onChange={(e) => setCommentary(e.target.value)}
                  placeholder="e.g. Revised intro paragraph, tightened conclusion..."
                  className="control w-full"
                />
              </CardContent>
            </Card>
          )}
          <div className="mt-4 space-y-4">
          <FeedbackPanel
            essayId={essay.id}
            feedback={feedback}
            versionNumber={essay.current_version_number}
            revisionTasks={drafting?.tasks}
            canAssignRevisions={drafting?.canAssignRevisions}
            surface="staff"
            readOnly={!drafting?.canEdit}
            draftNeedsSnapshot={hasUnversioned||hasUnsaved}
            getSelection={getTextareaSelection}
          />
          {drafting&&<EssayVersionCompare versions={drafting.versions}/>}

          </div>
        </div>

        {/* Writing context stays beside the draft on wide screens. */}
        <div className="space-y-4 xl:col-span-2">
          {/* Status: the counselor's main action, so it leads the side column. */}
          <Card>
            <CardHeader icon="approve" tone={ESSAY_STATUS_AREA_TONES[essay.status]}>
              <h2 className="subsection-title">Status</h2>
            </CardHeader>
            <CardContent>
              <select
                aria-label="Essay status"
                disabled={isPending}
                value={essay.status}
                onChange={(e) => handleStatusChange(e.target.value)}
                className="control w-full"
              >
                {ESSAY_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
              <label className="mt-3 block text-sm font-medium text-gray-700">Review feedback (required for changes)
                <textarea value={reviewFeedback} onChange={e => setReviewFeedback(e.target.value)} className="mt-1 field" />
              </label>
              {reviewError && <Alert className="mt-3">{reviewError}</Alert>}
              {changedSinceSubmission && latestSubmitted && (
                <p className="callout callout-warning mt-3">
                  The draft changed after version {latestSubmitted.number} was
                  submitted, so that submission is withdrawn. The student
                  needs to submit again before you can review it.
                </p>
              )}

            </CardContent>
          </Card>

          {drafting&&<EssayWritingContext data={drafting} counselorOutline={essay.latest_outline?.content}/>}
          {/* Sharing & linking */}
          <Card>
            <CardHeader icon="link" tone="teal">
              <h2 className="subsection-title">
                Sharing and college
              </h2>
            </CardHeader>
            <CardContent className="space-y-3">
              {settingsError && <Alert>{settingsError}</Alert>}
              <div>
                <label
                  htmlFor="essay-visibility"
                  className="field-label"
                >
                  Visible to
                </label>
                <select
                  id="essay-visibility"
                  value={essay.visibility_scope}
                  onChange={(e) => handleVisibilityChange(e.target.value)}
                  className="control w-full"
                >
                  <option value="student">Student (can write &amp; edit)</option>
                  <option value="family">Student + family</option>
                  <option value="staff">Staff only</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="essay-college-link"
                  className="field-label"
                >
                  For college
                </label>
                <select
                  id="essay-college-link"
                  disabled={essay.application_phase === "post_decision"}
                  value={essay.student_college_id ?? ""}
                  onChange={(e) => handleLinkChange(e.target.value)}
                  className="control w-full"
                >
                  <option value="">Not linked</option>
                  {collegeOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </CardContent>
          </Card>

          {/* Details */}
          <Card>
            <CardHeader icon="catalog" tone="slate">
              <h2 className="subsection-title">Details</h2>
            </CardHeader>
            <CardContent>
              <dl className="detail-grid grid-cols-2">
                <div>
                  <dt>Created</dt>
                  <dd>
                    {format(parseISO(essay.created_at), "MMM d, yyyy")}
                  </dd>
                </div>
                <div>
                  <dt>Updated</dt>
                  <dd>
                    {format(parseISO(essay.updated_at), "MMM d, h:mm a")}
                  </dd>
                </div>
                <div>
                  <dt>Created by</dt>
                  <dd>{essay.created_by}</dd>
                </div>
                <div>
                  <dt>Version</dt>
                  <dd>
                    v{essay.current_version_number}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          {/* Recent Versions */}
          <Card>
            <CardHeader icon="due" tone="slate">
              <div className="flex items-center justify-between">
                <h2 className="subsection-title">
                  Versions
                </h2>
                <Button size="sm" variant="ghost" icon="due" onClick={() => setShowVersions(true)}>
                  View All
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {essay.versions.length === 0 ? (
                <p className="text-sm text-gray-600">No versions saved yet.</p>
              ) : (
                <ul className="divide-y divide-gray-200">
                  {essay.versions.slice(0, 5).map((v) => (
                    <li key={v.id} className="py-2.5 first:pt-0 last:pb-0">
                      <p className="text-sm font-semibold text-gray-900">Version {v.version_number}</p>
                      <p className="meta">
                        {v.author_name} · {format(parseISO(v.created_at), "MMM d, h:mm a")}
                      </p>
                      {v.commentary && <p className="mt-1 text-sm text-gray-700">{v.commentary}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Danger zone */}
          <div className="px-1">
            <Button variant="ghost" size="sm" icon="delete" onClick={handleDelete} disabled={isPending}>
              Delete Essay Draft
            </Button>
            {deleteError && <Alert className="mt-3">{deleteError}</Alert>}
          </div>
        </div>
      </div>

      <AiAssistPanel
        essayId={essay.id}
        hasPromptText={!!essay.prompt_text?.trim()}
        canReview={canReview}
        initialAnalysis={essay.prompt_analysis}
        canPlan={drafting?.canEdit ?? false}
        earlierPlanning={essay.earlier_planning}
        initialCoachReview={essay.latest_coach_review ?? null}
      />

      <VersionHistoryModal
        open={showVersions}
        onClose={() => setShowVersions(false)}
        versions={essay.versions}
        onRestore={handleRestore}
      />
    </PageShell>
  );
}
