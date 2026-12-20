import { redirect } from "next/navigation";
import { collegeWorkspacePath } from "@/lib/colleges/workspace";

/** The college workspace moved under Applications; old links still land. */
export default async function FamilyCollegeWorkspaceRedirect({ params }: { params: Promise<{ id: string }> }) {
  redirect(collegeWorkspacePath(encodeURIComponent((await params).id), "", "family"));
}
