import { PROGRAM_YEAR } from "@/lib/colleges/ipeds-programs";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { Icon } from "@/components/ui/icon";
import { REGIONS, SETTINGS, SIZES, filterParams, type StudentFilters } from "@/lib/colleges/student-filters";

type Props = {
  search: string;
  filters: StudentFilters;
  browsing: boolean;
};

function Choice({ name, label, choices, value }: {
  name: string;
  label: string;
  choices: Record<string, string>;
  value?: string;
}) {
  return (
    <div className="min-w-0">
      <label className="field-label" htmlFor={name}>{label}</label>
      <select className="field w-full" id={name} name={name} defaultValue={value ?? ""}>
        <option value="">Any</option>
        {Object.entries(choices).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </div>
  );
}

function Threshold({ name, label, value }: {
  name: "net" | "grad" | "earnings";
  label: string;
  value?: number;
}) {
  return (
    <div className="min-w-0">
      <label className="field-label" htmlFor={name}>{label}</label>
      <input id={name} name={name} type="number" inputMode="numeric" min={0} max={name === "grad" ? 100 : 1000000}
        className="field w-full" defaultValue={value ?? ""} placeholder="Any" aria-describedby="filter-data" />
    </div>
  );
}

export function StudentSearchForm({ search, filters, browsing }: Props) {
  const active = filterParams(filters);
  const count = Object.keys(active).length;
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
        <Button type="submit" icon="search">Search</Button>
        {(!browsing || search || count > 0) && (
          <LinkButton variant="outline" prefetch={false} href="/student-explore?page=1#search-colleges">Browse all</LinkButton>
        )}
      </div>
      <p className="meta mt-2" id="field-help">
        Leave the college name blank to search by field. Results include related programs from IPEDS {PROGRAM_YEAR} and reviewed university sources.
      </p>
      <div className="mt-3">
        <details className="min-w-0" open={count > (filters.field ? 1 : 0)}>
          <summary className="inline-flex cursor-pointer list-none items-center gap-2 rounded-[10px] border border-gray-300 bg-white px-3 py-1.5 text-sm font-semibold text-ink-800 shadow-sm hover:border-primary-300 hover:bg-primary-50 [&::-webkit-details-marker]:hidden">
            <Icon name="filter" className="h-4 w-4" />
            Filters
            {count > 0 && <span className="rounded-full bg-primary-100 px-2 text-xs font-bold text-primary-800">{count}</span>}
            <span className="font-normal text-gray-600">Campus, cost and outcomes</span>
          </summary>
          <div className="mt-2 space-y-3 rounded-xl border border-gray-200 bg-white px-4 py-3">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <Choice name="region" label="Region" choices={REGIONS} value={filters.region} />
              <Choice name="setting" label="Campus setting" choices={SETTINGS} value={filters.setting} />
              <Choice name="size" label="Undergraduates" choices={SIZES} value={filters.size} />
              <Threshold name="net" label="Max. annual average net price ($)" value={filters.net} />
              <Threshold name="grad" label="Min. graduation rate (%)" value={filters.grad} />
              <Threshold name="earnings" label="Min. median earnings 10 years after entry ($)" value={filters.earnings} />
            </div>
            <p className="meta" id="filter-data">
              Average net price reflects costs after grants and scholarships. Public colleges report in-state averages.
              Your cost may differ. A filter excludes schools missing that information.
            </p>
            <Button type="submit" size="sm">Apply filters</Button>
          </div>
        </details>
        {count > 0 && (
          <LinkButton className="mt-2" size="sm" variant="outline" prefetch={false} href={`/student-explore?${clear}#search-colleges`}>
            Clear filters
          </LinkButton>
        )}
      </div>
    </form>
  );
}
