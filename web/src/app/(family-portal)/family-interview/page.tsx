import { PageShell } from "@/components/layout/page-shell";
import { getParentInterviewSummaries } from "@/lib/db/queries";
import { InterviewChooser } from "./interview-chooser";

export default async function FamilyInterviewPage() {
  return (
    <PageShell title="Parent interview" description="Share your perspective without replacing your student's voice.">
      <InterviewChooser students={await getParentInterviewSummaries()} />
    </PageShell>
  );
}
