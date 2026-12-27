"use server";

import { revalidatePath } from "next/cache";
import { resolveUserAndFirm } from "../auth/resolve";
import { z } from "zod";
import { createServerClient, getDb } from "../db/client";
import { canManageCollegeDiscovery } from "../auth/authorize";
import { AUTO_APPROVE_TYPES, CATALOG_TYPES } from "../constants/catalog-review";
import { hasPermission } from "@/modules/permissions/service";
import { inngest } from "../queue/inngest";

interface UserCtx {
  userId: string;
  dbUserId: string;
  firmId: string;
  role: string;
}

type AuthResult = { ok: true; ctx: UserCtx } | { ok: false; error: string };

async function requireFirmAdmin(): Promise<AuthResult> {
  const ctx = await resolveUserAndFirm();
  if (!ctx) return { ok: false, error: "Not authenticated" };
  const allowed = hasPermission(
    {
      userId: ctx.userId,
      firmId: ctx.firmId,
      role: ctx.role,
      assignedStudentIds: [],
    },
    "manage_firm",
  );
  if (!allowed) return { ok: false, error: "Admin only" };
  return { ok: true, ctx };
}

type ActionResult = { error: string } | { success: true };

/**
 * Approves a discrepancy flag and applies the proposed change to the
 * colleges table. For 'field_diff' flags, this writes proposed_value into
 * the named column. For 'potential_duplicate' flags, this links the
 * existing row to the Scorecard IPEDS id (rather than treating the
 * Scorecard record as a separate college).
 *
 * In both cases the flag's status moves to 'approved' and applied_at is set.
 */
export async function approveDiscrepancyFlag(
  flagId: string,
): Promise<ActionResult> {
  const auth = await requireFirmAdmin();
  if (!auth.ok) return { error: auth.error };
  const { ctx } = auth;

  const db = createServerClient();
  const { data: flag } = await db
    .from("college_discrepancy_flags")
    .select(
      "id, college_id, kind, field_name, proposed_value, proposed_scorecard_id, status",
    )
    .eq("id", flagId)
    .single();

  if (!flag) return { error: "Flag not found" };
  if (flag.status !== "pending") {
    return { error: "Flag is no longer pending" };
  }

  const now = new Date().toISOString();

  if (flag.kind === "field_diff") {
    if (!flag.field_name || flag.proposed_value === null) {
      return { error: "Flag is malformed" };
    }
    // Allowlist: only columns the ingest job ever flags, so a malicious
    // or buggy flag row can't write to arbitrary columns.
    const ALLOWED = new Set([
      "name",
      "city",
      "state_region",
      "website_url",
      "institution_type",
      "locale_type",
    ]);
    if (!ALLOWED.has(flag.field_name)) {
      return { error: "Cannot apply changes to that column" };
    }
    const { error: updateError } = await db
      .from("colleges")
      .update({ [flag.field_name]: flag.proposed_value })
      .eq("id", flag.college_id as string);
    if (updateError) {
      console.error("Failed to apply discrepancy:", updateError);
      return { error: "Failed to apply change" };
    }
  } else if (flag.kind === "potential_duplicate") {
    if (!flag.proposed_scorecard_id) {
      return { error: "Flag is malformed" };
    }
    const { error: updateError } = await db
      .from("colleges")
      .update({ scorecard_id: flag.proposed_scorecard_id })
      .eq("id", flag.college_id as string);
    if (updateError) {
      console.error("Failed to link duplicate:", updateError);
      return { error: "Failed to link Scorecard ID" };
    }
  }

  await db
    .from("college_discrepancy_flags")
    .update({
      status: "approved",
      reviewed_by_user_id: ctx.dbUserId,
      reviewed_at: now,
      applied_at: now,
    })
    .eq("id", flagId);

  revalidatePath("/colleges/discrepancies");
  return { success: true as const };
}

const bulkApproval = z.strictObject({
  types: z.array(z.enum(CATALOG_TYPES)).min(1),
  asOf: z.string().min(1).max(64),
});

const NOT_OPERATOR = "Only owners and admins of the firm that manages the college catalog can do this.";

/**
 * Approves every pending suggestion of the chosen types, up to the moment the
 * reviewer's counts were read. The database applies them in one transaction
 * and leaves any whose college was edited since.
 */
export async function approveDiscrepancyTypes(
  input: z.infer<typeof bulkApproval>,
): Promise<{ error: string } | { applied: number; current: number; changed: number }> {
  const parsed = bulkApproval.safeParse(input);
  if (!parsed.success) return { error: "Choose at least one type of change." };
  const ctx = await resolveUserAndFirm();
  if (!ctx || !canManageCollegeDiscovery(ctx.role)) return { error: NOT_OPERATOR };

  const { data, error } = await getDb().rpc("approve_catalog_types", {
    p_firm: ctx.firmId,
    p_actor: ctx.dbUserId,
    p_types: parsed.data.types,
    p_as_of: parsed.data.asOf,
  });
  if (error || !data) {
    console.error("Bulk catalog approval failed:", error);
    return { error: error?.code === "42501" ? NOT_OPERATOR : "Couldn’t approve these changes. Nothing was applied." };
  }
  revalidatePath("/colleges/discrepancies");
  revalidatePath("/college-planning");
  return data as { applied: number; current: number; changed: number };
}

const autoApproval = z.array(z.enum(AUTO_APPROVE_TYPES));

/** Replaces the list of types the Scorecard ingest applies without review. */
export async function updateCatalogAutoApproval(types: string[]): Promise<ActionResult> {
  const parsed = autoApproval.safeParse(types);
  if (!parsed.success) return { error: "Choose from the listed types of change." };
  const ctx = await resolveUserAndFirm();
  if (!ctx || !canManageCollegeDiscovery(ctx.role)) return { error: NOT_OPERATOR };

  const { error } = await getDb().rpc("save_catalog_auto_approval", {
    p_firm: ctx.firmId,
    p_actor: ctx.dbUserId,
    p_types: [...new Set(parsed.data)],
  });
  if (error) {
    console.error("Saving catalog auto-approval failed:", error);
    return { error: error.code === "42501" ? NOT_OPERATOR : "Couldn’t save. Your previous choices still apply." };
  }
  revalidatePath("/settings");
  revalidatePath("/colleges/discrepancies");
  return { success: true as const };
}

export async function rejectDiscrepancyFlag(
  flagId: string,
): Promise<ActionResult> {
  const auth = await requireFirmAdmin();
  if (!auth.ok) return { error: auth.error };
  const { ctx } = auth;

  const db = createServerClient();
  const { data: flag } = await db
    .from("college_discrepancy_flags")
    .select("id, status")
    .eq("id", flagId)
    .single();

  if (!flag) return { error: "Flag not found" };
  if (flag.status !== "pending") {
    return { error: "Flag is no longer pending" };
  }

  const { error: updateError } = await db
    .from("college_discrepancy_flags")
    .update({
      status: "rejected",
      reviewed_by_user_id: ctx.dbUserId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", flagId);

  if (updateError) return { error: "Failed to reject" };

  revalidatePath("/colleges/discrepancies");
  return { success: true as const };
}

export async function triggerScorecardIngest(): Promise<ActionResult> {
  const auth = await requireFirmAdmin();
  if (!auth.ok) return { error: auth.error };

  await inngest.send({
    name: "colleges/bulk-ingest-scorecard",
    data: { mode: "tight" },
  });

  revalidatePath("/colleges/discrepancies");
  return { success: true as const };
}
