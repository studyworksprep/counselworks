/**
 * What an essay comment or review decision says to the person on the other
 * side of the essay. Pure: the job in `lib/queue/functions.ts` loads the rows
 * and decides who may be told; this module only writes the notice.
 *
 * Feedback stays between the student and the counseling team, so these
 * notices never go to parents.
 */
export const ESSAY_NOTICE_STATUSES = [
  "revision_requested",
  "approved",
  "final",
] as const;
export type EssayNoticeStatus = (typeof ESSAY_NOTICE_STATUSES)[number];

export function isEssayNoticeStatus(status: string): status is EssayNoticeStatus {
  return (ESSAY_NOTICE_STATUSES as readonly string[]).includes(status);
}

export type EssayActivity =
  | { kind: "comment"; feedbackId: string; isReply: boolean; text: string }
  | { kind: "status"; status: EssayNoticeStatus };

export interface EssayNotice {
  /** notifications.kind */
  kind: "essay_feedback" | "essay_status";
  title: string;
  body: string;
  href: string;
}

/** A student can open (and be told about) only essays shared with them. */
export function studentCanSeeEssay(visibilityScope: string): boolean {
  return ["student", "family", "firm"].includes(visibilityScope);
}

function preview(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > 140 ? `${flat.slice(0, 140)}…` : flat;
}

export function essayNotice(args: {
  activity: EssayActivity;
  /** Who is being told: decides the link and the wording. */
  recipient: "student" | "staff";
  essayId: string;
  essayTitle: string;
  actorName: string;
}): EssayNotice {
  const { activity, recipient, essayId, essayTitle, actorName } = args;
  const page = `${recipient === "student" ? "/student-essays" : "/essays"}/${essayId}`;
  if (activity.kind === "comment")
    return {
      kind: "essay_feedback",
      title: `${actorName} ${activity.isReply ? "replied on" : "commented on"} “${essayTitle}”`,
      body: preview(activity.text),
      href: `${page}#feedback-${activity.feedbackId}`,
    };
  const decision = {
    revision_requested: {
      title: `Changes requested on “${essayTitle}”`,
      body: `${actorName} asked for changes. Open the essay to read the feedback, revise, and submit again.`,
    },
    approved: {
      title: `“${essayTitle}” was approved`,
      body: `${actorName} approved this essay.`,
    },
    final: {
      title: `“${essayTitle}” is final`,
      body: `${actorName} marked this essay final. You can copy the final text from the essay page.`,
    },
  }[activity.status];
  return { kind: "essay_status", ...decision, href: page };
}
