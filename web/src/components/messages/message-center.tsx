"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AttachFileButton, AttachmentChips } from "@/components/messages/attachments";
import { MessageBody } from "@/components/messages/task-reference";
import type { OpenConversation } from "@/components/messages/use-conversation";
import { Alert } from "@/components/ui/alert";
import { TONE_TEXT } from "@/components/ui/area-tones";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { LinkButton } from "@/components/ui/link-button";
import { StatusChip } from "@/components/ui/status-chip";
import { useViewerTimezone } from "@/lib/hooks/use-viewer-timezone";
import {
  conversationPeople,
  conversationTitle,
  groupThread,
  isAttachmentCaption,
  listTime,
  matchesConversation,
  messagePreview,
  type ConversationRow,
} from "@/lib/messages/threads";
import { cn } from "@/lib/utils";

/** The portals show the search box once the list is longer than this. */
const SEARCH_ROWS = 8;

const rowId = (id: string) => `conversation-${id}`;

function PersonAvatar({ name, size }: { name: string; size?: "sm" | "md" }) {
  const [first = "", ...rest] = name.split(/[ ,]+/);
  return (
    <span aria-hidden="true">
      <Avatar firstName={first} lastName={rest[0] ?? ""} size={size} />
    </span>
  );
}

/**
 * Staff only: where the conversation shows. Not VISIBILITY_SHORT_LABELS: a
 * portal lists only the conversations its viewer takes part in, so a
 * family-scoped one is not automatically readable by the student.
 */
const AUDIENCE_LABELS: Record<string, string> = {
  staff: "Staff only",
  student: "Student portal",
  family: "Family portal",
};

function AudienceChip({ audience }: { audience: string }) {
  const staffOnly = audience === "staff";
  return (
    <StatusChip tone={staffOnly ? "neutral" : "active"} icon={staffOnly ? "lock" : "person"}>
      {AUDIENCE_LABELS[audience] ?? "Whole firm"}
    </StatusChip>
  );
}

function ConversationItem({
  row,
  unread,
  active,
  time,
  onOpen,
}: {
  row: ConversationRow;
  unread: number;
  active: boolean;
  time: string | null;
  onOpen: () => void;
}) {
  const title = conversationTitle(row);
  const people = conversationPeople(row);
  return (
    <li>
      <button
        type="button"
        id={rowId(row.id)}
        onClick={onOpen}
        className="thread-item"
        data-active={active}
        aria-current={active ? "true" : undefined}
      >
        <PersonAvatar name={title} />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className={cn("truncate text-sm text-ink-900", unread > 0 ? "font-bold" : "font-semibold")}>
              {title}
            </span>
            {time && (
              <span className={cn("shrink-0 text-xs", unread > 0 ? cn("font-semibold", TONE_TEXT.sky) : "text-gray-600")}>
                {time}
              </span>
            )}
          </span>
          {(people ?? row.about) && <span className="meta block truncate">{people ?? row.about}</span>}
          <span className="mt-0.5 flex items-center justify-between gap-2">
            <span className={cn("truncate text-sm", unread > 0 ? "font-medium text-gray-900" : "text-gray-600")}>
              {row.latest
                ? `${row.latest.isMine ? "You" : row.latest.senderName}: ${messagePreview(row.latest.body)}`
                : "No messages yet"}
            </span>
            {unread > 0 && (
              <span className="unread-count">
                {unread > 99 ? "99+" : unread}
                <span className="sr-only"> unread</span>
              </span>
            )}
          </span>
          {row.audience && (
            <span className="mt-1.5 flex">
              <AudienceChip audience={row.audience} />
            </span>
          )}
        </span>
      </button>
    </li>
  );
}

function Composer({
  conversationId,
  draft,
  onDraft,
  conversation,
}: {
  conversationId: string;
  draft: string;
  onDraft: (update: (prev: string) => string) => void;
  conversation: OpenConversation;
}) {
  const hintId = useId();
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function handleSend() {
    const text = draft;
    if (!text.trim() || sending) return;
    onDraft(() => "");
    setError(null);
    setSending(true);
    const failure = await conversation.send(text);
    setSending(false);
    if (failure) {
      setError(failure);
      // Give the words back, ahead of anything typed since.
      onDraft((prev) => (prev ? `${text}\n${prev}` : text));
    }
  }

  return (
    <div className="border-t border-gray-200 bg-canvas/60 p-3 sm:px-5">
      {error && <Alert className="mb-3">{error}</Alert>}
      <div className="flex items-end gap-2">
        <textarea
          value={draft}
          onChange={(e) => {
            const { value } = e.target;
            onDraft(() => value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void handleSend();
            }
          }}
          rows={1}
          aria-label="Message"
          aria-describedby={hintId}
          placeholder="Write a message..."
          className="control max-h-40 min-w-0 flex-1 resize-none [field-sizing:content]"
        />
        <AttachFileButton
          conversationId={conversationId}
          caption={draft}
          onSent={() => {
            setError(null);
            onDraft(() => "");
            void conversation.reload();
          }}
          onError={setError}
        />
        <Button icon="send" onClick={handleSend} loading={sending} disabled={!draft.trim()}>
          Send
        </Button>
      </div>
      <p id={hintId} className="mt-1.5 hidden text-xs text-gray-600 sm:block">
        Enter sends. Shift + Enter starts a new line. A file sends as soon as you pick it.
      </p>
    </div>
  );
}

