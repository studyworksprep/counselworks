"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { CollegeDiscoveryFilters, StaffDiscovery } from "@/lib/colleges/staff-discovery";
import { CollegePlanningTabs } from "@/components/colleges/college-planning-tabs";
import { AddToListButton } from "@/components/colleges/add-to-list-button";
import { PageShell } from "@/components/layout/page-shell";
import { SectionCard } from "@/components/cards/section-card";
import { DataTable, type Column } from "@/components/tables/data-table";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

type CollegeRow = StaffDiscovery["colleges"][number];

const path = "/college-planning/discover";
const rates = new Set(["acceptance_rate_min", "acceptance_rate_max", "graduation_rate_min"]);

function pct(v: number | null) { return v == null ? "—" : `${(v * 100).toFixed(0)}%`; }
function usd(v: number | null) { return v == null ? "—" : `$${v.toLocaleString()}`; }

export function DiscoverClient({
  colleges, filters, groups, states, sortOptions, sort, page, pageSize, total, rankingUnavailable, students,
}: StaffDiscovery & {
  students: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [showFilters, setShowFilters] = useState(true);
  const [compareList, setCompareList] = useState<Set<string>>(new Set());
  const activeFilters = Object.keys(filters).filter((key) => key !== "major").length;
  const hasRanks = Object.keys(groups).length > 0;
  const applied = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) applied.set(key, String(value));

  function toggleCompare(id: string) {
    setCompareList((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < 4) next.add(id);
      return next;
    });
  }

  function navigate(params: URLSearchParams, order: string, nextPage = 1) {
    if (order !== (params.has("search") ? "relevance" : "name")) params.set("sort", order);
    if (nextPage > 1) params.set("page", String(nextPage));
    const destination = params.size ? `${path}?${params}` : path;
    router.push(`${destination}#college-discovery-results`);
  }

  function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget)) {
      const text = String(value).trim();
      if (!text) continue;
      // Keep decimal boundaries inclusive when converting from percentages.
      params.set(key, rates.has(key) ? (Number(text) / 100).toFixed(10).replace(/\.?0+$/, "") : text);
    }
    if (!params.has("field")) params.delete("major");
    const order = !filters.search && params.has("search") && sort === "name" ? "relevance" : sort;
    navigate(params, order === "relevance" && !params.has("search") ? "name" : order);
  }

  function clearFilters() {
    router.push(path, { scroll: false });
  }

  function numberField(key: keyof CollegeDiscoveryFilters, label: string, placeholder: string, max = 10_000_000) {
    const saved = filters[key];
    const rate = rates.has(key);
    return (
      <Input
        id={`filter-${key}`}
        name={key}
        label={label}
        type="number"
        min={key === "rankMax" ? 1 : 0}
        max={rate ? 100 : max}
        step={rate ? "any" : 1}
        placeholder={placeholder}
        defaultValue={rate && saved != null ? Number((Number(saved) * 100).toFixed(8)) : saved ?? ""}
      />
    );
  }

  const columns: Column<CollegeRow>[] = [
    {
      key: "title",
      header: "College",
      render: (c) => (
        <div>
          <Link href={`/college-planning/${c.id}`} className="font-semibold text-gray-900 hover:text-primary-700 hover:underline">
            {c.name}
          </Link>
          <p className="meta">
            {[[c.city, c.state_region].filter(Boolean).join(", "), c.institution_type].filter(Boolean).join(" · ")}
          </p>
          {c.program && <p className="text-sm">{c.program.exact ? "Major" : "Related program"} · {c.program.title}</p>}
          {c.small && <p className="meta">{c.small} of sections under 20</p>}
          {c.need != null && <p className="meta">{c.need}% of need met on average</p>}
          {filters.merit && <p className="meta">Merit aid reported</p>}
          {sort === "earnings_desc" && <p className="meta">10-year earnings {usd(c.earnings_median_10yr)}</p>}
        </div>
      ),
    },
    { key: "accept", header: "Accept rate", align: "right", render: (c) => pct(c.acceptance_rate) },
    { key: "sat", header: "SAT", align: "right", render: (c) => c.sat_avg ?? "—" },
    { key: "act", header: "ACT", align: "right", render: (c) => c.act_avg ?? "—" },
    { key: "tuition", header: "Out-of-state tuition", align: "right", render: (c) => usd(c.tuition_out_state) },
    { key: "net", header: "Net price", align: "right", render: (c) => usd(c.net_price_avg) },
    { key: "grad", header: "Grad rate", align: "right", render: (c) => pct(c.graduation_rate) },
    { key: "size", header: "Students", align: "right", render: (c) => c.undergraduate_size?.toLocaleString() ?? "—" },
    {
      key: "compare",
      header: "Compare",
      render: (c) => (
        <input
          type="checkbox"
          aria-label={`Compare ${c.name}`}
          checked={compareList.has(c.id)}
          onChange={() => toggleCompare(c.id)}
          disabled={!compareList.has(c.id) && compareList.size >= 4}
          className="h-5 w-5"
        />
      ),
    },
    {
      key: "actions",
      header: "",
      render: (c) => <AddToListButton collegeId={c.id} collegeName={c.name} students={students} />,
    },
  ];
  if (hasRanks) columns.splice(1, 0, {
    key: "rank", header: "U.S. News", render: (c) => c.rankLabel ?? "—",
  });

  return (
    <PageShell
      title="Discover Colleges"
      description="Search the whole college catalog"
      actions={
        compareList.size >= 2 ? (
          <Button
            icon="viewBoard"
            onClick={() => router.push(`/college-planning/compare?ids=${[...compareList].join(",")}`)}
          >
            Compare ({compareList.size})
          </Button>
        ) : undefined
      }
    >
      <CollegePlanningTabs />
      <SectionCard
        title="Filters"
        icon="filter"
        headingId="college-filters"
        count={activeFilters ? `${activeFilters} on` : undefined}
        className="mb-6"
        action={
          <div className="flex gap-2">
            {activeFilters > 0 && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>Clear all</Button>
            )}
            <Button
              variant="outline"
              size="sm"
              aria-expanded={showFilters}
              aria-controls="college-filter-fields"
              onClick={() => setShowFilters(!showFilters)}
            >
              {showFilters ? "Hide" : "Show"}
            </Button>
          </div>
        }
      >
        <form id="college-filter-fields" key={applied.toString()} hidden={!showFilters} onSubmit={submitFilters} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              id="filter-search" name="search" type="search" label="College name" maxLength={120}
              placeholder="Name or initials" defaultValue={filters.search}
            />
            <Select
              id="filter-state" name="state" label="State" placeholder="Any state" defaultValue={filters.state}
              options={states.map((s) => ({ value: s, label: s }))}
            />
            <Select
              id="filter-type" name="institution_type" label="School type" placeholder="Any type"
              defaultValue={filters.institution_type}
              options={[
                { value: "Public", label: "Public" },
                { value: "Private nonprofit", label: "Private nonprofit" },
                { value: "Private for-profit", label: "Private for-profit" },
              ]}
            />
            <Select
              id="filter-setting" name="locale_type" label="Setting" placeholder="Any setting" defaultValue={filters.locale_type}
              options={["City", "Suburb", "Town", "Rural"].map((s) => ({ value: s, label: s }))}
            />
            <Input
              id="filter-field" name="field" label="Major" placeholder="e.g. Computer science"
              minLength={2} maxLength={100} defaultValue={filters.field}
            />
            <Select
              id="filter-major" name="major" label="Major match" placeholder="Include related programs"
              options={[{ value: "exact", label: "Exact only" }]} defaultValue={filters.major}
            />
            {hasRanks && (
              <>
                <Select
                  id="filter-group" name="group" label="U.S. News category" defaultValue={filters.group}
                  placeholder="All colleges (overall ranks)"
                  options={Object.entries(groups).map(([value, label]) => ({ value, label }))}
                />
                {numberField("rankMax", "Rank at most", "e.g. 50", 9999)}
              </>
            )}
          </div>
          {filters.field && <p className="meta">Major matches come from IPEDS and reviewed college websites.</p>}
          {hasRanks && (
            <p className="meta">
              Choose a category or set a rank limit to see only schools with a published rank in our catalog.
              Ties count. National universities and liberal arts colleges are ranked separately.
            </p>
          )}
          <details open={filters.small != null || filters.need != null || !!filters.merit || filters.net != null || filters.tuition_max != null}>
            <summary className="cursor-pointer font-semibold text-primary-700">Class size, cost and aid</summary>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {numberField("small", "Sections under 20 students, at least (%)", "e.g. 50", 100)}
              {numberField("need", "Average need met, at least (%)", "e.g. 90", 100)}
              <Select
                id="filter-merit" name="merit" label="Merit aid" placeholder="Any"
                options={[{ value: "yes", label: "Evidence of merit aid" }]} defaultValue={filters.merit}
              />
              {numberField("net", "Average net price at most ($)", "e.g. 25000", 1_000_000)}
              {numberField("tuition_max", "Out-of-state tuition at most ($)", "e.g. 50000")}
            </div>
            <p className="meta mt-3">
              The Common Data Set reports campus-wide class sizes and average need met for first-year aid recipients.
              Aid may include loans.
              Merit aid requires reported academic awards or a verified merit scholarship. Individual awards vary.
              Schools with missing data are excluded when a filter requires it.
            </p>
          </details>
          <details open={Object.keys(filters).some((key) => /^(sat|act|acceptance|graduation|enrollment)_/.test(key))}>
            <summary className="cursor-pointer font-semibold text-primary-700">Admissions, graduation and enrollment</summary>
            <div className="mt-3 grid grid-cols-2 gap-4 lg:grid-cols-4">
              {numberField("sat_min", "SAT at least", "e.g. 1200", 1600)}
              {numberField("sat_max", "SAT at most", "e.g. 1500", 1600)}
              {numberField("act_min", "ACT at least", "e.g. 25", 36)}
              {numberField("act_max", "ACT at most", "e.g. 34", 36)}
              {numberField("acceptance_rate_min", "Acceptance at least (%)", "e.g. 10")}
              {numberField("acceptance_rate_max", "Acceptance at most (%)", "e.g. 50")}
              {numberField("enrollment_min", "Students at least", "e.g. 5000")}
              {numberField("enrollment_max", "Students at most", "e.g. 30000")}
              {numberField("graduation_rate_min", "Graduation at least (%)", "e.g. 80")}
            </div>
          </details>
          <Button type="submit" icon="search">Apply filters</Button>
        </form>
      </SectionCard>

      <Card>
        <div id="college-discovery-results" className="toolbar flex scroll-mt-4 flex-wrap items-center gap-3">
          {rankingUnavailable && (
            <p className="meta w-full">The requested ranking is unavailable. Results use the other filters only.</p>
          )}
          <p role="status" className="text-sm text-gray-600">
            {total.toLocaleString()} college{total === 1 ? "" : "s"} found
          </p>
          <Select
            aria-label="Sort colleges"
            value={sort}
            onChange={(e) => navigate(new URLSearchParams(applied), e.target.value)}
            options={sortOptions}
            className="max-w-full sm:ml-auto sm:w-auto"
          />
          <p className="meta w-full" aria-live="polite">
            {compareList.size === 0
              ? "Tick two to four colleges to compare them."
              : `${compareList.size} selected to compare across pages.`}
            {compareList.size > 0 && (
              <Button variant="ghost" size="sm" onClick={() => setCompareList(new Set())}>Clear selection</Button>
            )}
          </p>
        </div>
        {colleges.length === 0 ? (
          <EmptyState
            icon={<Icon name="search" className="h-6 w-6" />}
            title="No colleges match"
            description="Try widening or clearing a filter."
            actionLabel="Clear all filters"
            onAction={clearFilters}
          />
        ) : (
          <DataTable
            responsiveCards
            columns={columns}
            data={colleges}
            keyExtractor={(c) => c.id}
            server={{
              page, pageSize, total, sort: null,
              onPageChange: (nextPage) => navigate(new URLSearchParams(applied), sort, nextPage),
              onSortChange: () => {},
            }}
          />
        )}
      </Card>
    </PageShell>
  );
}
