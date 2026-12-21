import { ArrowLink } from "@/components/ui/arrow-link";
import { notFound } from "next/navigation";
import { getParentEssayById, getEssayDraftingContext } from "@/lib/db/queries";
import { PageShell } from "@/components/layout/page-shell";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { ESSAY_STATUS_AREA_TONES } from "@/lib/constants/essays";
import { EssayStatusHeader } from "@/components/essays/essay-status-header";
import { TONE_EDGE } from "@/components/ui/area-tones";
import { cn } from "@/lib/utils";
import { EssayPromptSource } from "@/components/essays/prompt-source";
import { EssayWritingContext } from "@/components/essays/essay-writing-context";
import { countWords } from "@/lib/essays/student-list";

/**
 * A parent's read-only view of an essay the student shared: the prompt,
 * then the draft set as a page to read.
 */
export default async function FamilyEssayPage({ params }: { params: Promise<{ id: string }> }) {
  const essay = await getParentEssayById((await params).id);
  if (!essay) notFound();
  const drafting = await getEssayDraftingContext(essay.id);
  const words = countWords(essay.body);
  return <PageShell title={essay.title || "Shared essay"} description="Shared with your family · Read only" icon="essays"
    actions={<><ArrowLink back prefetch={false} href={essay.student_college_id ? `/family-applications/college/${essay.student_college_id}` : "/family-essays"}>{essay.student_college_id ? "Back to college workspace" : "Back to shared essays"}</ArrowLink></>}>
    <div className="mx-auto max-w-3xl space-y-5">
      {drafting&&<EssayWritingContext data={drafting}/>}
      {essay.prompt_text && <SectionCard title="Prompt" icon="essayPlanning">
        <p className="inset whitespace-pre-wrap text-sm text-gray-800">{essay.prompt_text}</p>
        <div className="mt-3"><EssayPromptSource snapshot={essay.library_prompt_snapshot} compact /></div>
      </SectionCard>}
      {!essay.prompt_text && <EssayPromptSource snapshot={essay.library_prompt_snapshot} />}
      <section aria-label="Shared draft" className={cn("accent-card", TONE_EDGE[ESSAY_STATUS_AREA_TONES[essay.status] ?? "slate"])}>
        <EssayStatusHeader status={essay.status} portal meta={words > 0 ? `${words} words · Read only` : "Read only"} />
        <div className="px-5 py-5 sm:px-6">
          {essay.body
            ? <p className="whitespace-pre-wrap text-base leading-7 text-gray-900">{essay.body}</p>
            : <SectionEmpty>The shared draft is empty.</SectionEmpty>}
        </div>
      </section>
    </div>
  </PageShell>;
}
