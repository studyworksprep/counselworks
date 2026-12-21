import { CollegePlanningTabs } from "@/components/colleges/college-planning-tabs";
import { PageShell } from "@/components/layout/page-shell";
import { Alert } from "@/components/ui/alert";
import { getCollegeSourceReview } from "@/lib/db/queries";
import { DiscoveryProgress } from "./discovery-progress";
import { SourceReview } from "./source-review";

export default async function CollegeSourcesPage() {
  const review = await getCollegeSourceReview();
  return (
    <PageShell
      title="College sources"
      description="Choose which university facts your firm shares with students and families."
    >
      <CollegePlanningTabs />
      {review ? (
        <>
          <DiscoveryProgress discovery={review.discovery} />
          <SourceReview rows={review.rows} />
        </>
      ) : (
        <Alert variant="info">Only counselors, firm owners and admins can review college sources.</Alert>
      )}
    </PageShell>
  );
}
