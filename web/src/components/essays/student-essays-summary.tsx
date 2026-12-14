import Link from "next/link";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowLink } from "@/components/ui/arrow-link";
import { Icon } from "@/components/ui/icon";
import { IconTile } from "@/components/ui/icon-tile";
import {
  ESSAY_STATUS_BADGES,
  ESSAY_STATUS_PORTAL_LABELS,
  ESSAY_TYPE_LABELS,
} from "@/lib/constants/essays";
import {
  essaysNeedingStudent,
  groupStudentEssays,
} from "@/lib/essays/student-list";

interface SummaryEssay {
  id: string;
  title: string | null;
  essay_type: string;
  status: string;
  updated_at: string;
  open_comment_count: number;
}

/**
 * The student dashboard's essay card: which essays need the student now, and
 * where the rest stand. Rendered only when the student has essays.
 */
export function StudentEssaysSummary({ essays }: { essays: SummaryEssay[] }) {
  if (essays.length === 0) return null;
  const needing = essaysNeedingStudent(essays);
  const groups = groupStudentEssays(essays);
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-3">
          <IconTile icon="essays" />
          <h2 className="min-w-0 flex-1 text-xl font-bold text-ink-900">My essays</h2>
          <ArrowLink icon="essays" href="/student-essays">
            All essays
          </ArrowLink>
        </div>
        <p className="mt-2 text-sm text-gray-600">
          {groups
            .map((group) => `${group.essays.length} ${group.title.toLowerCase()}`)
            .join(" · ")}
        </p>
      </CardHeader>
      <CardContent>
        {needing.length === 0 ? (
          <p className="text-sm text-gray-500">
            Nothing is waiting on you right now. Keep writing, or submit a draft
            when it is ready for your counselor.
          </p>
        ) : (
          <ul className="space-y-3" aria-label="Essays that need you">
            {needing.slice(0, 5).map((essay) => (
              <li
                key={essay.id}
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-gray-100 pb-3 last:border-0 last:pb-0"
              >
                <Link
                  href={`/student-essays/${essay.id}`}
                  className="min-w-0 break-words text-sm font-medium text-gray-900 hover:underline"
                >
                  {essay.title || ESSAY_TYPE_LABELS[essay.essay_type] || "Essay"}
                </Link>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  {essay.open_comment_count > 0 && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-warning-800">
                      <Icon name="messages" className="h-3.5 w-3.5" />
                      {essay.open_comment_count}{" "}
                      {essay.open_comment_count === 1 ? "comment" : "comments"}{" "}
                      waiting on you
                    </span>
                  )}
                  <Badge variant={ESSAY_STATUS_BADGES[essay.status] ?? "default"}>
                    {ESSAY_STATUS_PORTAL_LABELS[essay.status] ?? essay.status}
                  </Badge>
                </span>
              </li>
            ))}
            {needing.length > 5 && (
              <li className="text-xs text-gray-500">
                And {needing.length - 5} more in{" "}
                <Link className="underline" href="/student-essays">
                  My Essays
                </Link>
                .
              </li>
            )}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
