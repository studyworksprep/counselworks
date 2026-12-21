import { LinkButton } from "@/components/ui/link-button";
import { redirect } from "next/navigation";
import Link from "next/link";
import { PageShell } from "@/components/layout/page-shell";
import { Card, CardContent } from "@/components/ui/card";
import { IconTile } from "@/components/ui/icon-tile";
import { StatCard } from "@/components/cards/stat-card";
import { EmptyState } from "@/components/ui/empty-state";
import { WordMeter } from "@/components/essays/word-meter";
import { EssayRowList } from "@/components/essays/essay-row-list";
import { SectionCard } from "@/components/cards/section-card";
import { ProgressBar } from "@/components/structure/progress-bar";
import { TONE_EDGE, type AreaTone } from "@/components/ui/area-tones";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Icon, type IconName } from "@/components/ui/icon";
import { getStudentEssays } from "@/lib/db/queries";
import { formatDate } from "@/lib/utils";
import {
  ESSAY_STATUS_PORTAL_LABELS,
  ESSAY_STATUS_BADGES,
  ESSAY_TYPE_LABELS,
  resolveWordLimit,
} from "@/lib/constants/essays";
import { promptQuestionText } from "@/lib/essays/prompt-text";
import {
  STUDENT_ESSAY_GROUPS,
  countWords,
  groupEssaysByCollege,
  groupStudentEssays,
  studentEssayGroup,
  type StudentEssayGroupKey,
} from "@/lib/essays/student-list";

/** How each group reads on the page: its icon and color, and a short card title. */
const GROUP_STYLE: Record<StudentEssayGroupKey, { icon: IconName; tone: AreaTone; short: string }> = {
  needs_you: { icon: "undo", tone: "amber", short: "Needs you" },
  in_progress: { icon: "edit", tone: "indigo", short: "In progress" },
  with_counselor: { icon: "preview", tone: "sky", short: "With counselor" },
  finished: { icon: "approve", tone: "emerald", short: "Finished" },
};

type Props = { searchParams: Promise<{ view?: string | string[] }> };

/**
 * My Essays. By stage (default) leads with what needs the student; By
 * college is the same essays as one compact list per college, for a
 * student writing twenty or thirty supplements.
 */
export default async function StudentEssaysPage({ searchParams }: Props) {
  const byCollege = (await searchParams).view === "college";
  const essays = await getStudentEssays();

  if (!essays) redirect("/sign-in");

  const groups = groupStudentEssays(essays);
  const done = essays.filter((essay) => studentEssayGroup(essay.status) === "finished").length;
  const colleges = groupEssaysByCollege(essays);

  return (
    <PageShell
      title="My Essays"
      description="Write, revise and track every essay in one place"
      actions={<LinkButton size="sm" variant="outline" icon="essayPlanning" href="/student-essays/planning">Essay planning board</LinkButton>}
    >
      {essays.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Icon name="essays" className="h-6 w-6" />}
            title="No essays yet"
            description="Your counselor will set up essay drafts for you, and they'll appear here ready to write."
          />
        </Card>
      ) : (
        <div className="space-y-8">
          {/* Not a list of essays: the cards only count each group and jump
              to it, so an essay's link appears once on the page. */}
          <nav aria-label="Essays by stage" className="grid auto-rows-fr grid-cols-2 gap-3 lg:grid-cols-4">
            {STUDENT_ESSAY_GROUPS.map((group) => {
              const count = groups.find((g) => g.key === group.key)?.essays.length ?? 0;
              return (
                <StatCard
                  key={group.key}
                  title={GROUP_STYLE[group.key].short}
                  value={count}
                  icon={GROUP_STYLE[group.key].icon}
                  tone={GROUP_STYLE[group.key].tone}
                  href={count > 0 ? `#essays-${group.key}` : undefined}
                />
              );
            })}
          </nav>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <nav aria-label="Essays layout" className="pill-tabs">
              <Link href="/student-essays" className="pill-tab inline-flex items-center gap-1.5" prefetch={false}
                aria-current={!byCollege ? "page" : undefined}><Icon name="tasks" className="h-4 w-4" />By stage</Link>
              <Link href="/student-essays?view=college" className="pill-tab inline-flex items-center gap-1.5" prefetch={false}
                aria-current={byCollege ? "page" : undefined}><Icon name="colleges" className="h-4 w-4" />By college</Link>
            </nav>
            <p className="flex items-center gap-2 text-sm font-medium text-gray-700">
              <ProgressBar className="w-28" label="Essays finished" value={done} max={essays.length} caption={false}
                tone={done === essays.length ? "done" : "active"} size="sm" />
              <span className="tabular-nums">{done} of {essays.length} finished</span>
            </p>
          </div>
          {byCollege && colleges.map((college) => (
            <SectionCard key={college.key} headingId={`college-${college.key}`} title={college.name}
              icon={college.id ? "colleges" : "essays"}
              count={`${college.finished} of ${college.essays.length} finished`}
              action={college.id ? (
                <LinkButton size="sm" variant="ghost" icon="essayPlanning" prefetch={false}
                  href={`/student-essays/planning?college=${encodeURIComponent(college.id)}`}>Plan</LinkButton>
              ) : undefined}>
              <EssayRowList rows={college.essays.map((essay) => {
                const typeLabel = ESSAY_TYPE_LABELS[essay.essay_type] ?? essay.essay_type;
                return {
                  id: essay.id, href: `/student-essays/${essay.id}`, title: essay.title || typeLabel,
                  detail: essay.title ? typeLabel : null, status: essay.status,
                  words: countWords(essay.body), limit: resolveWordLimit(essay), comments: essay.open_comment_count,
                };
              })} />
            </SectionCard>
          ))}
          {!byCollege && groups.map((group) => (
            <section key={group.key} aria-labelledby={`essays-${group.key}`}>
              <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                <IconTile icon={GROUP_STYLE[group.key].icon} tone={GROUP_STYLE[group.key].tone} size="sm" />
                <h2
                  id={`essays-${group.key}`} className="subsection-title scroll-mt-6"
                >
                  {group.title}{" "}
                  <span className="font-normal text-gray-500">
                    ({group.essays.length})
                  </span>
                </h2>
                <p className="text-sm text-gray-600">{group.description}</p>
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
                      <div
                        className={cn(
                          "accent-card relative transition-shadow hover:shadow-lift focus-within:shadow-lift",
                          TONE_EDGE[GROUP_STYLE[group.key].tone]
                        )}
                      >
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

                          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-gray-600">
                            <span className="flex items-center gap-2">
                              {limit ? <WordMeter count={wordCount} limit={limit} className="w-24" /> : null}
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
                            </span>
                            {essay.open_comment_count > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-warning-50 px-2 py-0.5 font-medium text-warning-800 ring-1 ring-inset ring-warning-200">
                                <Icon name="messages" className="h-3.5 w-3.5" />
                                {essay.open_comment_count}{" "}
                                {essay.open_comment_count === 1
                                  ? "comment"
                                  : "comments"}{" "}
                                waiting on you
                              </span>
                            )}
                            <span className="ml-auto">Updated {formatDate(essay.updated_at)}</span>
                          </div>
                        </CardContent>
                      </div>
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
