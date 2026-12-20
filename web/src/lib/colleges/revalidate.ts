import { revalidatePath } from "next/cache";
import { revalidateEssayPlanningBoards } from "../essays/revalidate";

/** One invalidation set for the same work viewed through three personas. */
export function revalidateCollegeWorkspaces() {
  revalidateEssayPlanningBoards();
  revalidatePath("/students", "layout");
  for (const path of ["/student-colleges", "/family-colleges", "/applications",
    "/student-applications", "/family-applications", "/essays", "/student-essays"]) revalidatePath(path);
  for (const path of ["/student-applications/college/[id]", "/family-applications/college/[id]", "/applications/[id]",
    "/applications/[id]/decisions", "/student-applications/[id]/decisions", "/family-applications/[id]/decisions",
    "/applications/[id]/follow-through", "/student-applications/[id]/follow-through", "/family-applications/[id]/follow-through",
    "/essays/[id]", "/student-essays/[id]", "/family-essays/[id]"]) revalidatePath(path, "page");
}
