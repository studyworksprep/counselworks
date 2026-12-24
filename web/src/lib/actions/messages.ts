"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "../db/client";
import {
  resolveUserAndFirm,
  isStaffRole,
  isPlaceholderUser,
} from "../auth/resolve";
import { loadMessageOptions, messageRecipients, parseSubjects } from "../messages/family-subjects";
import { getConversationMessages } from "../db/queries";
import { uploadFile, getStoragePath, BUCKET_DOCUMENTS } from "../storage";
import { inngest } from "../queue/inngest";
import {
  AuthorizationError,
  requireConversationAccess,
  requireStaff,
  requireStudentAccess,
} from "../auth/authorize";

export async function loadConversationMessages(conversationId: string) {
  const detail = await getConversationMessages(conversationId);
  if (detail) {
    // Opening a thread marks it read (best effort — never blocks the read).
    markConversationRead(conversationId).catch(() => undefined);
  }
  return detail;
}

/**
 * Portal-account users who can be added to a conversation about a student:
 * the student themselves and their family's parents/guardians, when they
 * have real (claimed) accounts.
 */
export async function listClientParticipants(studentId: string) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return { error: "Not authenticated" as const };

  const db = getDb();
  try {
    requireStaff(ctx);
    await requireStudentAccess(db, ctx, studentId);
  } catch (e) {
    if (e instanceof AuthorizationError) {
      return { error: "Student not found" as const };
    }
    throw e;
  }

  const { data: student } = await db
    .from("students")
    .select(
      "id, family_id, users:user_id(id, first_name, last_name, auth_provider_user_id)"
    )
    .eq("id", studentId)
    .eq("firm_id", ctx.firmId)
    .single();
  if (!student) return { error: "Student not found" as const };

  const clients: { id: string; name: string; role: "student" | "parent" }[] =
    [];

  const studentUser = student.users as unknown as {
    id: string;
    first_name: string;
    last_name: string;
    auth_provider_user_id: string;
  } | null;
  if (
    studentUser &&
    !isPlaceholderUser(studentUser.auth_provider_user_id)
  ) {
    clients.push({
      id: studentUser.id,
      name: `${studentUser.first_name} ${studentUser.last_name}`,
      role: "student",
    });
  }

  const { data: members } = await db
    .from("family_members")
    .select(
      "relationship_type, users:user_id(id, first_name, last_name, auth_provider_user_id)"
    )
    .eq("firm_id", ctx.firmId)
    .eq("family_id", student.family_id);

  for (const m of members ?? []) {
    if (!["parent", "guardian"].includes(m.relationship_type)) continue;
    const u = m.users as unknown as {
      id: string;
      first_name: string;
      last_name: string;
      auth_provider_user_id: string;
    } | null;
    if (u && !isPlaceholderUser(u.auth_provider_user_id)) {
      clients.push({
        id: u.id,
        name: `${u.first_name} ${u.last_name}`,
        role: "parent",
      });
    }
  }

  return { clients };
}

/**
 * Visibility is derived from who is in the room — the explicit audience
 * decision for conversations: any parent participant makes it family-scoped,
 * a student participant makes it student-scoped, staff-only stays staff.
 */
function deriveConversationVisibility(participantRoles: string[]): string {
  if (participantRoles.includes("parent_guardian")) return "family";
  if (participantRoles.includes("student")) return "student";
  return "staff";
}

