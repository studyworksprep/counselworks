import type { SupabaseClient } from "@supabase/supabase-js";
import { AuthorizationError, requireStudentAccess, type ActorContext } from "./authorize";
import { isFirmWideRole, isStaffRole } from "./resolve";

export function canPolishMeetingSummary(role: string) {
  return isStaffRole(role) && role !== "read_only_staff";
}

export async function requireMeetingSummaryAccess(db: SupabaseClient, ctx: ActorContext, meetingId: string) {
  if (!canPolishMeetingSummary(ctx.role)) throw new AuthorizationError();
  const { data: meeting, error } = await db.from("meetings").select("student_id")
    .eq("firm_id", ctx.firmId).eq("id", meetingId).maybeSingle();
  if (error || !meeting) throw new AuthorizationError();
  // The staff calendar shows unlinked meetings only to firm-wide roles.
  if (isFirmWideRole(ctx.role)) return;
  if (!meeting.student_id) throw new AuthorizationError();
  await requireStudentAccess(db, ctx, meeting.student_id);
}
