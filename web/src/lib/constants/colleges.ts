/**
 * College-list enums (student_colleges.category and .status) — one spelling
 * for the writers and every label map (CLAUDE.md rule 4). The staff list, both
 * portal list pages, the print view, and the add action each kept a copy.
 */
import type { StatusTone } from "./tones";

export const COLLEGE_LIST_CATEGORIES = [
  { value: "safety", label: "Safety" },
  { value: "likely", label: "Likely" },
  { value: "target", label: "Target" },
  { value: "reach", label: "Reach" },
  { value: "far_reach", label: "Far Reach" },
] as const;

export const COLLEGE_LIST_CATEGORY_VALUES = new Set<string>(
  COLLEGE_LIST_CATEGORIES.map((c) => c.value)
);

// Display only. Staff cannot assign "unclassified" as a category.
export const COLLEGE_BALANCE_CATEGORIES = [
  ...COLLEGE_LIST_CATEGORIES,
  { value: "unclassified", label: "Unclassified" },
] as const;

export const COLLEGE_LIST_CATEGORY_LABELS: Record<string, string> =
  Object.fromEntries(COLLEGE_BALANCE_CATEGORIES.map((c) => [c.value, c.label]));

/** Values the staff list may set. New rows start at "researching". */
export const COLLEGE_LIST_STATUSES = [
  { value: "researching", label: "Researching" },
  { value: "considering", label: "Considering" },
  { value: "applying", label: "Applying" },
  { value: "applied", label: "Applied" },
  { value: "removed", label: "Removed" },
] as const;

export const COLLEGE_LIST_STATUS_LABELS: Record<string, string> =
  Object.fromEntries(COLLEGE_LIST_STATUSES.map((s) => [s.value, s.label]));

/**
 * Scorecard discrepancy review states (college_discrepancy_flags.status).
 * Flags start "pending" (column default); approve/reject in
 * lib/actions/college-discrepancies.ts close the flag.
 */
export const DISCREPANCY_FLAG_STATUSES = [
  { value: "pending", label: "Pending", tone: "attention" },
  { value: "approved", label: "Approved", tone: "done" },
  { value: "rejected", label: "Rejected", tone: "muted" },
] as const satisfies readonly { value: string; label: string; tone: StatusTone }[];

export const DISCREPANCY_FLAG_STATUS_LABELS: Record<string, string> =
  Object.fromEntries(DISCREPANCY_FLAG_STATUSES.map((s) => [s.value, s.label]));

export const DISCREPANCY_FLAG_STATUS_TONES: Record<string, StatusTone> =
  Object.fromEntries(DISCREPANCY_FLAG_STATUSES.map((s) => [s.value, s.tone]));

/**
 * Student college suggestions (student_college_suggestions.status, migration
 * 00075). A student suggests ("pending") or withdraws; a counselor adds the
 * college to the list ("added") or declines it.
 */
export const COLLEGE_SUGGESTION_STATUSES = [
  { value: "pending", label: "Waiting for your counselor", staffLabel: "Waiting for review", tone: "attention" },
  { value: "added", label: "Added to your list", staffLabel: "Added to the list", tone: "done" },
  { value: "declined", label: "Not added", staffLabel: "Declined", tone: "muted" },
  { value: "withdrawn", label: "Withdrawn", staffLabel: "Withdrawn by the student", tone: "muted" },
] as const satisfies readonly { value: string; label: string; staffLabel: string; tone: StatusTone }[];

export type CollegeSuggestionStatus = (typeof COLLEGE_SUGGESTION_STATUSES)[number]["value"];

export const COLLEGE_SUGGESTION_STATUS_LABELS: Record<string, string> =
  Object.fromEntries(COLLEGE_SUGGESTION_STATUSES.map((s) => [s.value, s.label]));

export const COLLEGE_SUGGESTION_STAFF_LABELS: Record<string, string> =
  Object.fromEntries(COLLEGE_SUGGESTION_STATUSES.map((s) => [s.value, s.staffLabel]));

export const COLLEGE_SUGGESTION_STATUS_TONES: Record<string, StatusTone> =
  Object.fromEntries(COLLEGE_SUGGESTION_STATUSES.map((s) => [s.value, s.tone]));
