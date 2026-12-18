import Link from "next/link";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { ArrowLink } from "@/components/ui/arrow-link";
import { LinkButton } from "@/components/ui/link-button";
import { StatusChip } from "@/components/ui/status-chip";
import { pairHref, profileHref, similarHref } from "@/lib/colleges/research-links";
import type { ExploreCollege, getStudentResearch } from "@/lib/db/queries";

type Props = {
  source: ExploreCollege;
  back: string;
  alternatives: NonNullable<Awaited<ReturnType<typeof getStudentResearch>>>["alternatives"];
};

export function SimilarColleges({ source, back, alternatives }: Props) {
  const from = similarHref(source.id, back);
  return (
    <SectionCard title="Similar colleges" icon="colleges" headingId="similar-colleges"
      action={<ArrowLink prefetch={false} href={profileHref(source.id, back)}>Close</ArrowLink>}>
      {!alternatives.length ? (
        <SectionEmpty>
          We couldn’t find a new school with enough in common and a clear difference in price, setting or admit rate.{" "}
          <Link className="link" href="/student-explore?page=1" prefetch={false}>Browse the catalog</Link>
        </SectionEmpty>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-gray-700">
            Each school shares at least two features with {source.name}. The first value is for the new school.
          </p>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {alternatives.map(({ college, label, difference, shared }) => {
              const preference = college.fitComparisons.find((item) => item.status === "match");
              const mismatch = college.fitComparisons.find((item) => item.status === "mismatch");
              const checks = college.unverifiedRequirements;
              return (
                <article key={college.id} className="tile-box flex min-w-0 flex-col gap-3 p-4 text-sm text-gray-700">
                  <div>
                    <h3 className="subsection-title">
                      <Link href={profileHref(college.id, from)} prefetch={false} className="link">{college.name}</Link>
                    </h3>
                    <p className="meta">{[college.city, college.state_region].filter(Boolean).join(", ")}</p>
                  </div>
                  <div className="inset">
                    <p className="eyebrow">{label}</p>
                    <p className="mt-1 text-lg font-bold tabular-nums text-ink-900">{difference}</p>
                  </div>
                  <div>
                    <p className="eyebrow">In common</p>
                    <ul className="mt-1 list-disc space-y-1 pl-4">
                      {shared.slice(0, 2).map((item) => <li key={item}>{item}</li>)}
                    </ul>
                  </div>
                  {preference && <p><strong>Matches your interview</strong> · {preference.reason}</p>}
                  {mismatch && <p><strong>Outside your preferences</strong> · {mismatch.reason}</p>}
                  {!!checks.length && (
                    <div className="space-y-1">
                      <StatusChip tone="attention">Requirements to check</StatusChip>
                      <ul className="list-disc space-y-1 pl-4">
                        {checks.map((reason, i) => <li key={i}>{reason}</li>)}
                      </ul>
                    </div>
                  )}
                  <div className="mt-auto">
                    <LinkButton size="sm" variant="outline" prefetch={false} href={pairHref(source.id, college.id, from)}>
                      Compare both
                    </LinkButton>
                  </div>
                </article>
              );
            })}
          </div>
          <p className="meta">
            Public colleges report in-state average net prices. Check your own costs with each college’s calculator.
            An overall admit rate can’t predict your chances.
          </p>
        </div>
      )}
    </SectionCard>
  );
}
