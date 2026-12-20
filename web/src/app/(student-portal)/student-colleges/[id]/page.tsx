import { redirect } from "next/navigation";
import { studentWorkspacePath } from "@/lib/colleges/workspace";

/** The college workspace moved under My Applications; old links still land on it. */
export default async function StudentCollegeWorkspaceRedirect({ params }: { params: Promise<{ id: string }> }) {
  redirect(studentWorkspacePath(encodeURIComponent((await params).id)));
}
