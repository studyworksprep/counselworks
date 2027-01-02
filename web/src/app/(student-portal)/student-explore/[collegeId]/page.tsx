import { OfficialFacts } from "@/components/colleges/official-facts";
import { CdsFacts } from "@/components/colleges/cds-facts";
import { CollegeRankings } from "@/components/colleges/college-rankings";
import { PROGRAM_YEAR } from "@/lib/colleges/ipeds-programs";
import { notFound } from "next/navigation";
import { WrittenDealbreakers } from "../card-fit";
import { PageShell } from "@/components/layout/page-shell";
import { SectionCard } from "@/components/cards/section-card";
import { ArrowLink } from "@/components/ui/arrow-link";
import { LinkButton } from "@/components/ui/link-button";
import { CompareToggle } from "@/components/colleges/comparison-picker";
import { PrivateCollegeNoteEditor, SaveCollegeButton } from "@/components/colleges/private-college-note";
import { getCollegeWorkspace, getMyCollegeNote, getStudentResearch } from "@/lib/db/queries";
import type { CollegeWorkspaceData } from "@/lib/colleges/workspace";
import { researchBackLink, researchProgram, similarHref } from "@/lib/colleges/research-links";
import { COLLEGE_SUGGESTION_STATUS_LABELS } from "@/lib/constants/colleges";
import { ROUND_FULL_LABELS, STAGE_LABELS } from "@/lib/constants/applications";
import { formatCalendarDate } from "@/lib/utils";
import { SimilarColleges } from "../similar-colleges";
import { SuggestCollegeButton } from "../explore-actions";
import { CampusFacts, DataNotes, FitEvidence, ResearchLinks, StudyFields } from "../research-facts";

type Props = {
  params: Promise<{ collegeId: string }>;
  searchParams: Promise<{ from?: string | string[]; similar?: string | string[] }>;
};

