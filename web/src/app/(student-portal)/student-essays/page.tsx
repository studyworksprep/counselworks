import { LinkButton } from "@/components/ui/link-button";
import { redirect } from "next/navigation";
import Link from "next/link";
import { PageShell } from "@/components/layout/page-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { getStudentEssays } from "@/lib/db/queries";
import { formatDate } from "@/lib/utils";
import {
  ESSAY_STATUS_PORTAL_LABELS,
  ESSAY_STATUS_BADGES,
  ESSAY_TYPE_LABELS,
  resolveWordLimit,
} from "@/lib/constants/essays";
import { promptQuestionText } from "@/lib/essays/prompt-text";
import { countWords, groupStudentEssays } from "@/lib/essays/student-list";

export default async function StudentEssaysPage() {
  const essays = await getStudentEssays();

  if (!essays) redirect("/sign-in");

  const groups = groupStudentEssays(essays);

  return (
    <PageShell
      title="My Essays"
      description="Write, revise and track every essay in one place"
      actions={<LinkButton size="sm" variant="outline" icon="essayPlanning" href="/student-essays/planning">Essay planning board</LinkButton>}
    >
      {essays.length === 0 ? (
        <Card>
          <CardContent>
            <p className="py-4 text-sm text-gray-500">
              No essays yet. Your counselor will set up essay drafts for you,
              and they&apos;ll appear here ready to write.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-8">
          {groups.map((group) => (
            <section key={group.key} aria-labelledby={`essays-${group.key}`}>
              <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h2
                  id={`essays-${group.key}`}
                  className="text-base font-semibold text-gray-900"
                >
                  {group.title}{" "}
                  <span className="font-normal text-gray-500">
                    ({group.essays.length})
                  </span>
                </h2>
                <p className="text-sm text-gray-500">{group.description}</p>
              </div>
              <ul className="space-y-3">
                {group.essays.map((essay) => {
                  const wordCount = countWords(essay.body);
                  const limit = resolveWordLimit(essay);
                  const typeLabel =
                    ESSAY_TYPE_LABELS[essay.essay_type] ?? essay.essay_type;
                  const prompt = promptQuestionText(essay.prompt_text);
                  const heading = essay.title || typeLabel;
                  // Library supplements already carry the college in their title.
                  const college =
                    essay.college_name && !heading.startsWith(essay.college_name)
                      ? essay.college_name
                      : null;
                  return (
                    <li key={essay.id}>
                      {/* The title link stretches over the card, so the whole
                          card opens the essay while staying one link for
                          keyboard and screen-reader users. */}
                      <Card className="relative transition-colors hover:border-primary-300 focus-within:border-primary-400">
                        <CardContent>
                          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                            <div className="min-w-0">
                              <h3 className="break-words font-semibold text-gray-900">
                                <Link
                                  href={`/student-essays/${essay.id}`}
                                  className="after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none"
                                >
                                  {heading}
                                </Link>
                              </h3>
                              <p className="mt-0.5 text-xs text-gray-500">
                                {[college, typeLabel].filter(Boolean).join(" · ")}
                              </p>
                            </div>
                            <Badge
                              variant={ESSAY_STATUS_BADGES[essay.status] ?? "default"}
                              className="shrink-0"
                            >
                              {ESSAY_STATUS_PORTAL_LABELS[essay.status] ?? essay.status}
                            </Badge>
                          </div>

                          {prompt && (
                            <p className="mt-2 line-clamp-2 text-sm text-gray-600">
                              {prompt}
                            </p>
                          )}

                          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
                            <span
                              className={
                                limit && wordCount > limit
                                  ? "font-medium text-danger-600"
                                  : undefined
                              }
                            >
                              {wordCount === 0
                                ? `Not started${limit ? ` · ${limit} word limit` : ""}`
                                : `${wordCount}${limit ? ` / ${limit}` : ""} words`}
                            </span>
                            {essay.open_comment_count > 0 && (
                              <span className="inline-flex items-center gap-1 font-medium text-warning-800">
                                <Icon name="messages" className="h-3.5 w-3.5" />
                                {essay.open_comment_count}{" "}
                                {essay.open_comment_count === 1
                                  ? "comment"
                                  : "comments"}{" "}
                                waiting on you
                              </span>
                            )}
                            <span>Updated {formatDate(essay.updated_at)}</span>
                          </div>
                        </CardContent>
                      </Card>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </PageShell>
  );
}
