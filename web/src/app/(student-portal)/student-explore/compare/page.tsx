import { PROGRAM_YEAR } from "@/lib/colleges/ipeds-programs";
import { WrittenDealbreakers } from "../card-fit";
import { PageShell } from "@/components/layout/page-shell";
import { ArrowLink } from "@/components/ui/arrow-link";
import { Button } from "@/components/ui/button";
import { getStudentResearch } from "@/lib/db/queries";
import { comparisonIds, researchBackLink, researchField } from "@/lib/colleges/research-links";
import { parseFilters } from "@/lib/colleges/student-filters";
import { ComparisonTable, DataNotes } from "../research-facts";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function CollegeComparisonPage({ searchParams }: Props) {
  const query = await searchParams;
  const ids = comparisonIds(query.ids);
  const back = researchBackLink(query.from, false);
  const research = ids.length ? await getStudentResearch(ids) : null;
  const field = query.field === undefined ? researchField(back) : parseFilters({ field: query.field }).field;
  const params = new URLSearchParams({ ids: ids.join(","), from: back, field: field ?? "" });
  const from = `/student-explore/compare?${params}`;
  return (
    <PageShell title="Compare colleges" icon="colleges"
      description="Compare two to four colleges side by side. Return to your selection to switch schools."
      actions={<ArrowLink back prefetch={false} href={back}>Back to selection</ArrowLink>}>
      {!research ? (
        <div className="surface space-y-4 p-5">
          <h2 className="section-title">Choose two to four different colleges</h2>
          <p>One or more schools may be missing. Choose Compare on colleges you want to research.</p>
          <ArrowLink href="/student-explore?page=1">Browse colleges</ArrowLink>
        </div>
      ) : (
        <div className="min-w-0 space-y-4">
          {research.hasWrittenDealbreakers && <WrittenDealbreakers />}
          <form method="get" action="/student-explore/compare" className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="ids" value={ids.join(",")} />
            <input type="hidden" name="from" value={back} />
            <div className="min-w-0 flex-1 basis-56">
              <label className="field-label" htmlFor="compare-field">Check a field of study</label>
              <input className="field w-full" name="field" id="compare-field" type="search" minLength={2} maxLength={100}
                placeholder="Try engineering or psychology" defaultValue={field ?? ""} />
            </div>
            <Button type="submit">Check field</Button>
            <ArrowLink href="/student-explore">Explore colleges</ArrowLink>
          </form>
          <p className="meta">
            A dash means data is unavailable. Program results include related fields from IPEDS {PROGRAM_YEAR} and reviewed university sources.
            <span className="lg:hidden"> Scroll across to see every school.</span>
          </p>
          <ComparisonTable schools={research.schools} field={field} from={from} />
          <DataNotes />
        </div>
      )}
    </PageShell>
  );
}
