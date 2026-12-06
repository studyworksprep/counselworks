"use client";
import { ArrowLink } from "@/components/ui/arrow-link";
import {
  EssayWritingContext,
  essayWritingContextIsEmpty,
} from "@/components/essays/essay-writing-context";
import { EssayVersionCompare } from "@/components/essays/essay-version-compare";
import type { EssayDraftingData } from "@/lib/essays/drafting";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import { useWriteRefresh } from "@/lib/hooks/use-write-refresh";
import { PageShell } from "@/components/layout/page-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { ModalHost } from "@/components/modals/modal-host";
import { cn, formatDate } from "@/lib/utils";
import { updateEssayDraft, submitEssayForReview } from "@/lib/actions/essays";
import { useUnsavedChangesWarning } from "@/lib/hooks/use-unsaved-changes-warning";
import {
  ESSAY_STATUS_PORTAL_LABELS,
  ESSAY_STATUS_BADGES,
  ESSAY_TYPE_LABELS,
  resolveWordLimit,
} from "@/lib/constants/essays";
import {
  FeedbackPanel,
  type SavedSnapshot,
  type SelectionAnchor,
} from "@/components/essays/feedback-panel";
import {
  EssayDraftField,
  type EssayDraftFieldHandle,
} from "@/components/essays/essay-draft-field";
import type { EssayFeedbackRow } from "@/lib/db/queries";
import { EssayPromptSource } from "@/components/essays/prompt-source";
import { EssayPromptAnalysis } from "@/components/essays/prompt-analysis";
import { promptQuestionText } from "@/lib/essays/prompt-text";
import { locateQuotes } from "@/lib/essays/quotes";
import { countWords } from "@/lib/essays/student-list";

interface PortalEssay {
  id: string;
  title: string | null;
  essay_type: string;
  status: string;
  prompt_text: string | null;
  /** The counselor's saved analysis of the prompt (never of the draft). */
  prompt_analysis: unknown;
  body: string;
  word_count_target: number | null;
  word_count_limit: number | null;
  character_count_limit: number | null;
  library_prompt_snapshot: unknown;
  student_college_id: string | null;
  college_name: string | null;
  current_version_number: number;
  visibility_scope: string;
  updated_at: string;
}

const subscribeToHydration = () => () => {};

/**
 * Student-side essay editor: write, save (each save is a new version the
 * counselor can see), and hand the draft back for review.
 *
 * The essay is read-only once the counselor approves or finalizes it, and
 * while a submission is with the counselor. A student can choose to keep
 * editing a submitted essay; the first saved change withdraws that submission
 * (the review is bound to the submitted version) and the essay returns to
 * their drafts until they submit again.
 */
