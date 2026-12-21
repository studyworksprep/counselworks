import { SectionCard } from "@/components/cards/section-card";
import { ArrowLink } from "@/components/ui/arrow-link";
import { categoryLabels, type OfficialFact } from "@/lib/colleges/official/types";

const date = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const label = "From the university";
const summary = "cursor-pointer rounded py-2 text-sm font-semibold text-primary-700 focus-visible:outline-2 focus-visible:outline-offset-2";

// The parent supplies only approved facts for this campus. Keep routes into
// majors and award terms here for research, away from the result cards.
export function OfficialFacts({ facts, compact }: { facts?: readonly OfficialFact[]; compact?: boolean }) {
  if (!facts?.length) return null;
  const groups = (
    <div className="divide-y divide-gray-200 text-sm [overflow-wrap:anywhere]">
      {Object.entries(categoryLabels).map(([category, title]) => {
        const entries = facts.filter((fact) => fact.category === category);
        if (!entries.length) return null;
        return (
          <details key={category}>
            <summary className={summary}>{title}</summary>
            <ul className="space-y-4 pb-3">
              {entries.map((fact) => (
                <li className="space-y-1.5" key={fact.id}>
                  <p className="font-semibold text-ink-900">{fact.title}</p>
                  <p className="leading-relaxed text-gray-700">{fact.summary}</p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <ArrowLink external href={fact.url} aria-label={fact.title + " source (new tab)"}>Official source</ArrowLink>
                    <span className="meta">{fact.academicYear && fact.academicYear + " · "}Checked {date.format(new Date(fact.checkedAt))}</span>
                  </div>
                </li>
              ))}
            </ul>
          </details>
        );
      })}
    </div>
  );
  if (compact) return <details><summary className={summary}>{label}</summary>{groups}</details>;
  return <SectionCard title={label} icon="catalog" headingId="official-facts">{groups}</SectionCard>;
}
