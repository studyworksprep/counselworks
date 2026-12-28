import { UniversityRankings } from "@/components/colleges/university-rankings";
import type { UniversityRankingLink } from "@/lib/colleges/rankings/publishers";
import { SectionCard } from "@/components/cards/section-card";
import { ArrowLink } from "@/components/ui/arrow-link";
import { rankingsFor } from "@/lib/colleges/rankings";
import { editionKey, position, type Ranking, type RankingSeries } from "@/lib/colleges/rankings/catalog";
import { formatCalendarDate } from "@/lib/utils";

const summary = "cursor-pointer rounded-md py-2 font-semibold text-primary-700 focus-visible:outline-2 focus-visible:outline-offset-2";
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

function Method({ method, ranking }: { method: Ranking["method"]; ranking?: Ranking }) {
  return (
    <div className="space-y-3 pb-3 pt-1 leading-relaxed text-gray-700">
      <p>{method.explanation}</p>
      {method.weights && (
        <dl className="divide-y divide-gray-200 rounded-lg bg-gray-50 px-3">
          {Object.entries(method.weights).map(([label, weight]) => (
            <div key={label} className="flex items-baseline justify-between gap-3 py-1.5">
              <dt>{label}</dt>
              <dd className="font-semibold tabular-nums text-ink-900">{weight}%</dd>
            </div>
          ))}
        </dl>
      )}
      <p>{method.takeaway}</p>
      {ranking && <p className="meta">{ranking.attribution}{ranking.result.printedPage && `, p. ${ranking.result.printedPage}.`}</p>}
      <p className="meta">Published {formatCalendarDate(method.published)} · Checked {formatCalendarDate(method.verified)}</p>
      <div className="flex flex-wrap gap-2">
        <ArrowLink external href={method.source}>
          {ranking?.method.series === "herd" ? "Source table (Excel)" : "View publisher’s list"}
        </ArrowLink>
        <ArrowLink external href={method.methodology}>How it’s calculated</ArrowLink>
      </div>
    </div>
  );
}

function Result({ item, comparison }: { item: Ranking; comparison?: boolean }) {
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 font-semibold text-ink-900">
        {!comparison && <span>{item.method.title}</span>}
        <span className="tabular-nums">{position(item)}</span>
      </div>
      {!comparison && <p className="meta">{item.method.provider} · {item.method.edition}</p>}
      {item.valueUnit === "USD" && item.result.value !== undefined && (
        <p className="tabular-nums text-gray-700">
          {dollars.format(item.result.value)}{item.result.estimated && " (estimated by NCSES)"}
        </p>
      )}
      {Object.entries(item.result.components ?? {}).map(([label, value]) => (
        <p key={label}>{label} · {value.toLocaleString("en-US")}</p>
      ))}
    </div>
  );
}

export function RankingDetails({ current, history, comparison }: RankingSeries & { comparison?: boolean }) {
  return (
    <div className="text-sm" data-ranking-series={current.method.series}>
      <Result item={current} comparison={comparison} />
      {current.method.series === "herd" && (
        <p className="mt-1 text-gray-700">Research spending alone doesn’t measure undergraduate teaching quality.</p>
      )}
      <details>
        <summary className={summary}>How to read this rank</summary>
        <Method method={current.method} ranking={current} />
      </details>
      {history.length > 0 && (
        <details>
          <summary className={summary}>Earlier editions</summary>
          {history.map((item) => (
            <div className="pt-2" key={item.method.edition}>
              <Result item={item} />
              <Method method={item.method} ranking={item} />
            </div>
          ))}
        </details>
      )}
    </div>
  );
}

function additional({ current }: RankingSeries) {
  return current.method.series.startsWith("usnews-undergraduate-") ||
    current.method.series.startsWith("usnews-social-mobility-");
}

// All three roles see the same campus facts in an authorized workspace.
// Publisher guides describe an edition and imply no result for this campus.
export function CollegeRankings({ unitId, compact = false, links = [] }: {
  unitId: number | null; compact?: boolean; links?: readonly UniversityRankingLink[];
}) {
  const announcements = links.filter((link) => link.unitId === unitId);
  const { rankings, guides } = rankingsFor(unitId);
  if (!rankings.length && !guides.length && !announcements.length) return null;
  const more = rankings.filter(additional);
  const display = (item: RankingSeries) => (
    <div className="py-2 first:pt-0" key={editionKey(item.current.method)}>
      <RankingDetails {...item} />
    </div>
  );
  const body = (
    <div className="divide-y divide-gray-200 text-sm [overflow-wrap:anywhere]">
      {rankings.filter((item) => !additional(item)).map(display)}
      {more.length > 0 && (
        <details className="py-1">
          <summary className={summary}>More U.S. News rankings ({more.length})</summary>
          <div className="divide-y divide-gray-200 pt-2">{more.map(display)}</div>
        </details>
      )}
      <UniversityRankings links={announcements} compact={compact} />
      {guides.length > 0 && (
        <div className="pt-3 first:pt-0">
          <p className="font-semibold text-ink-900">Look up rankings on publisher sites</p>
          <ul aria-label="Publisher ranking lists" className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
            {guides.map((method) => (
              <li key={editionKey(method)} className="max-w-full">
                <ArrowLink external href={method.source} className="max-w-full rounded-md bg-transparent px-0 ring-0 hover:bg-transparent hover:underline">
                  {method.provider}{method.program && " · " + method.title}
                </ArrowLink>
              </li>
            ))}
          </ul>
          <details className="pt-1">
            <summary className={summary}>Compare ranking methods</summary>
            <div className="divide-y divide-gray-100">
              {guides.map((method) => (
                <details key={editionKey(method)}>
                  <summary className={summary}>
                    {method.provider} · {method.edition}
                    <span className="block pl-4 font-normal text-gray-700">{method.title}</span>
                  </summary>
                  <Method method={method} />
                </details>
              ))}
            </div>
          </details>
        </div>
      )}
    </div>
  );
  if (compact) return (
    <details className="surface px-5 py-2">
      <summary className={summary}>College rankings and methods</summary>
      <div className="max-w-2xl py-3">{body}</div>
    </details>
  );
  return (
    <SectionCard title="Rankings and methods" icon="reports" headingId="college-rankings">{body}</SectionCard>
  );
}
