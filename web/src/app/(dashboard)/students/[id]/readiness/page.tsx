import { redirect } from "next/navigation";
import { applicationReadinessPath } from "@/lib/applications/readiness";

/** Readiness is the list on the student's Applications tab now; old links still land. */
export default async function StaffReadinessPage({ params }: { params: Promise<{ id: string }> }) {
  redirect(applicationReadinessPath(encodeURIComponent((await params).id), "staff"));
}
