import type { SupabaseClient } from "@supabase/supabase-js";
import { listStageRecipients } from "./interview-milestones";

/**
 * Tell the student's counselor (or the firm owners when none is assigned)
 * that the student changed their own list: they added a college or started
 * an application without waiting for approval. The change itself is already
 * saved, so a failed bell notice is logged and never undoes it.
 */
export async function notifyStudentListChange(
  db: SupabaseClient,
  firmId: string,
  studentId: string,
  notice: { kind: "student_added_college" | "student_started_application"; title: (student: string) => string; body: string; href: string },
): Promise<void> {
  const [student, recipients] = await Promise.all([
    db.from("students").select("first_name, last_name").eq("firm_id", firmId).eq("id", studentId).maybeSingle(),
    listStageRecipients(db, firmId, studentId),
  ]);
  if (!recipients.length) return;
  const name = [student.data?.first_name, student.data?.last_name].filter(Boolean).join(" ") || "Your student";
  const sent = await db.from("notifications").insert(recipients.map((user_id) => ({
    firm_id: firmId, user_id, kind: notice.kind, title: notice.title(name), body: notice.body, href: notice.href,
  })));
  if (sent.error) console.error("Student list notice failed", sent.error.message);
}