function ApplicationFocus({ data }: { data: CollegeWorkspaceData }) {
  const { application, essays, list } = data;
  const base = `/student-applications/college/${list.id}`;
  const writing = essays.filter((essay) => !["approved", "final"].includes(essay.status));
  return (
    <SectionCard title="Your application" icon="applications" headingId="application-progress"
      action={<ArrowLink href={base}>Open workspace</ArrowLink>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="inset space-y-2 text-sm">
          <p className="eyebrow">Application deadline</p>
          {application ? (
            <>
              <p className="text-lg font-bold text-ink-900">
                {application.deadline_at ? formatCalendarDate(application.deadline_at) : "Date to confirm"}
                {application.deadline_at && application.deadline_source === "estimate" && " · Estimated"}
              </p>
              <p>{ROUND_FULL_LABELS[application.application_type] ?? application.application_type} · {STAGE_LABELS[application.stage] ?? application.stage}</p>
              {application.deadline_source === "estimate" && <p>Confirm the date with the college.</p>}
            </>
          ) : <p>Confirm the application round and deadline with your counselor.</p>}
          <ArrowLink href={base + "#tasks"}>Application tasks</ArrowLink>
        </div>
        <div className="inset space-y-2 text-sm">
          <p className="eyebrow">Writing</p>
          <p className="text-lg font-bold text-ink-900">
            {essays.length ? `${essays.length - writing.length} of ${essays.length} essays ready` : "Review writing requirements"}
          </p>
          {writing.slice(0, 3).map((essay) => (
            <div key={essay.id}><ArrowLink prefetch={false} href={`/student-essays/${essay.id}`}>{essay.title || "Open draft"}</ArrowLink></div>
          ))}
          <ArrowLink href={base + "#writing"}>All writing requirements</ArrowLink>
        </div>
      </div>
    </SectionCard>
  );
}

export default async function StudentResearchPage({ params, searchParams }: Props) {
  const [{ collegeId }, { from, similar }] = await Promise.all([params, searchParams]);
  const back = researchBackLink(from);
  const { field, major } = researchProgram(back);
  const expanded = similar === "1";
  const research = await getStudentResearch([collegeId], expanded ? { similar: true, field, major } : undefined);
  if (!research) notFound();
  const { college, entry, suggestion } = research.schools[0];
  const [saved, workspace] = await Promise.all([
    getMyCollegeNote(college.id),
    entry && !entry.removed ? getCollegeWorkspace(entry.id) : null,
  ]);
  const active = workspace?.surface === "student" && workspace.college.id === college.id
    && (workspace.application || ["applying", "applied"].includes(workspace.list.status));
  const canSuggest = research.unlocked && !entry && (!suggestion || ["withdrawn", "declined"].includes(suggestion.status));
  const backLabel = back.startsWith("/student-explore/compare?") ? "Back to comparison"
    : back.startsWith("/student-explore/") ? "Back to similar colleges"
    : back.startsWith("/student-applications/college/") ? "Back to workspace"
    : back.startsWith("/student-applications") ? "Back to my applications"
    : back.startsWith("/student-colleges") ? "Back to my colleges"
    : back.includes("?") ? "Back to results" : "Explore colleges";

  return (
    <PageShell title={college.name} icon="colleges"
      description={[college.city, college.state_region].filter(Boolean).join(", ") || "College research"}
      actions={<ArrowLink prefetch={false} href={back} back>{backLabel}</ArrowLink>}>
      <div className="space-y-5 [overflow-wrap:anywhere]">
        <div className="surface flex flex-wrap items-center gap-3 px-4 py-3">
          {entry ? (
            <LinkButton href={`/student-applications/college/${entry.id}`} variant="outline" size="sm">
              {entry.removed ? "Removed from list" : "College workspace"}
            </LinkButton>
          ) : <SaveCollegeButton collegeId={college.id} saved={Boolean(saved)} />}
          <CompareToggle collegeId={college.id} collegeName={college.name} />
          {!expanded && (
            <ArrowLink href={similarHref(college.id, back)} icon="search" prefetch={false}>Find similar colleges</ArrowLink>
          )}
          {suggestion && (
            <ArrowLink href={`/student-colleges?tab=counselor#suggestion-${suggestion.id}`}>
              {COLLEGE_SUGGESTION_STATUS_LABELS[suggestion.status]} · View message
            </ArrowLink>
          )}
          {canSuggest && <SuggestCollegeButton collegeId={college.id} collegeName={college.name} />}
        </div>
        {research.hasWrittenDealbreakers && <WrittenDealbreakers />}
        {active && workspace && <ApplicationFocus data={workspace} />}
        {expanded && <SimilarColleges source={college} back={back} alternatives={research.alternatives} />}
        <div className="grid items-start gap-5 lg:grid-cols-5">
          <div className="min-w-0 space-y-5 lg:col-span-3">
            <SectionCard title="Fields of study" icon="search" tone="violet" headingId="fields">
              <p className="text-sm text-gray-700">
                Bachelor’s programs · IPEDS {PROGRAM_YEAR} unless labeled otherwise. Choose a program to find other colleges.
              </p>
              <StudyFields college={college} />
              <div className="mt-4 border-t border-gray-100 pt-4"><ResearchLinks college={college} /></div>
            </SectionCard>
            <OfficialFacts facts={college.officialFacts} />
            <SectionCard title="How it fits" icon="interview" headingId="requirements">
              {research.unlocked ? <FitEvidence college={college} /> : (
                <div className="space-y-3 text-sm text-gray-700">
                  <p>Finish stage 1 to compare your requirements with this college and send suggestions to your counselor.</p>
                  <ArrowLink href="/student-interview">Continue stage 1</ArrowLink>
                </div>
              )}
            </SectionCard>
          </div>
          <div className="min-w-0 space-y-5 lg:col-span-2">
            <SectionCard title="College facts" icon="colleges" headingId="college-facts">
              <CampusFacts college={college} />
              <p className="meta mt-2">A dash means data is unavailable.</p>
            </SectionCard>
            <CdsFacts unitId={college.scorecard_id} />
            <CollegeRankings unitId={college.scorecard_id} links={college.rankingLinks} />
            <SectionCard title="Private research" icon="documents" headingId="private-research">
              <p className="meta mb-3">Only you can see these notes. Saving a note also saves the college.</p>
              <PrivateCollegeNoteEditor collegeId={college.id} collegeName={college.name} saved={saved} removable={!entry} />
            </SectionCard>
          </div>
        </div>
        <DataNotes />
      </div>
    </PageShell>
  );
}
