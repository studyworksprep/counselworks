import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { WordMeter } from "@/components/essays/word-meter";
import { ESSAY_STATUS_BADGES, ESSAY_STATUS_PORTAL_LABELS } from "@/lib/constants/essays";
import { humanizeToken } from "@/lib/utils";

export type EssayListRow = {
  id: string;
  href: string;
  title: string;
  /** A second line under the title, such as the essay type. */
  detail?: string | null;
  status: string;
  /** Left out when the viewer only sees the essay's status (a parent's list). */
  words?: number;
  limit?: number | null;
  /** Counselor comments waiting on the student. */
  comments?: number;
};

/**
 * A compact list of essays: one line each with status, and word count
 * against the limit where the viewer has it. For pages that show many
 * essays at once (a student's essays by college, a family's shared
 * essays), where the full cards of My Essays would run too long. Portal
 * surfaces only: it uses the student and family wording for statuses.
 */
export function EssayRowList({ rows }: { rows: EssayListRow[] }) {
  return (
    <ul className="row-list">
      {rows.map((row) => (
        <li key={row.id} className="list-row flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="min-w-0 flex-1 basis-56">
            <Link prefetch={false} href={row.href} className="link font-medium [overflow-wrap:anywhere]">{row.title}</Link>
            {row.detail && <p className="meta">{row.detail}</p>}
          </div>
          {!!row.comments && (
            <span className="inline-flex items-center gap-1 rounded-full bg-warning-50 px-2 py-0.5 text-xs font-medium text-warning-800 ring-1 ring-inset ring-warning-200">
              <Icon name="messages" className="h-3.5 w-3.5" />
              {row.comments} {row.comments === 1 ? "comment" : "comments"}
            </span>
          )}
          {row.words != null && (
            <span className="flex items-center gap-2 text-xs text-gray-600">
              {row.limit ? <WordMeter count={row.words} limit={row.limit} className="w-20" /> : null}
              <span className={row.limit && row.words > row.limit ? "whitespace-nowrap font-medium text-danger-600" : "whitespace-nowrap"}>
                {row.words === 0 ? "Not started" : `${row.words}${row.limit ? ` / ${row.limit}` : ""} words`}
              </span>
            </span>
          )}
          <Badge variant={ESSAY_STATUS_BADGES[row.status] ?? "default"} className="shrink-0">
            {ESSAY_STATUS_PORTAL_LABELS[row.status] ?? humanizeToken(row.status)}
          </Badge>
        </li>
      ))}
    </ul>
  );
}