export async function createConversation(formData: FormData) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return { error: "Not authenticated" };

  const conversationType =
    (formData.get("conversation_type") as string) || "general";
  const studentId = (formData.get("student_id") as string) || null;
  const participantIds = (formData.getAll("participant_ids") as string[])
    .map((id) => id.trim())
    .filter(Boolean);
  const initialMessage = formData.get("message") as string;

  if (!initialMessage) return { error: "Message is required" };

  // Staff-initiated path; portals use createPortalConversation.
  try {
    requireStaff(ctx);
  } catch {
    return { error: "Not authorized" };
  }

  const db = getDb();

  // Participants must be active members of this firm; their roles drive the
  // conversation's visibility scope.
  const participantRoles: string[] = [];
  if (participantIds.length > 0) {
    const { data: memberRows } = await db
      .from("firm_memberships")
      .select("user_id, role")
      .eq("firm_id", ctx.firmId)
      .eq("status", "active")
      .in("user_id", participantIds);
    const byId = new Map((memberRows ?? []).map((m) => [m.user_id, m.role]));
    const invalid = participantIds.filter((id) => !byId.has(id));
    if (invalid.length > 0) {
      return { error: "All participants must be members of your firm" };
    }
    participantRoles.push(
      ...participantIds.map((id) => byId.get(id) as string)
    );

    // Client participants must belong to the selected student's circle.
    if (participantRoles.some((r) => !isStaffRole(r))) {
      if (!studentId) {
        return { error: "Select the related student when messaging clients" };
      }
      const allowed = await listClientParticipants(studentId);
      if ("error" in allowed) return { error: allowed.error };
      const allowedIds = new Set(allowed.clients.map((c) => c.id));
      for (let i = 0; i < participantIds.length; i++) {
        if (
          !isStaffRole(participantRoles[i]) &&
          !allowedIds.has(participantIds[i])
        ) {
          return {
            error:
              "Clients can only be added to their own student's conversation",
          };
        }
      }
    }
  }

  const visibilityScope = deriveConversationVisibility(participantRoles);

  let familyId: string | null = null;
  if (studentId) {
    const { data: student } = await db
      .from("students")
      .select("family_id")
      .eq("id", studentId)
      .eq("firm_id", ctx.firmId)
      .maybeSingle();
    if (!student) return { error: "Student not found" };
    familyId = student.family_id;
  }

  const { data: conv, error: convError } = await db
    .from("conversations")
    .insert({
      firm_id: ctx.firmId,
      conversation_type: conversationType,
      visibility_scope: visibilityScope,
      student_id: studentId,
      family_id: familyId,
      created_by_user_id: ctx.dbUserId,
    })
    .select("id")
    .single();

  if (convError || !conv) {
    console.error("Failed to create conversation:", convError);
    return { error: "Failed to create conversation" };
  }

  const allParticipants = new Set([ctx.dbUserId, ...participantIds]);
  const participantInserts = Array.from(allParticipants).map((userId) => ({
    conversation_id: conv.id,
    user_id: userId,
    participant_role: userId === ctx.dbUserId ? "creator" : "member",
  }));

  await db.from("conversation_participants").insert(participantInserts);

  const { data: firstMessage } = await db
    .from("messages")
    .insert({
      conversation_id: conv.id,
      sender_user_id: ctx.dbUserId,
      body: initialMessage,
    })
    .select("id")
    .single();

  await db
    .from("conversations")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", conv.id);

  if (firstMessage) {
    await emitMessageCreated(
      conv.id,
      firstMessage.id,
      ctx.dbUserId,
      ctx.firmId
    );
  }

  revalidatePath("/messages");
  return { id: conv.id };
}

/**
 * Portal-initiated conversation: a student or parent messaging their
 * counselor. A student's goes to their own counselor. A parent with several
 * children says who it is about, and it goes to those children's counselors
 * (lib/messages/family-subjects.ts).
 */
