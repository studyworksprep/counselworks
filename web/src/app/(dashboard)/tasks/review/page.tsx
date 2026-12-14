import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { PageShell } from "@/components/layout/page-shell";
import { getReviewQueueState } from "@/lib/tasks/review-queue";
export default async function ReviewQueuePage() {
  const queue = await getReviewQueueState();
  const tasks = queue.tasks;
  return <PageShell title="Needs review" description="Your submitted reviews and accessible plans needing attention">
    {!queue.available && <p role="alert" className="my-4 text-danger-700">The review queue is temporarily unavailable. <Link href="/tasks/review" className="link">Try again</Link> or <Link href="/dashboard" className="link">return to the dashboard</Link>.</p>}
    <ul className="row-list">{tasks.map(task => <li key={task.id} className="list-row">
      <div className="min-w-0 flex-1">
        <Link className="font-semibold text-gray-900 hover:underline" href={`/tasks/${task.id}`}>{task.title}</Link>
        <p className="meta">{task.needs_attention ? "Prerequisite reopened — check preserved work" : "Submitted for review"}</p>
      </div>
      <Badge variant={task.needs_attention ? "warning" : "primary"}>{task.needs_attention ? "Needs attention" : "To review"}</Badge>
    </li>)}</ul>{queue.available && tasks.length === 0 && <p className="inset mt-4 text-sm text-gray-700">No work is waiting for your review.</p>}
  </PageShell>;
}