export function PortalEssayEditor({
  essay,
  feedback = [],
  drafting,
}: {
  essay: PortalEssay;
  feedback?: EssayFeedbackRow[];
  drafting: EssayDraftingData | null;
}) {
  // Server-rendered writing must remain read-only until React can capture edits.
  // Otherwise hydration can restore the original text during the first input.
  const hydrated = useSyncExternalStore(
    subscribeToHydration,
    () => true,
    () => false,
  );
  const [body, setBody] = useState(essay.body);
  const [note, setNote] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [promptOpen, setPromptOpen] = useState(false);
  const [editingSubmitted, setEditingSubmitted] = useState(false);
  const [activeQuoteId, setActiveQuoteId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  // Repaints after writes go through useWriteRefresh: the action's own
  // revalidation payload is intermittently discarded client-side (PR #17).
  const commitWrite = useWriteRefresh();
  const confirm = useConfirm();
  const fieldRef = useRef<EssayDraftFieldHandle>(null);

  const [savedBody, setSavedBody] = useState(essay.body);
  const [prevBody, setPrevBody] = useState(essay.body);
  if (prevBody !== essay.body) {
    setPrevBody(essay.body);
    setSavedBody(essay.body);
  }
  const hasUnsaved = body !== savedBody;
  const savedVersion = drafting?.versions.find(v=>v.number===essay.current_version_number);
  const hasUnversioned = !!drafting && (!savedVersion || body !== savedVersion.body);
  useUnsavedChangesWarning(hasUnsaved);

  const finalized = essay.status === "approved" || essay.status === "final";
  const viewOnly = !["student", "family"].includes(essay.visibility_scope);
  const inReview = essay.status === "in_review";
  // A submitted essay opens read-only; "Edit essay" unlocks it on purpose.
  const submittedLock = inReview && !editingSubmitted && !hasUnsaved;
  const locked = finalized || viewOnly || submittedLock;

  const wordCount = countWords(body);
  // One limit rule shared with the staff editor (fix plan 7.7).
  const limit = resolveWordLimit(essay);
  const overWords = !!limit && wordCount > limit;
  const overCharacters =
    !!essay.character_count_limit && body.length > essay.character_count_limit;
  const typeLabel = ESSAY_TYPE_LABELS[essay.essay_type] ?? essay.essay_type;
  const prompt = promptQuestionText(essay.prompt_text);

  const latestSubmitted = drafting?.versions.find((v) => v.latestSubmitted) ?? null;
  const changedSinceSubmission =
    essay.status === "draft" &&
    !!latestSubmitted &&
    latestSubmitted.body !== savedBody;

  // Open comments that quote the draft are highlighted where their passage
  // still appears in the text on screen.
  const threads = useMemo(() => feedback.filter((f) => !f.parent_id), [feedback]);
  const openThreadCount = threads.filter((f) => !f.resolved_at).length;
  const quotes = useMemo(
    () => locateQuotes(body, threads.filter((f) => !f.resolved_at)),
    [body, threads],
  );
  const locatedQuoteIds = useMemo(() => new Set(quotes.keys()), [quotes]);

  // Autosave (fix plan 10.3): same rule as the staff editor.
  useEffect(() => {
    if (!hasUnsaved || locked) return;
    const t = setTimeout(async () => {
      const result = await updateEssayDraft(essay.id, body, undefined, {
        autosave: true,
      });
      if (!("error" in result && result.error)) {
        setSavedBody(body);
        setNotice("Autosaved");
        commitWrite();
        setTimeout(() => setNotice(null), 2000);
      }
    }, 15000);
    return () => clearTimeout(t);
  }, [body, hasUnsaved, locked, essay.id, commitWrite]);

  function getDraftSelection(): SelectionAnchor | null {
    const selection = fieldRef.current?.getSelection();
    if (!selection) return null;
    return {
      quotedText: body.slice(selection.start, selection.end),
      anchorStart: selection.start,
      anchorEnd: selection.end,
    };
  }

  function jumpToQuote(id: string) {
    const range = quotes.get(id);
    if (!range) return;
    setActiveQuoteId(id);
    fieldRef.current?.jumpTo(range);
  }

  /** Records the text on screen as a version. Returns null after showing why not. */
  async function saveVersion(): Promise<SavedSnapshot | null> {
    const text = body;
    const result = await updateEssayDraft(essay.id, text, note.trim() || undefined);
    if ("error" in result && result.error) {
      setError(result.error);
      return null;
    }
    setSavedBody(text);
    setNote("");
    const version = ("version" in result && result.version) || essay.current_version_number + 1;
    return { version, body: text };
  }

  function handleSave() {
    if ((!hasUnsaved && !hasUnversioned) || locked) return;
    setError(null);
    startTransition(async () => {
      if (!(await saveVersion())) return;
      setNotice("Saved");
      setTimeout(() => setNotice(null), 3000);
      commitWrite();
    });
  }

  async function saveForComment() {
    setError(null);
    const saved = await saveVersion();
    if (saved) commitWrite();
    return saved;
  }

  function handleSubmitForReview() {
    setError(null);
    startTransition(async () => {
      if (hasUnsaved && !(await saveVersion())) return;
      const result = await submitEssayForReview(essay.id);
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      setEditingSubmitted(false);
      setNotice("Submitted for review");
      setTimeout(() => setNotice(null), 4000);
      commitWrite();
    });
  }

  async function handleEditSubmitted() {
    if (
      await confirm({
        title: "Edit a submitted essay?",
        body: `Your counselor is reviewing version ${essay.current_version_number}. If you change the text, that submission is withdrawn and you will need to submit again when you are done.`,
        confirmLabel: "Edit essay",
      })
    )
      setEditingSubmitted(true);
  }

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(body);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("Copying is not available in this browser. Select the text and copy it instead.");
    }
  }

  const saveState = hasUnsaved
    ? "Unsaved changes"
    : notice ?? (hasUnversioned ? "Autosaved — not yet a saved version" : "All changes saved");
  const canSave = hasUnsaved || hasUnversioned;
  // While a submission stands, there is nothing new to submit.
  const showSubmit = !inReview || hasUnsaved;

  return (
    <PageShell
      title={essay.title || typeLabel || "Essay"}
      description={[essay.college_name, typeLabel].filter(Boolean).join(" · ")}
      actions={
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {/* Check access on navigation; do not cache a session-refresh redirect. */}
          {essay.student_college_id && <ArrowLink back prefetch={false} href={`/student-colleges/${essay.student_college_id}`}>Back to college workspace</ArrowLink>}
          <ArrowLink back href="/student-essays">
            All essays
          </ArrowLink>
        </div>
      }
    >
      {/* Phones read top to bottom: draft, feedback, plan, history. Wide
          screens keep the draft on the left and a side panel that stays in
          view (feedback first) on the right. */}
      {/* The side panel is sticky, which would trap its modals (AI planning,
          coaching, outline) beneath the sidebar; ModalHost renders them
          after the layout instead. */}
      <ModalHost>
      <div className="flex flex-col gap-4 xl:grid xl:grid-cols-5 xl:items-start xl:gap-6">
        <div className="contents xl:col-span-3 xl:block xl:space-y-4">
          <div className="order-1 space-y-4">
            {submittedLock && (
              <Alert variant="info">
                <span className="font-semibold">Submitted for review.</span>{" "}
                Your counselor is reading version {essay.current_version_number}
                {latestSubmitted?.submittedAt && `, submitted ${formatDate(latestSubmitted.submittedAt)}`}
                . Their comments will appear under Feedback. You can still add
                comments or questions there.
              </Alert>
            )}
            {inReview && !submittedLock && (
              <Alert variant="warning">
                <span className="font-semibold">You are editing a submitted essay.</span>{" "}
                Saving a change withdraws it from review. Submit again when you
                are done.
              </Alert>
            )}
            {changedSinceSubmission && latestSubmitted && (
              <Alert variant="warning">
                <span className="font-semibold">Not submitted yet.</span> You
                changed this essay after submitting version {latestSubmitted.number}
                {latestSubmitted.submittedAt && ` on ${formatDate(latestSubmitted.submittedAt)}`}
                , so it is back in your drafts. Submit it again when you are
                ready for your counselor to review it.
              </Alert>
            )}
            {essay.status === "revision_requested" && (
              <Alert variant="warning">
                <span className="font-semibold">Your counselor asked for changes.</span>{" "}
                Work through the feedback, revise, then submit again.
                {openThreadCount > 0 && (
                  // Beside the draft on wide screens; below it on smaller ones.
                  <a href="#essay-feedback" className="mt-1 block font-medium underline underline-offset-2 xl:hidden">
                    Go to {openThreadCount} open {openThreadCount === 1 ? "comment" : "comments"}
                  </a>
                )}
              </Alert>
            )}

            <Card>
              <div className="border-b border-gray-200 px-5 py-4">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Badge variant={ESSAY_STATUS_BADGES[essay.status] ?? "default"}>
                    {ESSAY_STATUS_PORTAL_LABELS[essay.status] ?? essay.status}
                  </Badge>
                  <span className="text-xs text-gray-500">
                    {[
                      limit ? `${limit} word limit` : null,
                      essay.character_count_limit ? `${essay.character_count_limit} character limit` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "No word limit recorded"}
                  </span>
                </div>
                {prompt && (
                  <div className="mt-3">
                    <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                      Prompt
                    </p>
                    <p
                      className={cn(
                        "mt-1 whitespace-pre-wrap text-sm leading-6 text-gray-700",
                        !promptOpen && "line-clamp-3 md:line-clamp-none",
                      )}
                    >
                      {prompt}
                    </p>
                    {prompt.length > 140 && (
                      <button
                        type="button"
                        onClick={() => setPromptOpen((open) => !open)}
                        aria-expanded={promptOpen}
                        className="mt-1 text-xs font-medium text-primary-700 hover:underline md:hidden"
                      >
                        {promptOpen ? "Show less of the prompt" : "Show the full prompt"}
                      </button>
                    )}
                  </div>
                )}
                <div className="mt-2">
                  <EssayPromptSource snapshot={essay.library_prompt_snapshot} compact />
                </div>
                {prompt && <EssayPromptAnalysis analysis={essay.prompt_analysis} />}
              </div>

              {finalized && (
                <p className="border-b border-gray-100 px-5 py-3 text-sm text-gray-500">
                  This essay has been finalized by your counselor and is now
                  read-only.
                </p>
              )}
              {viewOnly && !finalized && (
                <p className="border-b border-gray-100 px-5 py-3 text-sm text-gray-500">
                  Your counselor has made this essay view-only.
                </p>
              )}

              <EssayDraftField
                ref={fieldRef}
                value={body}
                onChange={setBody}
                readOnly={locked}
                disabled={!hydrated}
                quotes={quotes}
                activeQuoteId={activeQuoteId}
                onQuoteFocus={setActiveQuoteId}
              />

              {/* Stays at the bottom of the screen while the essay is taller
                  than the window, so the count and Save are always in reach. */}
              <div className="sticky bottom-0 space-y-2 rounded-b-xl border-t border-gray-200 bg-white px-5 py-3">
                {!locked && canSave && (
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    maxLength={200}
                    aria-label="Version note (optional)"
                    placeholder="What changed? Optional note for this version"
                    className="block w-full rounded-lg border border-gray-300 px-3 py-1.5 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
                  />
                )}
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                    <span
                      className={cn(
                        "text-sm",
                        overWords ? "font-medium text-danger-600" : "text-gray-600",
                      )}
                    >
                      {wordCount}
                      {limit ? ` / ${limit}` : ""} words
                    </span>
                    {limit && (
                      <span className="hidden h-1.5 w-24 rounded-full bg-gray-200 sm:block" aria-hidden="true">
                        <span
                          className={cn(
                            "block h-1.5 rounded-full transition-all",
                            overWords ? "bg-danger-500" : "bg-success-500",
                          )}
                          style={{ width: `${Math.min((wordCount / limit) * 100, 100)}%` }}
                        />
                      </span>
                    )}
                    {essay.character_count_limit ? (
                      <span className={`text-sm ${overCharacters ? "font-medium text-danger-600" : "text-gray-500"}`}>
                        {body.length} / {essay.character_count_limit} characters{overCharacters && " — over limit"}
                      </span>
                    ) : (
                      locked && (
                        <span className="text-sm text-gray-500">
                          {body.length} characters
                        </span>
                      )
                    )}
                    {!locked && (
                      <span
                        role="status"
                        className={cn(
                          "text-xs",
                          hasUnsaved ? "text-warning-800" : "text-gray-500",
                        )}
                      >
                        {isPending ? "Saving…" : saveState}
                      </span>
                    )}
                    {locked && notice && (
                      <span role="status" className="text-xs text-success-700">
                        {notice}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {finalized && (
                      <Button size="sm" variant="outline" icon={copied ? "check" : "copy"} onClick={handleCopy}>
                        {copied ? "Copied" : "Copy essay text"}
                      </Button>
                    )}
                    {submittedLock && !viewOnly && (
                      <Button size="sm" variant="outline" icon="edit" onClick={handleEditSubmitted} disabled={!hydrated}>
                        Edit essay
                      </Button>
                    )}
                    {!locked && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={handleSave}
                          disabled={!hydrated || isPending || !canSave}
                        >
                          {isPending ? "Saving..." : canSave ? "Save Draft" : "Saved"}
                        </Button>
                        {showSubmit && (
                          <Button
                            size="sm"
                            icon="send"
                            onClick={handleSubmitForReview}
                            disabled={!hydrated || isPending || !body.trim()}
                            title={body.trim() ? undefined : "Write your essay before submitting"}
                          >
                            Submit for review
                          </Button>
                        )}
                      </>
                    )}
                  </div>
                </div>
                {!locked && !body.trim() && (
                  <p className="text-xs text-gray-500">
                    Start writing to save a draft. You can submit once there is
                    something for your counselor to read.
                  </p>
                )}
                {error && <Alert>{error}</Alert>}
              </div>
            </Card>
          </div>

          {drafting && (
            <div className="order-4">
              <EssayVersionCompare
                versions={drafting.versions}
                onRestore={
                  locked
                    ? undefined
                    : (version) => {
                        setBody(version.body);
                        setNotice(null);
                      }
                }
              />
            </div>
          )}
        </div>

        <div className="contents xl:sticky xl:top-4 xl:col-span-2 xl:block xl:max-h-[calc(100vh-2rem)] xl:space-y-4 xl:overflow-y-auto xl:px-1 xl:pb-1">
          <div id="essay-feedback" className="order-2 scroll-mt-4">
            <FeedbackPanel
              essayId={essay.id}
              feedback={feedback}
              versionNumber={essay.current_version_number}
              revisionTasks={drafting?.tasks}
              surface="student"
              draftNeedsSnapshot={hasUnversioned || hasUnsaved}
              saveSnapshot={locked ? undefined : saveForComment}
              getSelection={locked ? undefined : getDraftSelection}
              readOnly={finalized || viewOnly}
              locatedQuoteIds={locatedQuoteIds}
              onJumpToQuote={jumpToQuote}
              activeId={activeQuoteId}
            />
          </div>
          {!(drafting && essayWritingContextIsEmpty(drafting)) && (
            <aside className="order-3" aria-label="Essay plan and outline">
              {drafting ? (
                <EssayWritingContext data={drafting} />
              ) : (
                <Card>
                  <CardContent>
                    <p className="text-sm text-gray-500">
                      The writing plan for this essay is not available right now.
                    </p>
                  </CardContent>
                </Card>
              )}
            </aside>
          )}
        </div>
      </div>
      </ModalHost>
    </PageShell>
  );
}