export async function createPortalConversation(formData: FormData) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return { error: "Not authenticated" };

  const body = ((formData.get("message") as string) || "").trim();
  if (!body) return { error: "Message is required" };

  if (ctx.role !== "student" && ctx.role !== "parent_guardian") {
    return { error: "Use the staff messages page to start conversations" };
  }

  const db = getDb();

  // Who this conversation is about; no students means the whole family.
  let familyId: string;
  let students: { id: string; first_name: string }[];
  let studentIds: string[];
  if (ctx.role === "student") {
    const { data: own } = await db
      .from("students")
      .select("id, first_name, family_id")
      .eq("firm_id", ctx.firmId)
      .eq("user_id", ctx.dbUserId)
      .limit(1)
      .maybeSingle();
    if (!own) return { error: "No student record linked to your account" };
    familyId = own.family_id;
    students = [own];
    studentIds = [own.id];
  } else {
    const { data: membership } = await db
      .from("family_members")
      .select("family_id")
      .eq("firm_id", ctx.firmId)
      .eq("user_id", ctx.dbUserId)
      .limit(1)
      .maybeSingle();
    if (!membership) return { error: "No family linked to your account" };
    const { data: children } = await db
      .from("students")
      .select("id, first_name")
      .eq("firm_id", ctx.firmId)
      .eq("family_id", membership.family_id)
      .eq("status", "active")
      .order("graduation_year", { ascending: true });
    familyId = membership.family_id;
    students = children ?? [];
    const subjects = parseSubjects(formData.getAll("about").map(String), students);
    if ("error" in subjects) return { error: subjects.error };
    studentIds = subjects.studentIds;
  }

  const counselors = messageRecipients(
    await loadMessageOptions(db, ctx.firmId, students),
    studentIds
  );
  if (counselors.length === 0) return { error: "No counselor available to message" };

  // Explicit audience decision: parent-initiated threads are family-scoped,
  // student-initiated threads are student-scoped.
  const visibilityScope =
    ctx.role === "parent_guardian" ? "family" : "student";

  const { data: conv, error: convError } = await db
    .from("conversations")
    .insert({
      firm_id: ctx.firmId,
      conversation_type: "general",
      visibility_scope: visibilityScope,
      // Filed under a student only when it is about exactly one; the
      // database then lists that student in conversation_students (00084).
      student_id: studentIds.length === 1 ? studentIds[0] : null,
      family_id: familyId,
      created_by_user_id: ctx.dbUserId,
    })
    .select("id")
    .single();
  if (convError || !conv) {
    console.error("Failed to create portal conversation:", convError);
    return { error: "Failed to start conversation" };
  }

  const { error: participantError } = await db.from("conversation_participants").insert([
    {
      conversation_id: conv.id,
      user_id: ctx.dbUserId,
      participant_role: "creator",
    },
    ...counselors.map((c) => ({
      conversation_id: conv.id,
      user_id: c.id,
      participant_role: "member",
    })),
  ]);
  const { error: subjectError } = studentIds.length > 1
    ? await db.from("conversation_students").insert(
        studentIds.map((id) => ({ firm_id: ctx.firmId, conversation_id: conv.id, student_id: id }))
      )
    : { error: null };
  if (participantError || subjectError) {
    console.error("Failed to set up portal conversation:", participantError ?? subjectError);
    return { error: "Failed to start conversation" };
  }

  const { data: firstMessage } = await db
    .from("messages")
    .insert({
      conversation_id: conv.id,
      sender_user_id: ctx.dbUserId,
      body,
    })
    .select("id")
    .single();

  await db
    .from("conversations")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", conv.id);

  if (firstMessage) {
    await emitMessageCreated(
      conv.id,
      firstMessage.id,
      ctx.dbUserId,
      ctx.firmId
    );
  }

  revalidatePath("/student-messages");
  revalidatePath("/family-messages");
  return { id: conv.id };
}

export async function sendMessage(conversationId: string, body: string) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return { error: "Not authenticated" };

  if (!body.trim()) return { error: "Message cannot be empty" };

  const db = getDb();

  // Tenancy + participation (staff may post in any firm conversation until
  // the participant model fully replaces the firm-wide inbox).
  try {
    await requireConversationAccess(db, ctx, conversationId);
  } catch (e) {
    if (e instanceof AuthorizationError) {
      return { error: "Conversation not found" };
    }
    throw e;
  }

  const { data, error } = await db
    .from("messages")
    .insert({
      conversation_id: conversationId,
      sender_user_id: ctx.dbUserId,
      body: body.trim(),
    })
    .select("id")
    .single();

  if (error) {
    console.error("Failed to send message:", error);
    return { error: "Failed to send message" };
  }

  // Bump conversation updated_at
  await db
    .from("conversations")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", conversationId);

  await emitMessageCreated(conversationId, data.id, ctx.dbUserId, ctx.firmId);

  revalidatePath("/messages");
  return { id: data.id };
}

