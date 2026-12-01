import { differenceInCalendarDays, format, parseISO } from "date-fns";
import { dateOnly, offsetDate } from "../tasks/due-date";
import {
  AWAITING_DECISION_STAGE_VALUES,
  DECISION_RESULTS,
  DECISION_VALUES,
  OPEN_STAGE_VALUES,
} from "../constants/applications";

/**
 * The counselor Applications page (season board and deadline timeline).
 * Pure helpers so both views, the overview, and the deadline filter agree
 * on what "past deadline" and "due soon" mean. Deadlines are all-day values
 * stored at UTC midnight, so every comparison uses the calendar date against
 * the firm's today (as on the caseload), never the instant.
 */

export interface SeasonApplication {
  id: string;
  stage: string;
  application_type: string;
  deadline_at: string | null;
  /** The firm's calendar day the application was submitted. */
  submitted_on: string | null;
  decision_result: string | null;
  /** All-day value at UTC midnight, like deadline_at. */
  decision_at: string | null;
  checklist_done: number;
  checklist_total: number;
  /** Label of the first unchecked requirement, or null when none is left. */
  checklist_next: string | null;
  student_id: string;
  student_name: string;
  college_id: string;
  college_name: string;
}

/** Within this many days an open deadline reads as urgent (amber). */
export const URGENT_DAYS = 7;
/** The overview's "Due within 30 days" tile and the `due=soon` filter. */
export const DUE_SOON_DAYS = 30;

export const DUE_FILTERS = [
  { value: "soon", label: `Due within ${DUE_SOON_DAYS} days` },
  { value: "overdue", label: "Past deadline (open)" },
] as const;

/** The timeline's waiting and decision groups show this many rows until expanded. */
export const COLLAPSED_ROWS = 5;
/**
 * Each board lane shows this many cards until expanded. A counselor's full
 * caseload is often 150+ applications, nearly all not started early in the
 * season; uncapped, that one lane ran tens of thousands of pixels tall.
 */
export const LANE_CARDS = 8;
/**
 * Whether a list collapses to `limit` rows. One only two rows longer shows
 * in full rather than hiding one or two behind a button.
 */
export function collapses(count: number, limit: number = COLLAPSED_ROWS): boolean {
  return count > limit + 2;
}

/** The page's two layouts; the board is the default (no `view` param). */
export const APPLICATION_VIEWS = [
  { value: "board", label: "Board" },
  { value: "timeline", label: "Timeline" },
] as const;
export type ApplicationView = (typeof APPLICATION_VIEWS)[number]["value"];

export function parseApplicationView(value: string | null | undefined): ApplicationView {
  return value === "timeline" ? "timeline" : "board";
}

/** The calendar date (YYYY-MM-DD) of an all-day timestamp column. */
export function calendarDay(value: string | null | undefined): string | null {
  if (!value) return null;
  const day = value.slice(0, 10);
  return dateOnly.safeParse(day).success ? day : null;
}

export type DeadlineKind = "past" | "today" | "soon" | "later";

export interface DeadlineStatus {
  kind: DeadlineKind;
  /** Calendar days from today to the deadline; negative once it has passed. */
  days: number;
  date: string;
}

export function deadlineStatus(
  deadlineAt: string | null,
  today: string
): DeadlineStatus | null {
  const date = calendarDay(deadlineAt);
  if (!date || !dateOnly.safeParse(today).success) return null;
  const days = differenceInCalendarDays(parseISO(date), parseISO(today));
  const kind: DeadlineKind =
    days < 0 ? "past" : days === 0 ? "today" : days <= URGENT_DAYS ? "soon" : "later";
  return { kind, days, date };
}

export function describeDeadline(status: DeadlineStatus): string {
  switch (status.kind) {
    case "past": {
      const late = -status.days;
      return `${late} day${late === 1 ? "" : "s"} past deadline`;
    }
    case "today":
      return "Due today";
    case "soon":
      return status.days === 1 ? "Due tomorrow" : `Due in ${status.days} days`;
    case "later":
      return `Due ${format(parseISO(status.date), "MMM d")} · in ${status.days} days`;
  }
}

/** The relative half of a deadline, for rows that already show the date. */
export function relativeDeadline(status: DeadlineStatus): string {
  switch (status.kind) {
    case "past":
      return describeDeadline(status);
    case "today":
      return "due today";
    case "soon":
    case "later":
      return status.days === 1 ? "due tomorrow" : `in ${status.days} days`;
  }
}

