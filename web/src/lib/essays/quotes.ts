/**
 * Where quoted feedback sits in the text the writer is looking at now.
 *
 * A comment records the passage it quoted and where that passage sat in the
 * saved version it was written against. The working draft has usually moved
 * on, so a quote is placed at its recorded position only while the text there
 * still matches, and otherwise at the first place the same words appear. A
 * passage that has been rewritten is reported as missing rather than guessed.
 */
export interface QuotedComment {
  id: string;
  quoted_text: string | null;
  anchor_start: number | null;
  anchor_end: number | null;
}

export interface QuoteRange {
  id: string;
  start: number;
  end: number;
}

export function locateQuote(
  body: string,
  comment: QuotedComment,
): QuoteRange | null {
  const quote = comment.quoted_text;
  if (!quote) return null;
  const { anchor_start: start, anchor_end: end } = comment;
  if (start != null && end != null && body.slice(start, end) === quote)
    return { id: comment.id, start, end };
  const found = body.indexOf(quote);
  return found < 0
    ? null
    : { id: comment.id, start: found, end: found + quote.length };
}

/** Every locatable quote, keyed by comment id. */
export function locateQuotes(
  body: string,
  comments: QuotedComment[],
): Map<string, QuoteRange> {
  const located = new Map<string, QuoteRange>();
  for (const comment of comments) {
    const range = locateQuote(body, comment);
    if (range) located.set(comment.id, range);
  }
  return located;
}

export interface QuoteSegment {
  text: string;
  /** The comment whose quote this segment shows; absent for plain text. */
  id?: string;
  start: number;
  end: number;
}

/**
 * Split the text into plain and quoted runs for display. Highlights never
 * overlap: where two quotes share text, the one that starts first (then the
 * longer one) is drawn and the other is still reachable through
 * `segmentForRange`.
 */
export function quoteSegments(
  body: string,
  ranges: Iterable<QuoteRange>,
): QuoteSegment[] {
  const ordered = [...ranges].sort(
    (a, b) => a.start - b.start || b.end - a.end,
  );
  const segments: QuoteSegment[] = [];
  let cursor = 0;
  for (const range of ordered) {
    if (range.start < cursor || range.end <= range.start) continue;
    if (range.start > cursor)
      segments.push({
        text: body.slice(cursor, range.start),
        start: cursor,
        end: range.start,
      });
    segments.push({
      text: body.slice(range.start, range.end),
      id: range.id,
      start: range.start,
      end: range.end,
    });
    cursor = range.end;
  }
  if (cursor < body.length)
    segments.push({ text: body.slice(cursor), start: cursor, end: body.length });
  return segments;
}

/** The drawn highlight that covers the start of a range, if any. */
export function segmentForRange(
  segments: QuoteSegment[],
  range: QuoteRange,
): QuoteSegment | null {
  return (
    segments.find(
      (segment) =>
        segment.id != null &&
        segment.start <= range.start &&
        range.start < segment.end,
    ) ?? null
  );
}

/** The comment whose drawn highlight contains a caret position, if any. */
export function quoteAtPosition(
  segments: QuoteSegment[],
  position: number,
): string | null {
  return (
    segments.find(
      (segment) =>
        segment.id != null &&
        segment.start <= position &&
        position <= segment.end,
    )?.id ?? null
  );
}