/** Mark every message in the conversation (not sent by me) as read. */
export async function markConversationRead(conversationId: string) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return { error: "Not authenticated" };

  const db = getDb();
  try {
    await requireConversationAccess(db, ctx, conversationId);
  } catch (e) {
    if (e instanceof AuthorizationError) {
      return { error: "Conversation not found" };
    }
    throw e;
  }

  const { data: unread } = await db
    .from("messages")
    .select("id, sender_user_id, message_reads(user_id)")
    .eq("conversation_id", conversationId)
    .is("deleted_at", null);

  const toMark = (unread ?? [])
    .filter((m) => m.sender_user_id !== ctx.dbUserId)
    .filter(
      (m) =>
        !(
          (m as Record<string, unknown>).message_reads as Array<{
            user_id: string;
          }>
        )?.some((r) => r.user_id === ctx.dbUserId)
    )
    .map((m) => ({ message_id: m.id, user_id: ctx.dbUserId }));

  if (toMark.length > 0) {
    await db.from("message_reads").upsert(toMark, {
      onConflict: "message_id,user_id",
      ignoreDuplicates: true,
    });
  }
  return { success: true };
}

async function emitMessageCreated(
  conversationId: string,
  messageId: string,
  senderUserId: string,
  firmId: string
) {
  try {
    await inngest.send({
      name: "message/created",
      data: { conversationId, messageId, senderUserId, firmId },
    });
  } catch (e) {
    // Notification failure must never fail the send itself.
    console.error("Failed to emit message/created:", e);
  }
}

/**
 * Send a message with a file attachment (fix plan 10.5). The file becomes a
 * documents row whose audience matches the conversation's visibility, linked
 * via message_attachments; downloads go through the standard
 * visibility-checked getDocumentDownloadUrl.
 */
export async function sendMessageWithAttachment(
  conversationId: string,
  formData: FormData
) {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return { error: "Not authenticated" };

  const file = formData.get("file") as File | null;
  const caption = ((formData.get("body") as string) || "").trim();
  if (!file || file.size === 0) return { error: "File is required" };

  const db = getDb();
  try {
    await requireConversationAccess(db, ctx, conversationId);
  } catch (e) {
    if (e instanceof AuthorizationError) {
      return { error: "Conversation not found" };
    }
    throw e;
  }

  const { data: conv } = await db
    .from("conversations")
    .select("id, visibility_scope, student_id, family_id")
    .eq("id", conversationId)
    .eq("firm_id", ctx.firmId)
    .single();
  if (!conv) return { error: "Conversation not found" };

  const entityType = conv.student_id ? "students" : "firm";
  const entityId = conv.student_id ?? ctx.firmId;
  const storageKey = getStoragePath(
    ctx.firmId,
    entityType,
    entityId,
    `${Date.now()}-${file.name}`
  );
  try {
    await uploadFile(BUCKET_DOCUMENTS, storageKey, file);
  } catch (e) {
    console.error("Attachment upload failed:", e);
    return { error: "Failed to upload attachment" };
  }

  // The attachment inherits the room's audience — everyone who can read the
  // conversation can read the file, nobody else.
  const { data: doc, error: docError } = await db
    .from("documents")
    .insert({
      firm_id: ctx.firmId,
      student_id: conv.student_id,
      // About several children or the whole family: a household document.
      family_id: conv.student_id ? null : conv.family_id,
      category: "other",
      title: file.name,
      storage_key: storageKey,
      mime_type: file.type || "application/octet-stream",
      file_size_bytes: file.size,
      visibility_scope: conv.visibility_scope,
      uploaded_by_user_id: ctx.dbUserId,
    })
    .select("id")
    .single();
  if (docError || !doc) return { error: "Failed to save attachment" };

  const { data: message, error: msgError } = await db
    .from("messages")
    .insert({
      conversation_id: conversationId,
      sender_user_id: ctx.dbUserId,
      body: caption || `📎 ${file.name}`,
    })
    .select("id")
    .single();
  if (msgError || !message) return { error: "Failed to send message" };

  await db.from("message_attachments").insert({
    firm_id: ctx.firmId,
    message_id: message.id,
    document_id: doc.id,
  });

  await db
    .from("conversations")
    .update({ updated_at: new Date().toISOString() })
    .eq("id", conversationId);

  await emitMessageCreated(conversationId, message.id, ctx.dbUserId, ctx.firmId);

  revalidatePath("/messages");
  revalidatePath("/student-messages");
  revalidatePath("/family-messages");
  return { id: message.id };
}
