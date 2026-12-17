import type { IconName } from "./icon";

/**
 * Area colors (theme refresh, Dec 2026). Every part of the product has one
 * color, and that color follows it everywhere: the sidebar tile, the page
 * header, the phone tab, and any stat card or shortcut that leads there.
 * The mapping is by area icon, so it is the same for counselors, students
 * and parents: essays are rose in all three portals.
 *
 * "indigo" draws with the primary scale, so a firm's white-label color
 * (components/brand/firm-theme.tsx) carries through.
 */
export type AreaTone =
  | "indigo"
  | "sky"
  | "violet"
  | "rose"
  | "amber"
  | "teal"
  | "emerald"
  | "slate";

const AREA_TONES: Partial<Record<IconName, AreaTone>> = {
  // Home
  dashboard: "indigo",
  reports: "indigo",
  // People
  students: "teal",
  families: "teal",
  proposals: "teal",
  caseload: "teal",
  profile: "teal",
  assign: "teal",
  // Colleges and applications
  colleges: "violet",
  applications: "violet",
  readiness: "violet",
  finalReview: "violet",
  followThrough: "violet",
  decisions: "violet",
  search: "violet", // college search (student Explore colleges)
  // Writing and the student's story
  essays: "rose",
  essayPlanning: "rose",
  interview: "rose",
  // Planned work
  tasks: "amber",
  workflows: "amber",
  due: "amber",
  // Staying in touch
  messages: "sky",
  documents: "sky",
  calendar: "sky",
  schedule: "sky",
  // Money
  billing: "emerald",
  // Setup
  settings: "slate",
  firm: "slate",
  catalog: "slate",
};

export function areaTone(icon: IconName | null | undefined): AreaTone {
  return (icon && AREA_TONES[icon]) || "indigo";
}

/** Icon tiles: a tinted rounded square. Icon stays 4.5:1 or better on it. */
export const TONE_TILE: Record<AreaTone, string> = {
  indigo: "bg-primary-100 text-primary-700 ring-primary-200",
  sky: "bg-sky-100 text-sky-700 ring-sky-200",
  violet: "bg-violet-100 text-violet-700 ring-violet-200",
  rose: "bg-rose-100 text-rose-700 ring-rose-200",
  amber: "bg-amber-100 text-amber-800 ring-amber-200",
  teal: "bg-teal-100 text-teal-700 ring-teal-200",
  emerald: "bg-emerald-100 text-emerald-700 ring-emerald-200",
  slate: "bg-slate-100 text-slate-700 ring-slate-200",
};

/** Small colored text on white or canvas (eyebrows, counts): 4.5:1 or better. */
export const TONE_TEXT: Record<AreaTone, string> = {
  indigo: "text-primary-700",
  sky: "text-sky-700",
  violet: "text-violet-700",
  rose: "text-rose-700",
  amber: "text-amber-800",
  teal: "text-teal-700",
  emerald: "text-emerald-700",
  slate: "text-slate-600",
};

/** Tinted cards (stat cards, shortcuts): wash, hairline and a colored top edge. */
export const TONE_PANEL: Record<AreaTone, string> = {
  indigo: "bg-primary-50 border-primary-200 border-t-primary-600",
  sky: "bg-sky-50 border-sky-200 border-t-sky-600",
  violet: "bg-violet-50 border-violet-200 border-t-violet-600",
  rose: "bg-rose-50 border-rose-200 border-t-rose-600",
  amber: "bg-amber-50 border-amber-200 border-t-amber-500",
  teal: "bg-teal-50 border-teal-200 border-t-teal-600",
  emerald: "bg-emerald-50 border-emerald-200 border-t-emerald-600",
  slate: "bg-slate-50 border-slate-200 border-t-slate-500",
};

/** The current sidebar row and phone tab. */
export const TONE_ACTIVE: Record<AreaTone, string> = {
  indigo: "bg-primary-50 text-primary-900",
  sky: "bg-sky-50 text-sky-900",
  violet: "bg-violet-50 text-violet-900",
  rose: "bg-rose-50 text-rose-900",
  amber: "bg-amber-50 text-amber-900",
  teal: "bg-teal-50 text-teal-900",
  emerald: "bg-emerald-50 text-emerald-900",
  slate: "bg-slate-100 text-slate-900",
};

/** Solid fills: progress bars and the active-row marker. */
export const TONE_BAR: Record<AreaTone, string> = {
  indigo: "bg-primary-600",
  sky: "bg-sky-600",
  violet: "bg-violet-600",
  rose: "bg-rose-600",
  amber: "bg-amber-500",
  teal: "bg-teal-600",
  emerald: "bg-emerald-600",
  slate: "bg-slate-500",
};

/** The unfilled part of a meter or ring, behind a TONE_BAR / TONE_STROKE fill. */
export const TONE_TRACK: Record<AreaTone, string> = {
  indigo: "bg-primary-100",
  sky: "bg-sky-100",
  violet: "bg-violet-100",
  rose: "bg-rose-100",
  amber: "bg-amber-100",
  teal: "bg-teal-100",
  emerald: "bg-emerald-100",
  slate: "bg-slate-200",
};

/** SVG strokes (progress rings), matching TONE_BAR. */
export const TONE_STROKE: Record<AreaTone, string> = {
  indigo: "stroke-primary-600",
  sky: "stroke-sky-600",
  violet: "stroke-violet-600",
  rose: "stroke-rose-600",
  amber: "stroke-amber-500",
  teal: "stroke-teal-600",
  emerald: "stroke-emerald-600",
  slate: "stroke-slate-500",
};

/** The colored top edge of an `accent-card` (a white card, unlike TONE_PANEL). */
export const TONE_EDGE: Record<AreaTone, string> = {
  indigo: "border-t-primary-600",
  sky: "border-t-sky-600",
  violet: "border-t-violet-600",
  rose: "border-t-rose-600",
  amber: "border-t-amber-500",
  teal: "border-t-teal-600",
  emerald: "border-t-emerald-600",
  slate: "border-t-slate-500",
};

/** A solid badge with white content (a finished step): 4.5:1 or better. */
export const TONE_SOLID: Record<AreaTone, string> = {
  indigo: "bg-primary-600 text-white",
  sky: "bg-sky-700 text-white",
  violet: "bg-violet-600 text-white",
  rose: "bg-rose-600 text-white",
  amber: "bg-amber-700 text-white",
  teal: "bg-teal-700 text-white",
  emerald: "bg-emerald-700 text-white",
  slate: "bg-slate-600 text-white",
};

const AVATAR_TONES: AreaTone[] = ["indigo", "teal", "violet", "rose", "amber", "sky", "emerald"];

/** A stable color for a person, picked from their name, so avatars vary. */
export function personTone(name: string): AreaTone {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}
