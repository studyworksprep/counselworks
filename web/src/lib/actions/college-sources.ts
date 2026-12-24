"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AuthorizationError, requireCollegeSourceReview } from "../auth/authorize";
import { resolveUserAndFirm } from "../auth/resolve";
import { isDiscoveryId, isRankingId } from "../colleges/discovery/targets";
import { officialSources } from "../colleges/official/manifest";
import { reviewDecisions } from "../colleges/official/types";
import { revalidateCollegeWorkspaces } from "../colleges/revalidate";
import { getDb } from "../db/client";

const reviewInput = z.strictObject({
  id: z.string().refine((id) => isDiscoveryId(id) || isRankingId(id) || officialSources.some((source) => source.id === id)),
  revision: z.uuid(),
  reviewId: z.uuid().nullable(),
  decision: z.enum(reviewDecisions),
});

export async function reviewCollegeSource(
  input: z.infer<typeof reviewInput>,
): Promise<{ success: true } | { error: string }> {
  const parsed = reviewInput.safeParse(input);
  if (!parsed.success) return { error: "Choose a current source and a valid decision." };
  const ctx = await resolveUserAndFirm();
  if (!ctx) return { error: "Sign in to review college sources." };
  try {
    requireCollegeSourceReview(ctx);
  } catch (error) {
    if (error instanceof AuthorizationError) return { error: "You don’t have access to review college sources." };
    throw error;
  }

  const { id, revision, reviewId, decision } = parsed.data;
  // Check both the extraction and the previous firm decision in the same
  // transaction. A second reviewer cannot overwrite a newer decision.
  const { data, error } = await getDb().rpc("review_college_source", {
    p_firm: ctx.firmId, p_actor: ctx.dbUserId, p_source: id,
    p_revision: revision, p_decision: decision, p_previous: reviewId,
  });
  if (error || data !== true) {
    return { error: "Couldn’t save this decision. Refresh the page to check for changes, then try again." };
  }

  revalidatePath("/college-planning/sources");
  revalidatePath("/college-planning/recommend");
  revalidatePath("/student-explore");
  revalidatePath("/student-explore/compare");
  revalidatePath("/student-explore/[collegeId]", "page");
  revalidateCollegeWorkspaces();
  return { success: true };
}
