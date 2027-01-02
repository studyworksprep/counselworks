import { UniversityRankings } from "@/components/colleges/university-rankings";
import { PriorityDetails } from "@/components/colleges/priority-details";
import { OfficialFacts } from "@/components/colleges/official-facts";
import Link from "next/link";
import { ClassSizes, FirstYearAid } from "@/components/colleges/cds-facts";
import { cdsFor } from "@/lib/colleges/cds";
import { RankingDetails } from "@/components/colleges/college-rankings";
import { editionKey, type RankingSeries } from "@/lib/colleges/rankings/catalog";
import { rankingsFor } from "@/lib/colleges/rankings";
import type { ReactNode } from "react";
import { ArrowLink } from "@/components/ui/arrow-link";
import { StatusChip } from "@/components/ui/status-chip";
import { SaveCollegeButton } from "@/components/colleges/private-college-note";
import { pct, usd } from "@/components/colleges/portal-college-card";
import { settingLabel } from "@/lib/colleges/ipeds-locale";
import { DIRECTORY_YEAR, programsFor, PROGRAM_YEAR, supplementalMajors } from "@/lib/colleges/ipeds-programs";
import { calculatorFor, websiteFor } from "@/lib/colleges/research";
import { profileHref, resultsHref } from "@/lib/colleges/research-links";
import { fieldMatch } from "@/lib/colleges/field-match";
import type { ExploreCollege, getStudentResearch } from "@/lib/db/queries";
import { formatDate, humanizeToken } from "@/lib/utils";

type School = NonNullable<Awaited<ReturnType<typeof getStudentResearch>>>["schools"][number];

export function ResearchLinks({ college }: { college: ExploreCollege }) {
  const site = websiteFor(college.website_url);
  const calculator = calculatorFor(college.scorecard_id);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {site && <ArrowLink external href={site} aria-label={`College website for ${college.name} (new tab)`}>College website</ArrowLink>}
      {calculator && <ArrowLink external href={calculator} aria-label={`Net price calculator for ${college.name} (new tab)`}>Net price calculator</ArrowLink>}
      {college.scorecard_id && <ArrowLink external href={`https://collegescorecard.ed.gov/school/?${college.scorecard_id}`}
        aria-label={`College Scorecard for ${college.name} (new tab)`}>College Scorecard</ArrowLink>}
      {!site && !college.scorecard_id && <span className="meta">No website on file</span>}
    </div>
  );
}

