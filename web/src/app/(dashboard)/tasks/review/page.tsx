import { getFirmTimezone } from "@/lib/db/queries";
import { getReviewQueueState } from "@/lib/tasks/review-queue";
import { ReviewQueueView } from "./review-queue-view";

export default async function ReviewQueuePage() {
  const [queue, timezone] = await Promise.all([getReviewQueueState(), getFirmTimezone()]);
  return <ReviewQueueView available={queue.available} tasks={queue.tasks} timezone={timezone ?? "America/New_York"} />;
}
