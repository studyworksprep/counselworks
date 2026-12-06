"use client";

import {
  forwardRef,
  useImperativeHandle,
  useMemo,
  useRef,
} from "react";
import { cn } from "@/lib/utils";
import {
  quoteAtPosition,
  quoteSegments,
  segmentForRange,
  type QuoteRange,
} from "@/lib/essays/quotes";

export interface EssayDraftFieldHandle {
  /** Scroll a quoted passage into view and select it. */
  jumpTo: (range: QuoteRange) => void;
  /** The writer's current selection, for quoting in a comment. */
  getSelection: () => { start: number; end: number } | null;
}

// The writing layer and the highlight layer must wrap identically, so both
// take exactly these metrics. 16px text also keeps phone browsers from zooming
// the page when the field takes focus.
const TEXT =
  "whitespace-pre-wrap break-words px-5 py-4 font-sans text-base leading-7 tracking-normal";

/**
 * The essay writing surface. It grows with the essay instead of scrolling
 * inside a fixed box, and shows where open comments quote the text. Editing
 * uses a plain textarea laid over a mirror of the same text: the mirror sets
 * the height and paints the quote highlights, the textarea holds the words.
 * Read-only essays render the same text and highlights without the textarea.
 */
export const EssayDraftField = forwardRef<
  EssayDraftFieldHandle,
  {
    value: string;
    onChange?: (value: string) => void;
    readOnly?: boolean;
    disabled?: boolean;
    /** Located quotes of open comments (lib/essays/quotes). */
    quotes: Map<string, QuoteRange>;
    /** The comment currently in focus; its highlight is emphasized. */
    activeQuoteId?: string | null;
    /** The caret or a click landed on (or left) a quoted passage. */
    onQuoteFocus?: (id: string | null) => void;
  }
>(function EssayDraftField(
  { value, onChange, readOnly = false, disabled, quotes, activeQuoteId, onQuoteFocus },
  ref,
) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mirrorRef = useRef<HTMLDivElement>(null);
  const segments = useMemo(
    () => quoteSegments(value, quotes.values()),
    [value, quotes],
  );

  useImperativeHandle(
    ref,
    () => ({
      jumpTo(range) {
        const segment = segmentForRange(segments, range);
        const mark = segment
          ? mirrorRef.current?.querySelector<HTMLElement>(
              `[data-quote-start="${segment.start}"]`,
            )
          : null;
        const calm = window.matchMedia(
          "(prefers-reduced-motion: reduce)",
        ).matches;
        (mark ?? mirrorRef.current)?.scrollIntoView({
          block: "center",
          behavior: calm ? "auto" : "smooth",
        });
        const textarea = textareaRef.current;
        if (textarea && !textarea.disabled) {
          textarea.focus({ preventScroll: true });
          textarea.setSelectionRange(range.start, range.end);
        }
      },
      getSelection() {
        const textarea = textareaRef.current;
        if (!textarea || textarea.selectionStart === textarea.selectionEnd)
          return null;
        return { start: textarea.selectionStart, end: textarea.selectionEnd };
      },
    }),
    [segments],
  );

  function reportCaret() {
    const textarea = textareaRef.current;
    if (!textarea || !onQuoteFocus) return;
    onQuoteFocus(quoteAtPosition(segments, textarea.selectionStart));
  }

  return (
    <div className="relative">
      <div
        ref={mirrorRef}
        aria-hidden={readOnly ? undefined : true}
        className={cn(
          TEXT,
          readOnly ? "text-gray-900" : "min-h-[26rem] text-transparent",
        )}
      >
        {segments.map((segment) =>
          segment.id ? (
            <mark
              key={segment.start}
              data-quote-start={segment.start}
              onClick={
                readOnly && onQuoteFocus
                  ? () => onQuoteFocus(segment.id!)
                  : undefined
              }
              className={cn(
                "rounded-sm text-inherit",
                readOnly && onQuoteFocus && "cursor-pointer",
                segment.id === activeQuoteId
                  ? "bg-warning-200 ring-2 ring-warning-500"
                  : "bg-warning-100",
              )}
            >
              {segment.text}
            </mark>
          ) : (
            segment.text
          ),
        )}
        {readOnly
          ? !value && <span className="text-gray-500">(empty)</span>
          : // A trailing line break has no height of its own; this keeps the
            // mirror as tall as the textarea's last empty line.
            "\n"}
      </div>
      {!readOnly && (
        <textarea
          ref={textareaRef}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange?.(event.target.value)}
          onSelect={reportCaret}
          placeholder="Start writing..."
          aria-label="Essay draft"
          className={cn(
            TEXT,
            "absolute inset-0 block h-full w-full resize-none overflow-hidden rounded-t-xl border-0 bg-transparent text-gray-900 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-primary-500 disabled:cursor-wait",
          )}
        />
      )}
    </div>
  );
});