export function FitEvidence({ college, compact = false }: { college: ExploreCollege; compact?: boolean }) {
  const rows = college.fitComparisons.filter((item) => item.status !== "flexible");
  const required = rows.filter((item) => item.importance === "requirement");
  const others = rows.filter((item) => item.importance !== "requirement" &&
    (!compact || item.status === "match" || item.status === "mismatch")
  );
  function evidence(items: typeof rows) {
    return (
      <ul className="divide-y divide-gray-100">
        {items.map(({ questionKey, reason, status }, index) => (
          <li key={questionKey + index} className="space-y-1 py-2 text-sm text-gray-700">
            {status === "match" ? <StatusChip tone="active">Matches</StatusChip>
              : status === "mismatch" ? <StatusChip tone="problem">Differs</StatusChip>
              : <StatusChip tone="attention">Check with the college</StatusChip>}
            <p>{reason}</p>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <div className="space-y-2">
      {!compact && <PriorityDetails priorities={college.priorities} />}
      {required.length > 0 ? (
        <div>
          {!compact && <p className="eyebrow">Your requirements</p>}
          {evidence(required)}
        </div>
      ) : <p className="meta">No must-haves to compare yet.</p>}
      {college.factors.length > 0 && (
        <details open={!compact}>
          <summary className="cursor-pointer py-1 text-sm font-semibold text-ink-900">What else influenced the results</summary>
          <ul className="list-disc space-y-1 pl-4 text-sm text-gray-700">
            {college.factors.map((reason) => <li key={reason}>{reason}</li>)}
          </ul>
        </details>
      )}
      {others.length > 0 && (
        <details open={!compact && !required.length}>
          <summary className="cursor-pointer py-1 text-sm font-semibold text-ink-900">Other preferences ({others.length})</summary>
          {evidence(others)}
        </details>
      )}
      {!compact && <ArrowLink href="/student-interview">Review interview answers</ArrowLink>}
    </div>
  );
}

export function StudyFields({ college, compact = false }: { college: ExploreCollege; compact?: boolean }) {
  const additions = new Set(supplementalMajors(college.scorecard_id, college.officialFacts).map((s) => s.title));
  const fields = programsFor(college.scorecard_id, college.officialFacts).sort((a, b) => a.localeCompare(b));
  if (!fields.length) return <p className="meta">Ask the college for its current program list.</p>;
  const list = (titles: string[]) => (
    <ul className={compact ? "space-y-2 py-2" : "mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2"}>
      {titles.map((title) => (
        <li key={title} className="text-sm">
          <Link prefetch={false} href={resultsHref("", 1, { field: title.slice(0, 100) })}
            className="text-primary-700 underline underline-offset-2 hover:text-primary-900">{title}</Link>
          {additions.has(title) && <span className="meta ml-1">University website</span>}
        </li>
      ))}
    </ul>
  );
  const visible = compact ? 0 : 8;
  return (
    <>
      {visible > 0 && list(fields.slice(0, visible))}
      {fields.length > visible && (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer py-1 font-semibold text-ink-900">
            {compact ? `View ${fields.length} programs` : `Show ${fields.length - visible} more`}
          </summary>
          {list(fields.slice(visible))}
        </details>
      )}
    </>
  );
}

export function DataNotes() {
  return (
    <div className="space-y-2 text-sm leading-relaxed text-gray-700">
      <p><strong>Reading the costs.</strong> Tuition covers instruction. Average annual net price reflects costs after grants and scholarships.
        Public colleges report an in-state average. Use the college’s calculator or contact financial aid for your own estimate.</p>
      <p><strong>Sources.</strong> U.S. Department of Education College Scorecard and IPEDS. Colleges reported bachelor’s programs
        for {PROGRAM_YEAR}, including programs with no graduates. A missing entry can mean the college uses a different program name.
        A reviewed university page can confirm an additional program. Older degree records can suggest related fields. Confirm current prices with the college.</p>
      <p>Campus settings use the IPEDS {DIRECTORY_YEAR} directory. Large cities have at least 250,000 residents.
        Midsize cities have 100,000 to 249,999 residents. Small cities have fewer than 100,000.
        Admissions and earnings are historical group figures.</p>
      <p>Common Data Set (CDS) class figures count sections, so a few large lectures may serve many students.
        For matching, a majority under 20 supports a small-class preference. A mix means at least 20% under 20 and
        at least 5% with 50 or more. Check the format in your major. Aid averages depend on the recipients in each report.</p>
      <ArrowLink external href="https://nces.ed.gov/ipeds/datacenter/DataFiles.aspx?gotoReportId=7">IPEDS source files</ArrowLink>
    </div>
  );
}

type Row = [string, (c: ExploreCollege) => ReactNode, key?: string];

const facts: Row[] = [
  ["Location", (c) => [c.city, c.state_region].filter(Boolean).join(", ") || "—"],
  ["Setting", (c) => settingLabel(c) ?? "—"],
  ["Institution", (c) => c.institution_type ? humanizeToken(c.institution_type) : "—"],
  ["Undergraduates", (c) => c.undergraduate_size?.toLocaleString("en-US") ?? "—"],
  ["Average annual net price", (c) => usd(c.net_price_avg)],
  ["In-state tuition", (c) => usd(c.tuition_in_state)],
  ["Out-of-state tuition", (c) => usd(c.tuition_out_state)],
  ["Graduation rate", (c) => pct(c.graduation_rate)],
  ["Median earnings 10 years after entry", (c) => usd(c.earnings_median_10yr)],
  ["Admit rate", (c) => pct(c.acceptance_rate)],
  ["Average SAT", (c) => c.sat_avg ?? "—"],
  ["Average ACT", (c) => c.act_avg ?? "—"],
  ["Scorecard last synced", (c) => c.scorecard_synced_at ? formatDate(c.scorecard_synced_at) : "—"],
];

export function CampusFacts({ college }: { college: ExploreCollege }) {
  return (
    <dl className="divide-y divide-gray-100 text-sm">
      {facts.map(([label, value]) => (
        <div key={label} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2">
          <dt className="text-gray-600">{label}</dt>
          <dd className="font-semibold tabular-nums text-ink-900">{value(college)}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ComparisonTable({ schools, from, field }: { schools: School[]; from: string; field?: string }) {
  // Keep each provider, program and peer group on its own row. No empty
  // rankings row when none of the selected campuses has a published result.
  const groups = new Map<string, { label: string; results: Map<string, RankingSeries> }>();
  for (const { college } of schools) {
    for (const ranking of rankingsFor(college.scorecard_id).rankings) {
      const { provider, title, edition } = ranking.current.method;
      const label = [title, provider, edition].join(" · ");
      const key = editionKey(ranking.current.method);
      const group = groups.get(key) ?? { label, results: new Map<string, RankingSeries>() };
      group.results.set(college.id, ranking);
      groups.set(key, group);
    }
  }
  const rankings = Array.from(groups, ([key, { label, results }]): Row => [label, (c) => {
    const item = results.get(c.id);
    return item ? <RankingDetails {...item} comparison /> : "—";
  }, key]);
  const cds = schools.map(({ college }) => cdsFor(college.scorecard_id));
  const extra: Row[] = [];
  const announcements = new Map(schools.map(({ college }) => [college.id, college.rankingLinks]));
  if (schools.some(({ college }) => college.rankingLinks?.length)) {
    extra.push(["Ranking announcements", (c) => {
      const links = announcements.get(c.id);
      return links?.length ? <UniversityRankings links={links} compact /> : "—";
    }]);
  }
  if (schools.some(({ college }) => college.officialFacts?.length)) {
    extra.push(["University research", (c) => c.officialFacts?.length ? <OfficialFacts facts={c.officialFacts} compact /> : "—"]);
  }
  if (cds.some((data) => data?.classes)) extra.push(["Class sizes", (c) => <ClassSizes unitId={c.scorecard_id} />]);
  if (cds.some((data) => data?.aid)) extra.push(["Financial aid", (c) => <FirstYearAid unitId={c.scorecard_id} />]);
  const rows: Row[] = [
    ...(field ? [["Field matching “" + field + "”", (c: ExploreCollege) => {
      const match = fieldMatch(c, field);
      return match ? (match.exact ? match.title : "Related · " + match.title) : "Check with the college";
    }] as Row] : []),
    ...facts.slice(0, 4),
    ["Bachelor’s programs", (c) => <StudyFields college={c} compact />],
    ...facts.slice(4, -1),
    ["Your requirements", (c) => <FitEvidence college={c} compact />],
    ...extra,
    ...rankings,
    ["Official resources", (c) => <ResearchLinks college={c} />],
    facts[facts.length - 1],
  ];
  return (
    <div className="surface max-h-[72dvh] overflow-auto" tabIndex={0} role="region" aria-label="College comparison table">
      <table className="w-full table-fixed border-separate border-spacing-0 text-left text-sm [overflow-wrap:anywhere]"
        style={{ minWidth: `${8 + schools.length * 13}rem` }}>
        <caption className="sr-only">Selected colleges and their reported data</caption>
        <thead>
          <tr>
            <th scope="col" className="sticky left-0 top-0 z-30 w-32 bg-ink-900 p-3 text-white">Compare</th>
            {schools.map(({ college, saved, entry }) => (
              <th scope="col" key={college.id} className="sticky top-0 z-20 space-y-2 border-b border-gray-200 bg-white p-3 align-top">
                <Link prefetch={false} className="block text-base font-semibold text-primary-700 underline underline-offset-2"
                  href={profileHref(college.id, from)}>{college.name}</Link>
                {entry ? <ArrowLink prefetch={false} href={`/student-applications/college/${entry.id}`}>{entry.removed ? "Removed" : "On your list"}</ArrowLink>
                  : <SaveCollegeButton collegeId={college.id} saved={saved} />}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, value, key]) => (
            <tr key={key ?? label} className="odd:bg-gray-50">
              <th scope="row" className="sticky left-0 z-10 w-32 border-b border-gray-100 bg-gray-100 p-3 align-top font-medium text-ink-900">{label}</th>
              {schools.map(({ college }) => (
                <td key={college.id} className="border-b border-gray-100 p-3 align-top tabular-nums text-ink-900">{value(college)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
