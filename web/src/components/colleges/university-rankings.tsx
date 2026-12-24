import { ArrowLink } from "@/components/ui/arrow-link";
import { rankingProviders, type RankingProvider, type UniversityRankingLink } from "@/lib/colleges/rankings/publishers";
import { formatDate } from "@/lib/utils";

const summary = "cursor-pointer rounded-md py-1.5 font-medium text-primary-700 focus-visible:outline-2 focus-visible:outline-offset-2";
const linkClasses = "max-w-full rounded-md bg-transparent px-0 ring-0 hover:bg-transparent hover:underline";

function Announcements({ links }: { links: readonly UniversityRankingLink[] }) {
  return links.map(({ provider, url, edition, topics, checkedAt }, i) => {
    return (
      <div key={edition + url}>
        <div className="flex flex-wrap items-baseline gap-x-3">
          <ArrowLink external href={url} className={linkClasses}>
            {rankingProviders[provider].name} · {edition}
            {links.length > 1 && " · Article " + (i + 1)}
          </ArrowLink>
          <span className="meta">Checked {formatDate(checkedAt)}</span>
        </div>
        {!!topics?.length && <p className="text-gray-700">{topics.join(" · ")}</p>}
      </div>
    );
  });
}

// Render only the approved sources for this campus. A publisher's overall
// methodology may differ from the methods for particular lists or years.
export function UniversityRankings({ links, compact = false }: {
  links: readonly UniversityRankingLink[];
  compact?: boolean;
}) {
  if (!links.length) return null;
  const groups = new Map<RankingProvider, Map<number, UniversityRankingLink[]>>();
  for (const link of links) {
    const editions = groups.get(link.provider) ?? new Map<number, UniversityRankingLink[]>();
    const articles = editions.get(link.edition) ?? [];
    articles.push(link);
    editions.set(link.edition, articles);
    groups.set(link.provider, editions);
  }
  return (
    <div className={compact ? "py-2 text-sm [overflow-wrap:anywhere]" : "py-3 text-sm [overflow-wrap:anywhere]"}>
      <p className="font-semibold text-ink-900">University announcements</p>
      <p className="mt-1 text-gray-700">Colleges choose which results to share. These highlights don’t affect your match.</p>
      <ul aria-label="University ranking announcements" className="mt-1 divide-y divide-gray-100">
        {[...groups].map(([provider, editions]) => {
          const { name, method, methodology } = rankingProviders[provider];
          const [latest, ...earlier] = [...editions.keys()].sort((a, b) => b - a);
          const articles = (edition: number) => (
            <Announcements key={edition} links={editions.get(edition)!.sort((a, b) => a.url.localeCompare(b.url))} />
          );
          return (
            <li key={provider} className={compact ? "py-1" : "py-2"}>
              {articles(latest)}
              <details>
                <summary className={summary}>How {name} evaluates colleges</summary>
                <p className="text-gray-700">{method} Criteria can vary by list and year.</p>
                <ArrowLink external href={methodology} className={linkClasses}>{name} methodology</ArrowLink>
              </details>
              {earlier.length > 0 && (
                <details>
                  <summary className={summary}>Earlier {name} announcements</summary>
                  {earlier.map(articles)}
                </details>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
