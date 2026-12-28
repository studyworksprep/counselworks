import { CollegePlanningTabs } from "@/components/colleges/college-planning-tabs";
import { PageShell } from "@/components/layout/page-shell";
import { Alert } from "@/components/ui/alert";
import { getCollegeSourceReview } from "@/lib/db/queries";
import { RefreshDiscovery } from "./discovery-controls";
import { DiscoveryProgress } from "./discovery-progress";
import { withGuideComparison } from "./guide-comparison";
import { SourceReview } from "./source-review";

export default async function CollegeSourcesPage() {
  const review = await getCollegeSourceReview();
  const active = review && [review.discovery, review.rankingDiscovery].some(
    (feed) => feed && (feed.pending.length > 0 || feed.recent.some((run) => run.status === "running")),
  );
  return (
    <PageShell
      title="College sources"
      actions={review && <RefreshDiscovery active={!!active} />}
      description="Choose which university facts your firm shares with students and families."
    >
      <CollegePlanningTabs />
      {review ? (
        <>
          {review.controlsError && (
            <Alert variant="warning" className="mb-4">
              Couldn’t load the current discovery settings or search queue. Refresh status to try again. You can still review sources.
            </Alert>
          )}
          <DiscoveryProgress discovery={review.discovery} controlsError={review.controlsError} />
          {review.rankingDiscovery
            ? <DiscoveryProgress discovery={review.rankingDiscovery} controlsError={review.controlsError} rankings />
            : <Alert variant="info">Ranking discovery is temporarily unavailable. Other sources are still available.</Alert>}
          <SourceReview rows={review.rows.map(withGuideComparison)} />
        </>
      ) : (
        <Alert variant="info">Only counselors, firm owners and admins can review college sources.</Alert>
      )}
    </PageShell>
  );
}