/**
 * The deadline filter (`due` param). Only open applications have a live
 * deadline: a submitted application is never "past deadline".
 */
export function matchesDueFilter(
  app: Pick<SeasonApplication, "stage" | "deadline_at">,
  due: string | null | undefined,
  today: string
): boolean {
  if (due !== "soon" && due !== "overdue") return true;
  if (!OPEN_STAGE_VALUES.has(app.stage)) return false;
  const status = deadlineStatus(app.deadline_at, today);
  if (!status) return false;
  return due === "overdue"
    ? status.kind === "past"
    : status.days >= 0 && status.days <= DUE_SOON_DAYS;
}

function byDeadline(a: SeasonApplication, b: SeasonApplication) {
  return (calendarDay(a.deadline_at) ?? "9999").localeCompare(
    calendarDay(b.deadline_at) ?? "9999"
  );
}

/** Newest first, undated last. */
function byNewest(field: "submitted_on" | "decision_at") {
  return (a: SeasonApplication, b: SeasonApplication) =>
    (b[field] ?? "").localeCompare(a[field] ?? "");
}

export interface SeasonSummary {
  /** Every application except withdrawn ones. */
  active: number;
  students: number;
  toSubmit: number;
  awaiting: number;
  decided: number;
  withdrawn: number;
  pastDeadline: SeasonApplication[];
  dueSoon: SeasonApplication[];
}

export function seasonSummary(apps: SeasonApplication[], today: string): SeasonSummary {
  const active = apps.filter((a) => a.stage !== "withdrawn");
  return {
    active: active.length,
    students: new Set(active.map((a) => a.student_id)).size,
    toSubmit: active.filter((a) => OPEN_STAGE_VALUES.has(a.stage)).length,
    awaiting: active.filter((a) => AWAITING_DECISION_STAGE_VALUES.has(a.stage)).length,
    decided: active.filter((a) => a.stage === "decision_received").length,
    withdrawn: apps.length - active.length,
    pastDeadline: apps.filter((a) => matchesDueFilter(a, "overdue", today)).sort(byDeadline),
    dueSoon: apps.filter((a) => matchesDueFilter(a, "soon", today)).sort(byDeadline),
  };
}

export type DeadlineGroupKind = "past" | "week" | "month" | "undated";

export interface DeadlineGroup {
  /** Stable key and anchor id. */
  id: string;
  kind: DeadlineGroupKind;
  /** Short name for a board lane heading ("December"). */
  label: string;
  /** Full name for a timeline section ("Due in December"). */
  title: string;
  description: string | null;
  apps: SeasonApplication[];
}

/**
 * Open applications by when they are due: past deadline, this week (today
 * and the six days after), then month by month, then undated, soonest
 * first within each. Empty groups are left out. The timeline's open
 * sections and the board's not-started and in-progress lanes share it.
 */
export function deadlineGroups(apps: SeasonApplication[], today: string): DeadlineGroup[] {
  const past: SeasonApplication[] = [];
  const week: SeasonApplication[] = [];
  const undated: SeasonApplication[] = [];
  const months = new Map<string, SeasonApplication[]>();
  for (const app of [...apps].sort(byDeadline)) {
    const status = deadlineStatus(app.deadline_at, today);
    if (!status) undated.push(app);
    else if (status.kind === "past") past.push(app);
    else if (status.days < 7) week.push(app);
    else {
      const month = status.date.slice(0, 7);
      months.set(month, [...(months.get(month) ?? []), app]);
    }
  }

  const todayYear = today.slice(0, 4);
  const groups: DeadlineGroup[] = [
    {
      id: "past",
      kind: "past",
      label: "Past deadline",
      title: "Past deadline",
      description: "Still open after the deadline",
      apps: past,
    },
    {
      id: "week",
      kind: "week",
      label: "This week",
      title: "Due this week",
      description: `${format(parseISO(today), "MMM d")} – ${format(parseISO(offsetDate(today, 6)), "MMM d")}`,
      apps: week,
    },
    // Sorted input, so the months arrive in calendar order.
    ...[...months.entries()].map(([month, monthApps]) => {
      const label = format(
        parseISO(`${month}-01`),
        month.startsWith(todayYear) ? "MMMM" : "MMMM yyyy"
      );
      return {
        id: `month-${month}`,
        kind: "month" as const,
        label,
        title: `Due in ${label}`,
        description: null,
        apps: monthApps,
      };
    }),
    {
      id: "undated",
      kind: "undated",
      label: "No deadline",
      title: "No deadline set",
      description: "Add a deadline on the application to place it on the timeline",
      apps: undated,
    },
  ];
  return groups.filter((g) => g.apps.length > 0);
}

