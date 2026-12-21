import { CdsCredit } from "./cds-credit";
import { SectionCard } from "@/components/cards/section-card";
import { ArrowLink } from "@/components/ui/arrow-link";
import { cdsFor, editionLabel, sectionShares } from "@/lib/colleges/cds";

type Campus = { unitId: number | null };
const title = "Class sizes and financial aid";
const summary = "cursor-pointer rounded-md py-2 font-semibold text-primary-700 focus-visible:outline-2 focus-visible:outline-offset-2";
const bands = ["2–9", "10–19", "20–29", "30–39", "40–49", "50–99", "100+"];
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

function Source({ url, label }: { url: string; label: string }) {
  const quadfile = new URL(url).hostname.replace(/^www\./, "") === "quadfile.org";
  return (
    <div className="space-y-2 pb-2">
      <ArrowLink external href={url}>{label}</ArrowLink>
      {quadfile ? (
        <p className="meta"><CdsCredit /></p>
      ) : <p className="meta">Counselworks reviewed the college’s Common Data Set.</p>}
    </div>
  );
}

export function ClassSizes({ unitId }: Campus) {
  const classes = cdsFor(unitId)?.classes;
  if (!classes) return <>—</>;
  const { counts, edition, source } = classes;
  const { small, large, total } = sectionShares(counts);
  return (
    <div className="space-y-2 text-sm text-gray-700">
      <p className="font-semibold text-ink-900">Undergraduate sections · Fall {edition}</p>
      <dl className="stat-strip grid-cols-2 tabular-nums">
        <div><dt>Under 20 students</dt><dd>{small}</dd></div>
        <div><dt>50+ students</dt><dd>{large}</dd></div>
      </dl>
      <details>
        <summary className={summary}>See all class sizes</summary>
        <div className="space-y-3">
          <p>Each of the {total.toLocaleString("en-US")} sections counts once. A student’s own mix of classes can vary by major and year.</p>
          <dl className="space-y-1.5 tabular-nums">
            {counts.map((count, index) => (
              <div key={bands[index]} className="flex items-center gap-2">
                <dt className="w-12 shrink-0">{bands[index]}<span className="sr-only"> students</span></dt>
                <dd className="flex flex-1 items-center gap-2">
                  <span aria-hidden="true" className="h-2 flex-1 overflow-hidden rounded-full bg-primary-50">
                    <span className="block h-full rounded-full bg-primary-500" style={{ width: `${count / total * 100}%` }} />
                  </span>
                  <span className="min-w-10 text-right font-semibold">{count.toLocaleString("en-US")}<span className="sr-only"> sections</span></span>
                </dd>
              </div>
            ))}
          </dl>
          <Source url={source} label="Class size source" />
        </div>
      </details>
    </div>
  );
}

export function FirstYearAid({ unitId }: Campus) {
  const aid = cdsFor(unitId)?.aid;
  if (!aid) return <>—</>;
  const { year, estimated, needMet, needGrant, nonNeedCount, nonNeedGrant } = aid;
  const averages = [
    { label: "Average need met", value: needMet == null ? null : `${needMet}%` },
    { label: "Average need-based grant", value: needGrant == null ? null : dollars.format(needGrant) },
    { label: "Average institutional non-need grant", value: nonNeedGrant == null ? null : dollars.format(nonNeedGrant) },
  ].filter((row) => row.value != null);
  return (
    <div className="space-y-2 text-sm text-gray-700">
      <p className="font-semibold text-ink-900">
        First-year aid · {year ? editionLabel(year) : `CDS ${editionLabel(aid.edition)}`}{estimated && " (estimated)"}
      </p>
      {averages.length > 0 && (
        <dl className="space-y-1 tabular-nums">
          {averages.map(({ label, value }) => (
            <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-2">
              <dt>{label}</dt><dd className="font-bold text-ink-900">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {nonNeedCount != null && nonNeedGrant == null && (
        <p>{nonNeedCount.toLocaleString("en-US")} students without demonstrated need received institutional non-need grants.</p>
      )}
      {aid.academic && <p>The college listed academics among its criteria for non-need awards.</p>}
      {(averages.length > 0 || !year) && (
        <p className="meta">
          {averages.length > 0 && "Averages are for recipients. Your award may differ."}
          {!year && " The report may use estimates or prior-year figures."}
        </p>
      )}
      <details>
        <summary className={summary}>Aid details and source</summary>
        <div className="space-y-2">
          <p>These figures in the {editionLabel(aid.edition)} Common Data Set cover {aid.cohort.toLocaleString("en-US")} first-time, full-time first-year students.</p>
          {needMet != null && <p>Need met measures the share of demonstrated need covered on average for students receiving need-based aid. Aid can include loans and work-study.</p>}
          {nonNeedCount != null && (
            <p>
              {nonNeedGrant != null && `The college reported institutional non-need grants for ${nonNeedCount.toLocaleString("en-US")} students without demonstrated need. `}
              These grants exclude athletic awards and tuition benefits. Other criteria besides academic merit can apply.
            </p>
          )}
          <Source url={aid.source} label="Financial aid source" />
        </div>
      </details>
    </div>
  );
}

export function CdsFacts({ unitId, compact = false }: Campus & { compact?: boolean }) {
  const data = cdsFor(unitId);
  if (!data?.classes && !data?.aid) return null;
  const body = (
    <div className="divide-y divide-gray-200 [overflow-wrap:anywhere]">
      {data.classes && <ClassSizes unitId={unitId} />}
      {data.aid && <div className="pt-4 first:pt-0"><FirstYearAid unitId={unitId} /></div>}
    </div>
  );
  if (compact) return (
    <details className="surface px-5 py-2">
      <summary className={summary}>{title}</summary>
      <div className="max-w-lg py-3">{body}</div>
    </details>
  );
  return <SectionCard title={title} icon="colleges" headingId="cds-facts">{body}</SectionCard>;
}
