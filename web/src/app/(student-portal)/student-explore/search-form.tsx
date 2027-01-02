import { PROGRAM_YEAR } from "@/lib/colleges/ipeds-programs";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { Icon } from "@/components/ui/icon";
import { REGIONS, SETTINGS, SIZES, filterParams, type StudentFilters } from "@/lib/colleges/student-filters";

type Props = {
  search: string;
  filters: StudentFilters;
  browsing: boolean;
  personalized: boolean;
  requirements: boolean;
  ruledOut: boolean;
  groups: Record<string, string>;
};

function Choice({ name, label, choices, value, empty = "Any" }: {
  name: string;
  label: string;
  choices: Record<string, string>;
  value?: string;
  empty?: string;
}) {
  return (
    <div className="min-w-0">
      <label className="field-label" htmlFor={name}>{label}</label>
      <select className="field w-full" id={name} name={name} defaultValue={value ?? ""}>
        <option value="">{empty}</option>
        {Object.entries(choices).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </div>
  );
}

function Threshold({ name, label, value }: {
  name: "net" | "grad" | "earnings" | "small" | "need" | "rankMax";
  label: string;
  value?: number;
}) {
  return (
    <div className="min-w-0">
      <label className="field-label" htmlFor={name}>{label}</label>
      <input id={name} name={name} type="number" inputMode="numeric" min={name === "rankMax" ? 1 : 0}
        max={name === "rankMax" ? 9999 : name === "net" || name === "earnings" ? 1000000 : 100}
        className="field w-full" defaultValue={value ?? ""} placeholder="Any" aria-describedby="filter-data" />
    </div>
  );
}

export function StudentSearchForm({ search, filters, browsing, personalized, requirements, ruledOut, groups }: Props) {
  const rankingAvailable = Object.keys(groups).length > 0;
  const orders: Record<string, string> = {};
  if (personalized) orders.fit = "Best fit";
  if (rankingAvailable) orders.rank = "U.S. News rank";
  orders.earnings = "Highest median earnings";
  orders.name = "College name (A–Z)";
  const active = filterParams(filters);
  const count = Object.keys(active).filter((k) => k !== "order" && k !== "major").length;
  const hasSearch = count > 0 || !!filters.order;
  const clear = new URLSearchParams({ page: "1" });
  if (search) clear.set("q", search);
  return (
    <form method="get" action="/student-explore#search-colleges" key={JSON.stringify([search, active])}>
      <input type="hidden" name="page" value="1" />
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 basis-52">
          <label htmlFor="explore-search" className="field-label">College name</label>
          <input id="explore-search" name="q" type="search" defaultValue={search}
            minLength={2} maxLength={150} className="field w-full" placeholder="Try UF, Miami or Tufts" />
        </div>
        <div className="min-w-0 flex-1 basis-52">
          <label htmlFor="study-area" className="field-label">Field of study</label>
          <input id="study-area" name="field" type="search" defaultValue={filters.field ?? ""}
            minLength={2} maxLength={100} className="field w-full" list="field-ideas" aria-describedby="field-help"
            placeholder="Try biology or computer science" />
          <datalist id="field-ideas">
            {["Accounting", "Biology", "Business", "Chemistry", "Communication", "Computer science", "Economics",
              "Education", "Engineering", "English", "Finance", "History", "Mathematics", "Nursing",
              "Political science", "Psychology", "Public health", "Sociology"].map((field) => (
              <option key={field} value={field} />
            ))}
          </datalist>
        </div>
        <div className="min-w-0 flex-1 basis-48">
          <Choice name="order" label="Sort by" choices={orders} value={filters.order} empty="Search relevance" />
        </div>
        <Button type="submit" icon="search">Search</Button>
        {(!browsing || search || hasSearch) && (
          <LinkButton variant="outline" prefetch={false} href="/student-explore?page=1#search-colleges">Browse all</LinkButton>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
        <label className="flex items-center gap-2 py-1 text-sm font-medium text-ink-800">
          <input type="checkbox" name="major" value="exact" defaultChecked={filters.major === "exact"} />
          Exact major only
        </label>
        <p className="meta" id="field-help">
          Includes related programs unless checked. Sources include IPEDS {PROGRAM_YEAR} and reviewed college websites.
        </p>
      </div>
      <div className="mt-3">
        <details className="min-w-0" open={count > (filters.field ? 1 : 0)}>
          <summary className="inline-flex cursor-pointer list-none items-center gap-2 rounded-[10px] border border-gray-300 bg-white px-3 py-1.5 text-sm font-semibold text-ink-800 shadow-sm hover:border-primary-300 hover:bg-primary-50 [&::-webkit-details-marker]:hidden">
            <Icon name="filter" className="h-4 w-4" />
            Filters
            {count > 0 && <span className="rounded-full bg-primary-100 px-2 text-xs font-bold text-primary-800">{count}</span>}
            <span className="font-normal text-gray-600">Campus, aid & more</span>
          </summary>
          <div className="mt-2 space-y-3 rounded-xl border border-gray-200 bg-white px-4 py-3">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Choice name="region" label="Region" choices={REGIONS} value={filters.region} />
              <Choice name="setting" label="Campus setting" choices={SETTINGS} value={filters.setting} />
              <Choice name="size" label="Undergraduates" choices={SIZES} value={filters.size} />
              <Threshold name="small" label="Min. % of class sections under 20 students" value={filters.small} />
              <Threshold name="need" label="Min. % of first-year need met on average" value={filters.need} />
              <Choice name="merit" label="Academic merit aid" choices={{ yes: "Evidence of merit awards" }} value={filters.merit} />
              <Threshold name="net" label="Max. annual average net price ($)" value={filters.net} />
              <Threshold name="grad" label="Min. graduation rate (%)" value={filters.grad} />
              <Threshold name="earnings" label="Min. median earnings 10 years after entry ($)" value={filters.earnings} />
              {(requirements || ruledOut) && (
                <Choice name="requirements" label="My stage 1 requirements" choices={requirements ? {
                  met: "All confirmed", open: "Still needs checking", conflict: "Conflict or ruled out",
                } : { conflict: "Ruled out" }} value={filters.requirements} />
              )}
            </div>
            {rankingAvailable && (
              <div className="space-y-2 border-t border-gray-200 pt-3">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="min-w-0 sm:col-span-2">
                    <Choice name="group" label="Ranked in a U.S. News list" choices={groups} value={filters.group} empty="All colleges" />
                  </div>
                  <Threshold name="rankMax" label="Top N in that list" value={filters.rankMax} />
                </div>
                <p className="meta">For a rank limit or sort without a list, we use the national university and liberal arts lists separately.
                  Only schools covered by our edition can match a rank filter.</p>
              </div>
            )}
            <p className="meta" id="filter-data">
              Filters require reported data. Class sizes are campus-wide. Need met covers first-year need-based aid recipients and can include loans.
              Public colleges report in-state net prices. Check your own costs and award eligibility.
            </p>
            <Button type="submit" size="sm">Apply filters</Button>
          </div>
        </details>
        {hasSearch && (
          <LinkButton className="mt-2" size="sm" variant="outline" prefetch={false} href={`/student-explore?${clear}#search-colleges`}>
            Clear filters
          </LinkButton>
        )}
      </div>
    </form>
  );
}