export type TimelineGroupKind = DeadlineGroupKind | "waiting" | "decided";

export interface TimelineGroup {
  /** Stable key and anchor id. */
  id: string;
  kind: TimelineGroupKind;
  title: string;
  description: string | null;
  apps: SeasonApplication[];
}

/**
 * The deadline timeline: open applications by when they are due (see
 * `deadlineGroups`), followed by the ones waiting on colleges and the
 * decisions. Empty groups are left out. Withdrawn applications are not
 * part of the timeline.
 */
export function timelineGroups(apps: SeasonApplication[], today: string): TimelineGroup[] {
  const groups: TimelineGroup[] = [
    ...deadlineGroups(
      apps.filter((a) => OPEN_STAGE_VALUES.has(a.stage)),
      today
    ),
    {
      id: "waiting",
      kind: "waiting",
      title: "Waiting on colleges",
      description: "Submitted or under review · newest submission first",
      apps: apps
        .filter((a) => AWAITING_DECISION_STAGE_VALUES.has(a.stage))
        .sort(byNewest("submitted_on")),
    },
    {
      id: "decided",
      kind: "decided",
      title: "Decisions",
      description: "Newest decision first",
      apps: apps.filter((a) => a.stage === "decision_received").sort(byNewest("decision_at")),
    },
  ];
  return groups.filter((g) => g.apps.length > 0);
}

/**
 * The decision lane, grouped by result in the shared enum's order, newest
 * decision first. A decision-stage application without a recognized result
 * (legacy rows) still shows, under its own heading.
 */
export function decisionGroups(apps: SeasonApplication[]) {
  const decided = apps
    .filter((a) => a.stage === "decision_received")
    .sort(byNewest("decision_at"));
  const groups: { value: string; label: string; apps: SeasonApplication[] }[] =
    DECISION_RESULTS.map((r) => ({
      value: r.value as string,
      label: r.label as string,
      apps: decided.filter((a) => a.decision_result === r.value),
    }));
  groups.push({
    value: "unrecorded",
    label: "Result not recorded",
    apps: decided.filter((a) => !a.decision_result || !DECISION_VALUES.has(a.decision_result)),
  });
  return groups.filter((g) => g.apps.length > 0);
}

export interface LaneGroup {
  id: string;
  /** Heading above the group's cards; null for a lane shown as one list. */
  label: string | null;
  apps: SeasonApplication[];
}

/**
 * How a board lane groups its cards: the open lanes by deadline, so the
 * soonest work leads; the decision lane by result; the lanes waiting on
 * colleges as one list.
 */
export function laneGroups(stage: string, apps: SeasonApplication[], today: string): LaneGroup[] {
  if (OPEN_STAGE_VALUES.has(stage)) {
    return deadlineGroups(apps, today).map((g) => ({ id: g.id, label: g.label, apps: g.apps }));
  }
  if (stage === "decision_received") {
    return decisionGroups(apps).map((g) => ({ id: g.value, label: g.label, apps: g.apps }));
  }
  return apps.length > 0 ? [{ id: stage, label: null, apps }] : [];
}

/**
 * A collapsed lane's cards: the first `limit` across its groups in order,
 * with how many each group hides (its heading still counts them all).
 */
export function limitGroups(
  groups: LaneGroup[],
  limit: number
): (LaneGroup & { shown: SeasonApplication[]; hidden: number })[] {
  let room = limit;
  return groups.map((group) => {
    const shown = group.apps.slice(0, Math.max(0, room));
    room -= shown.length;
    return { ...group, shown, hidden: group.apps.length - shown.length };
  });
}

/** "Maya Chen" → "MC"; first and last word, for the small student disc. */
export function nameInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const first = words[0].charAt(0);
  const last = words.length > 1 ? words[words.length - 1].charAt(0) : "";
  return `${first}${last}`.toUpperCase();
}