function Thread({
  row,
  staff,
  conversation,
  timezone,
  draft,
  onDraft,
  onBack,
}: {
  row: ConversationRow | undefined;
  staff: boolean;
  conversation: OpenConversation;
  timezone: string;
  draft: string;
  onDraft: (update: (prev: string) => string) => void;
  onBack: () => void;
}) {
  const { activeId, detail, error, now } = conversation;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const count = detail?.messages.length ?? 0;

  // The row the person pressed is hidden on a phone, so focus follows them in.
  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true });
  }, [activeId]);

  // Newest message in view, without scrolling the page or, when polling finds
  // nothing new, pulling a reader back down.
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [activeId, count]);

  const days = useMemo(
    () => groupThread(detail?.messages ?? [], timezone, now),
    [detail, timezone, now]
  );

  if (!activeId) return null;

  // A conversation opened by link can sit outside the listed ones.
  const names = row ?? {
    subject: detail?.subject ?? null,
    people: (detail?.participants ?? []).filter((p) => p.id !== detail?.current_user_id).map((p) => p.name),
  };
  const title = row || detail ? conversationTitle(names) : "Conversation";
  const people = conversationPeople(names) ?? row?.about;

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-gray-200 px-3 py-3 sm:px-5">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to conversations"
          className="-mr-1 rounded-lg p-2 text-ink-800 hover:bg-gray-100 md:hidden"
        >
          <Icon name="back" />
        </button>
        <PersonAvatar name={title} />
        <div className="min-w-0 flex-1 basis-32">
          <h2 ref={headingRef} tabIndex={-1} className="truncate text-lg font-bold leading-snug outline-none">
            {title}
          </h2>
          {people && <p className="meta truncate">{people}</p>}
        </div>
        {staff && detail && (
          <div className="flex flex-wrap items-center gap-2">
            <AudienceChip audience={detail.visibility_scope} />
            {detail.subject_href && (
              <LinkButton
                href={detail.subject_href}
                size="sm"
                variant="outline"
                icon={detail.subject_href.startsWith("/families/") ? "families" : "students"}
              >
                {detail.subject_href.startsWith("/families/") ? "Open family" : "Open student"}
              </LinkButton>
            )}
          </div>
        )}
      </div>

      {error ? (
        <div className="flex-1 space-y-3 p-5">
          <Alert>{error}</Alert>
          <Button size="sm" variant="outline" icon="refresh" onClick={() => conversation.open(activeId)}>
            Try again
          </Button>
        </div>
      ) : !detail ? (
        <p role="status" className="pane-empty">Loading messages...</p>
      ) : (
        <>
          <div
            ref={logRef}
            role="log"
            aria-label={`Messages with ${title}`}
            tabIndex={0}
            className="min-h-0 flex-1 space-y-5 overflow-y-auto px-3 py-5 sm:px-5"
          >
            {days.map((day) => (
              <section key={day.day} aria-label={day.label} className="space-y-4">
                <p className="day-divider">{day.label}</p>
                {day.runs.map((run) => (
                  <div key={run.key} className={cn("flex items-end gap-2.5", run.isMine && "justify-end")}>
                    {!run.isMine && <PersonAvatar name={run.senderName} size="sm" />}
                    <div className={cn("flex min-w-0 max-w-[85%] flex-col gap-1 sm:max-w-[75%]", run.isMine ? "items-end" : "items-start")}>
                      <p className="px-1 text-xs text-gray-600">
                        <span className="font-semibold text-gray-900">{run.isMine ? "You" : run.senderName}</span>{" "}
                        {run.time}
                      </p>
                      {run.messages.map((message) => (
                        <div key={message.id} className="bubble" data-mine={message.is_mine}>
                          {!isAttachmentCaption(message) && <MessageBody body={message.body} />}
                          <AttachmentChips attachments={message.attachments} mine={message.is_mine} />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </section>
            ))}
            {count === 0 && <p className="text-center text-sm text-gray-600">No messages yet</p>}
          </div>
          <Composer
            key={activeId}
            conversationId={activeId}
            draft={draft}
            onDraft={onDraft}
            conversation={conversation}
          />
        </>
      )}
    </>
  );
}

/**
 * The Messages page body in all three shells: the conversation list beside
 * the open conversation, one at a time on a phone.
 */
export function MessageCenter({
  rows,
  conversation,
  timezone,
  staff = false,
  footnote,
  empty,
}: {
  rows: ConversationRow[];
  conversation: OpenConversation;
  /** The firm's zone, until the browser's own is known. */
  timezone: string;
  /** The counselor inbox: always searchable, and shows who can read each conversation. */
  staff?: boolean;
  footnote?: string;
  empty: { title: string; description: string; actionLabel: string; onAction: () => void };
}) {
  const { activeId, seen, now, open, close } = conversation;
  const zone = useViewerTimezone(timezone);
  const [search, setSearch] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  // Kept per conversation, so words meant for one are never sent to another.
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const unreadOf = (row: ConversationRow) =>
    row.latest && seen[row.id] === row.latest.sentAt ? 0 : row.unreadCount;
  const unreadRows = rows.filter((row) => unreadOf(row) > 0).length;
  const shown = rows.filter(
    // The open conversation stays listed after reading it clears its badge.
    (row) => matchesConversation(row, search) && (!unreadOnly || unreadOf(row) > 0 || row.id === activeId)
  );

  if (rows.length === 0 && !activeId) {
    return (
      <section className="surface px-5">
        <EmptyState icon={<Icon name="messages" className="h-6 w-6" />} {...empty} />
      </section>
    );
  }

  function back() {
    const id = activeId;
    close();
    if (id) requestAnimationFrame(() => document.getElementById(rowId(id))?.focus());
  }

  return (
    <section className="surface flex h-[calc(100dvh-20.5rem)] min-h-[26rem] overflow-hidden md:h-[calc(100dvh-18rem)] lg:h-[calc(100dvh-11.5rem)]">
      <div
        className={cn(
          "w-full shrink-0 flex-col border-gray-200 md:flex md:w-80 md:border-r xl:w-96",
          activeId ? "hidden" : "flex"
        )}
      >
        <div className="space-y-3 border-b border-gray-200 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2>Conversations</h2>
            <div className="pill-tabs" role="group" aria-label="Show">
              <button type="button" className="pill-tab" aria-pressed={!unreadOnly} onClick={() => setUnreadOnly(false)}>
                All
              </button>
              <button type="button" className="pill-tab" aria-pressed={unreadOnly} onClick={() => setUnreadOnly(true)}>
                Unread{unreadRows > 0 && ` ${unreadRows}`}
              </button>
            </div>
          </div>
          {(staff || rows.length > SEARCH_ROWS) && (
            <input
              type="search"
              aria-label="Search conversations"
              placeholder="Search by name or latest message"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="field"
            />
          )}
        </div>
        {shown.length > 0 ? (
          <ul className="min-h-0 flex-1 overflow-y-auto">
            {shown.map((row) => (
              <ConversationItem
                key={row.id}
                row={row}
                unread={unreadOf(row)}
                active={row.id === activeId}
                time={row.latest && listTime(row.latest.sentAt, zone, now)}
                onOpen={() => void open(row.id)}
              />
            ))}
            {footnote && <li className="px-4 py-3 text-center text-xs text-gray-600">{footnote}</li>}
          </ul>
        ) : (
          <p className="pane-empty">
            {search.trim() ? "No conversations match your search." : "You're all caught up."}
          </p>
        )}
      </div>

      <div className={cn("min-w-0 flex-1 flex-col md:flex", activeId ? "flex" : "hidden")}>
        {activeId ? (
          <Thread
            row={rows.find((row) => row.id === activeId)}
            staff={staff}
            conversation={conversation}
            timezone={zone}
            draft={drafts[activeId] ?? ""}
            onDraft={(update) =>
              setDrafts((prev) => ({ ...prev, [activeId]: update(prev[activeId] ?? "") }))
            }
            onBack={back}
          />
        ) : (
          <div className="flex flex-1 items-center justify-center p-6">
            <EmptyState
              icon={<Icon name="messages" className="h-6 w-6" />}
              title="Pick a conversation"
              description="Choose one from the list to read it and reply."
            />
          </div>
        )}
      </div>
    </section>
  );
}
