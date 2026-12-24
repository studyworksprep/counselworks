import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Who a parent's new conversation is about, and which counselors that sends
 * it to. The form previews recipients with the same function the server
 * action uses, so what a parent reads before sending is what happens.
 */

/** The form value for "General or whole family". */
export const WHOLE_FAMILY = "family";

export interface MessageCounselor {
  id: string;
  name: string;
}

export interface FamilyMessageOptions {
  children: { id: string; name: string; counselor: MessageCounselor | null }[];
  /** Used only when none of the children a message is about has a counselor. */
  fallback: MessageCounselor | null;
}

/** Student ids, or an empty list for the whole family. */
export function parseSubjects(
  chosen: string[],
  children: { id: string }[]
): { studentIds: string[] } | { error: string } {
  // Nothing to ask: the form shows no question with one child or none.
  if (children.length <= 1) return { studentIds: children.map((c) => c.id) };
  const picked = [...new Set(chosen)];
  if (picked.length === 0) return { error: "Choose who this message is about" };
  if (picked.length === 1 && picked[0] === WHOLE_FAMILY) return { studentIds: [] };
  if (!picked.every((id) => children.some((c) => c.id === id))) {
    return { error: "Choose your children, or the whole family" };
  }
  return { studentIds: children.filter((c) => picked.includes(c.id)).map((c) => c.id) };
}

/**
 * The counselor of each child the message is about. A message about the whole
 * family goes to every child's counselor.
 */
export function messageRecipients(
  options: FamilyMessageOptions,
  studentIds: string[]
): MessageCounselor[] {
  const about = studentIds.length > 0
    ? options.children.filter((c) => studentIds.includes(c.id))
    : options.children;
  const byId = new Map<string, MessageCounselor>();
  for (const { counselor } of about) if (counselor) byId.set(counselor.id, counselor);
  if (byId.size === 0 && options.fallback) return [options.fallback];
  return [...byId.values()];
}

type UserName = { first_name: string; last_name: string };
const fullName = (user: UserName | UserName[] | null) => {
  const one = Array.isArray(user) ? user[0] : user;
  return one ? `${one.first_name} ${one.last_name}` : "Your counselor";
};

/** Each student's primary counselor, else any assigned one, else the firm's fallback. */
export async function loadMessageOptions(
  db: SupabaseClient,
  firmId: string,
  students: { id: string; first_name: string }[]
): Promise<FamilyMessageOptions> {
  const { data: assignments } = students.length
    ? await db
        .from("student_staff_assignments")
        .select("student_id, user_id, is_primary, users:user_id(first_name, last_name)")
        .eq("firm_id", firmId)
        .in("student_id", students.map((s) => s.id))
        .eq("assignment_type", "counselor")
        .order("is_primary", { ascending: false })
        .order("id")
    : { data: [] };
  const children = students.map((s) => {
    const own = (assignments ?? []).find((a) => a.student_id === s.id);
    return {
      id: s.id,
      name: s.first_name,
      counselor: own ? { id: own.user_id as string, name: fullName(own.users) } : null,
    };
  });
  if (children.length > 0 && children.every((c) => c.counselor)) return { children, fallback: null };

  const { data: member } = await db
    .from("firm_memberships")
    .select("user_id, users:user_id(first_name, last_name)")
    .eq("firm_id", firmId)
    .eq("status", "active")
    .in("role", ["counselor", "firm_owner"])
    .order("role", { ascending: true }) // "counselor" sorts before "firm_owner"
    .limit(1)
    .maybeSingle();
  return { children, fallback: member ? { id: member.user_id, name: fullName(member.users) } : null };
}
