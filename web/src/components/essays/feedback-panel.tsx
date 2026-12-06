"use client";

import {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { cn, formatDate } from "@/lib/utils";
import { addEssayFeedback, resolveEssayFeedback } from "@/lib/actions/essays";
import type { EssayFeedbackRow } from "@/lib/db/queries";
import type { RevisionTask } from "@/lib/essays/drafting";
import type { TaskSurface } from "@/lib/constants/task-links";
import { EssayRevisionTask } from "./essay-revision-task";
import { XMarkIcon } from "@/components/icons";

export interface SelectionAnchor {
  quotedText: string;
  anchorStart: number;
  anchorEnd: number;
}

/** The version a just-saved draft became, and the text it holds. */
export interface SavedSnapshot {
  version: number;
  body: string;
}

function truncate(text: string, length: number) {
  return text.length > length ? `${text.slice(0, length)}…` : text;
}

function Byline({ f }: { f: EssayFeedbackRow }) {
  return (
    <span
      className={
        f.author_is_staff
          ? "font-medium text-primary-700"
          : "font-medium text-gray-700"
      }
    >
      {f.author_name}
      {f.author_is_viewer && " (you)"}
    </span>
  );
}

function CommentItem({
  f,
  replies,
  readOnly,
  isPending,
  handleResolve,
  handleReply,
  revisionTasks,
  canAssignRevisions,
  surface,
  onTaskEditorChange,
  quoteLocated,
  onJumpToQuote,
  active,
  ready,
}: {
  f: EssayFeedbackRow;
  replies: EssayFeedbackRow[];
  readOnly: boolean;
  isPending: boolean;
  handleResolve: (id: string) => void;
  handleReply: (parentId: string, body: string, done: () => void) => void;
  revisionTasks: RevisionTask[];
  canAssignRevisions: boolean;
  surface: TaskSurface;
  onTaskEditorChange: (id: string | null) => void;
  /** undefined when the host does not show the draft beside the thread. */
  quoteLocated?: boolean;
  onJumpToQuote?: (id: string) => void;
  active: boolean;
  ready: boolean;
}) {
  const [replying, setReplying] = useState(false);
  const [reply, setReply] = useState("");
  const canAct = !f.resolved_at && !readOnly;
  return (
    <li
      id={`feedback-${f.id}`}
      tabIndex={-1}
      className={cn(
        "scroll-mt-8 border-b border-gray-100 pb-3 last:border-0 last:pb-0",
        active && "rounded-md bg-warning-50 ring-2 ring-warning-300 ring-offset-4",
      )}
    >
      <p className="text-xs text-gray-500">
        <Byline f={f} /> · v{f.version_number} · {formatDate(f.created_at)}
        {f.resolved_at && " · Resolved"}
      </p>
      {f.quoted_text &&
        (onJumpToQuote && quoteLocated ? (
          <button
            type="button"
            onClick={() => onJumpToQuote(f.id)}
            title="Show this passage in the draft"
            className="mt-1 block w-full rounded-sm border-l-2 border-warning-300 bg-warning-50 px-2 py-1 text-left text-xs italic text-gray-700 hover:bg-warning-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
          >
            <span className="sr-only">Show in draft: </span>“
            {truncate(f.quoted_text, 160)}”
          </button>
        ) : (
          <>
            <blockquote className="mt-1 border-l-2 border-primary-200 bg-primary-50/50 px-2 py-1 text-xs italic text-gray-600">
              “{truncate(f.quoted_text, 160)}”
            </blockquote>
            {onJumpToQuote && !f.resolved_at && (
              <p className="mt-1 text-xs text-gray-500">
                This passage has changed since the comment was written.
              </p>
            )}
          </>
        ))}
      <p className="mt-1 whitespace-pre-wrap text-sm text-gray-800">{f.body}</p>
      {f.ai_provenance && (
        <div
          className="mt-2 space-y-1 text-xs"
          aria-label="Reviewed coaching citations"
        >
          <p>
            AI-assisted feedback · reviewed before posting · saved version{" "}
            {f.version_number}
          </p>
          <ul>
            {f.ai_provenance.citations.map((c) => (
              <li key={c.key}>
                <Link
                  target="_blank"
                  rel="noreferrer"
                  className="text-primary-700 underline"
                  href={c.href}
                >
                  {c.label}
                </Link>{" "}
                · revision {c.revision}
                {!c.current && " · changed or unavailable"}
              </li>
            ))}
          </ul>
          {!f.ai_provenance.current && (
            <p>
              Cited context has changed. This feedback stays tied to its
              original saved version. Review the sources with your counselor
              before assigning new revision work.
            </p>
          )}
          <p>
            Feedback and revision tasks stay with the student and counseling
            team; essay sharing does not publish them to parents.
          </p>
        </div>
      )}
      {replies.length > 0 && (
        <ul
          className="mt-2 space-y-2 border-l-2 border-gray-200 pl-3"
          aria-label="Replies"
        >
          {replies.map((r) => (
            <li key={r.id} id={`feedback-${r.id}`} className="scroll-mt-8">
              <p className="text-xs text-gray-500">
                <Byline f={r} /> · {formatDate(r.created_at)}
              </p>
              <p className="mt-0.5 whitespace-pre-wrap text-sm text-gray-800">
                {r.body}
              </p>
            </li>
          ))}
        </ul>
      )}
      {canAct && (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1">
          {!replying && (
            <button
              type="button"
              onClick={() => setReplying(true)}
              disabled={!ready}
              className="text-xs font-medium text-primary-700 hover:underline"
            >
              Reply
            </button>
          )}
          <button
            type="button"
            onClick={() => handleResolve(f.id)}
            disabled={isPending}
            className="text-xs text-gray-500 hover:text-success-700"
          >
            Mark resolved
          </button>
        </div>
      )}
      {canAct && replying && (
        <div className="mt-2">
          <textarea
            value={reply}
            onChange={(e) => setReply(e.target.value)}
            rows={2}
            autoFocus
            placeholder="Write a reply…"
            aria-label={`Reply to ${f.author_name}`}
            disabled={isPending}
            maxLength={12000}
            className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
          />
          <div className="mt-2 flex items-center gap-2">
            <Button
              size="sm"
              loading={isPending}
              disabled={!reply.trim()}
              onClick={() =>
                handleReply(f.id, reply, () => {
                  setReply("");
                  setReplying(false);
                })
              }
            >
              Post reply
            </Button>
            <Button
              size="sm"
              variant="ghost"
              type="button"
              disabled={isPending}
              onClick={() => {
                setReply("");
                setReplying(false);
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
      <EssayRevisionTask
        feedback={f}
        task={revisionTasks.find((t) => t.feedbackId === f.id)}
        canAssign={canAssignRevisions && !f.resolved_at}
        surface={surface}
        onEditingChange={(open) => onTaskEditorChange(open ? f.id : null)}
      />
    </li>
  );
}

// Server-rendered controls must not accept input that hydration would replace.
const subscribeToReady = () => () => {};
const clientReady = () => true;
const serverWaiting = () => false;

/**
 * Coaching feedback thread (fix plan 10.3), shared by the staff editor and
 * the student portal editor. Comments can quote a selected span of the
 * draft; the quote stays meaningful even after the text changes. Either side
 * can reply to a comment, and a resolved comment takes its replies with it.
 *
 * A host that shows the draft beside the thread passes `locatedQuoteIds` and
 * `onJumpToQuote` so a quote opens its passage, and `activeId` so the comment
 * for the passage under the caret stands out.
 */
export function FeedbackPanel({
  essayId,
  feedback,
  getSelection,
  readOnly = false,
  versionNumber,
  revisionTasks = [],
  canAssignRevisions = false,
  surface = "student",
  draftNeedsSnapshot = false,
  saveSnapshot,
  locatedQuoteIds,
  onJumpToQuote,
  activeId = null,
}: {
  essayId: string;
  feedback: EssayFeedbackRow[];
  /** Returns the current textarea selection to attach as a quote. */
  getSelection?: () => SelectionAnchor | null;
  readOnly?: boolean;
  versionNumber: number;
  revisionTasks?: RevisionTask[];
  canAssignRevisions?: boolean;
  surface?: TaskSurface;
  draftNeedsSnapshot?: boolean;
  /**
   * Saves the working draft as a version so a comment can point at the text
   * on screen. With it, commenting on unsaved writing takes one click; without
   * it the writer is asked to save first.
   */
  saveSnapshot?: () => Promise<SavedSnapshot | null>;
  locatedQuoteIds?: ReadonlySet<string>;
  onJumpToQuote?: (id: string) => void;
  activeId?: string | null;
}) {
  const router = useRouter();
  const ready = useSyncExternalStore(
    subscribeToReady,
    clientReady,
    serverWaiting,
  );
  const [body, setBody] = useState("");
  const [quote, setQuote] = useState<SelectionAnchor | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const [editingFeedback, setEditingFeedback] = useState<string | null>(null);
  const { threads, repliesByParent } = useMemo(() => {
    const replies = new Map<string, EssayFeedbackRow[]>();
    for (const f of feedback)
      if (f.parent_id)
        replies.set(f.parent_id, [...(replies.get(f.parent_id) ?? []), f]);
    return {
      threads: feedback.filter((f) => !f.parent_id),
      repliesByParent: replies,
    };
  }, [feedback]);
  const openCount = threads.filter((f) => !f.resolved_at).length;
  // Keep the row in its current React parent while an assignment is open:
  // moving a newly resolved row into the collapsed list would discard edits.
  const open = threads.filter(
    (f) => !f.resolved_at || f.id === editingFeedback,
  );
  const resolved = threads.filter(
    (f) => f.resolved_at && f.id !== editingFeedback,
  );
  const blocked = draftNeedsSnapshot && !saveSnapshot;

  // The writer moved to a quoted passage in the draft: bring its comment into
  // view inside the thread without moving the page away from the writing.
  useEffect(() => {
    if (!activeId) return;
    document
      .getElementById(`feedback-${activeId}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  function handleQuoteSelection() {
    const selection = getSelection?.() ?? null;
    if (!selection) {
      setError("Select some essay text first, then click “Quote selection”.");
      return;
    }
    setError(null);
    setQuote(selection);
  }

  function handleAdd() {
    if (!body.trim()) return;
    setError(null);
    startTransition(async () => {
      let version = versionNumber;
      let anchored = quote;
      if (draftNeedsSnapshot) {
        const saved = await saveSnapshot?.();
        if (!saved) {
          setError(
            "Your draft could not be saved, so the comment was not posted. Your comment is still here.",
          );
          return;
        }
        version = saved.version;
        if (
          anchored &&
          saved.body.slice(anchored.anchorStart, anchored.anchorEnd) !==
            anchored.quotedText
        ) {
          const start = saved.body.indexOf(anchored.quotedText);
          if (start < 0) {
            setError(
              "The quoted passage changed while you were writing. Select it again. Your comment is still here.",
            );
            return;
          }
          anchored = {
            ...anchored,
            anchorStart: start,
            anchorEnd: start + anchored.quotedText.length,
          };
        }
      }
      const result = await addEssayFeedback(essayId, {
        versionNumber: version,
        body,
        quotedText: anchored?.quotedText ?? null,
        anchorStart: anchored?.anchorStart ?? null,
        anchorEnd: anchored?.anchorEnd ?? null,
      });
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      setBody("");
      setQuote(null);
      router.refresh();
    });
  }

  function handleReply(parentId: string, reply: string, done: () => void) {
    if (!reply.trim()) return;
    setError(null);
    startTransition(async () => {
      const result = await addEssayFeedback(essayId, {
        versionNumber,
        body: reply,
        parentId,
      });
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      done();
      router.refresh();
    });
  }

  function handleResolve(id: string) {
    startTransition(async () => {
      const result = await resolveEssayFeedback(id);
      if (result.error) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  const renderItem = (f: EssayFeedbackRow) => (
    <CommentItem
      key={f.id}
      f={f}
      replies={repliesByParent.get(f.id) ?? []}
      readOnly={readOnly}
      isPending={isPending}
      handleResolve={handleResolve}
      handleReply={handleReply}
      revisionTasks={revisionTasks}
      canAssignRevisions={canAssignRevisions}
      surface={surface}
      onTaskEditorChange={setEditingFeedback}
      quoteLocated={locatedQuoteIds?.has(f.id)}
      onJumpToQuote={onJumpToQuote}
      active={activeId === f.id}
      ready={ready}
    />
  );

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-900">Feedback</h2>
          {openCount > 0 && <Badge variant="warning">{openCount} open</Badge>}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {error && <Alert>{error}</Alert>}

        {threads.length === 0 && (
          <p className="text-sm text-gray-500">No comments yet.</p>
        )}
        {open.length > 0 && (
          <ul className="space-y-3">{open.map(renderItem)}</ul>
        )}
        {resolved.length > 0 && (
          <details>
            <summary className="cursor-pointer text-xs text-gray-500">
              {resolved.length} resolved
            </summary>
            <ul className="mt-2 space-y-3 opacity-70">
              {resolved.map(renderItem)}
            </ul>
          </details>
        )}

        {!readOnly && (
          <div className="border-t border-gray-100 pt-3">
            {quote && (
              <blockquote className="mb-2 flex items-start justify-between gap-2 border-l-2 border-primary-300 bg-primary-50 px-2 py-1 text-xs italic text-gray-600">
                <span>“{truncate(quote.quotedText, 120)}”</span>
                <button
                  type="button"
                  onClick={() => setQuote(null)}
                  aria-label="Remove quote"
                  className="rounded p-0.5 text-gray-500 hover:text-gray-700"
                >
                  <XMarkIcon className="h-3.5 w-3.5" />
                </button>
              </blockquote>
            )}
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={2}
              placeholder="Add a comment…"
              aria-label="Feedback comment"
              disabled={!ready || isPending}
              maxLength={12000}
              className="block w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Button icon="messages"
                size="sm"
                onClick={handleAdd}
                loading={isPending}
                disabled={!ready || blocked || !body.trim()}
              >
                {draftNeedsSnapshot && saveSnapshot
                  ? "Save and comment"
                  : "Comment"}
              </Button>
              {getSelection && (
                <Button
                  size="sm"
                  variant="ghost"
                  type="button"
                  onClick={handleQuoteSelection}
                  disabled={!ready || blocked}
                >
                  Quote selection
                </Button>
              )}
            </div>
            {getSelection && !blocked && (
              <p className="mt-2 text-xs text-gray-500">
                To comment on a passage, select it in the draft, then choose
                Quote selection.
              </p>
            )}
            {draftNeedsSnapshot && saveSnapshot && (
              <p className="mt-1 text-xs text-gray-500">
                Posting saves your draft as a new version, so the comment
                points at the text you see now.
              </p>
            )}
            {blocked && (
              <p className="mt-2 text-xs text-warning-800">
                Save a draft version before adding or quoting feedback. Autosave
                keeps working text; Save Draft records the version a comment
                refers to.
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
