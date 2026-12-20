import { redirect } from "next/navigation";
import { applicationReadinessPath } from "@/lib/applications/readiness";

/** Application readiness is part of Applications now: go to that student's list. */
export default async function FamilyReadinessPage({ params }: { params: Promise<{ id: string }> }) {
  redirect(applicationReadinessPath(encodeURIComponent((await params).id), "family"));
}
