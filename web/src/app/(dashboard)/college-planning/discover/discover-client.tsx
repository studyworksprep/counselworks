"use client";

import { CollegePlanningTabs } from "@/components/colleges/college-planning-tabs";
import { useState, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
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

interface CollegeRow {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  state_region: string | null;
  acceptance_rate: number | null;
  sat_avg: number | null;
  act_avg: number | null;
  undergraduate_size: number | null;
  tuition_in_state: number | null;
  tuition_out_state: number | null;
  net_price_avg: number | null;
  graduation_rate: number | null;
  retention_rate: number | null;
  earnings_median_10yr: number | null;
  institution_type: string | null;
  locale_type: string | null;
  usnews_national_rank: number | null;
  usnews_liberal_arts_rank: number | null;
  usnews_business_rank: number | null;
  scorecard_synced_at: string | null;
}

function pct(v: number | null) { return v == null ? "—" : `${(v * 100).toFixed(0)}%`; }
function usd(v: number | null) { return v == null ? "—" : `$${v.toLocaleString()}`; }

const sortOptions = [
  { value: "name", label: "Name (A-Z)" },
  { value: "acceptance_rate_asc", label: "Acceptance Rate (Low to High)" },
  { value: "acceptance_rate_desc", label: "Acceptance Rate (High to Low)" },
  { value: "sat_desc", label: "SAT Average (High to Low)" },
  { value: "tuition_asc", label: "Tuition (Low to High)" },
  { value: "graduation_desc", label: "Graduation Rate (High to Low)" },
  { value: "rank_asc", label: "US News Rank (Best First)" },
  { value: "earnings_desc", label: "10yr Earnings (High to Low)" },
];

export function DiscoverClient({
  colleges,
  states,
  students,
}: {
  colleges: CollegeRow[];
  states: string[];
  students: { id: string; name: string }[];
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [showFilters, setShowFilters] = useState(true);
  const [fieldsVersion, setFieldsVersion] = useState(0);
  const activeFilters = [...searchParams.values()].filter(Boolean).length;
  const [compareList, setCompareList] = useState<Set<string>>(new Set());
  const [sortBy, setSortBy] = useState("name");

  const sorted = useMemo(() => {
    const list = [...colleges];
    switch (sortBy) {
      case "acceptance_rate_asc":
        return list.sort((a, b) => (a.acceptance_rate ?? 1) - (b.acceptance_rate ?? 1));
      case "acceptance_rate_desc":
        return list.sort((a, b) => (b.acceptance_rate ?? 0) - (a.acceptance_rate ?? 0));
      case "sat_desc":
        return list.sort((a, b) => (b.sat_avg ?? 0) - (a.sat_avg ?? 0));
      case "tuition_asc":
        return list.sort((a, b) => (a.tuition_out_state ?? 999999) - (b.tuition_out_state ?? 999999));
      case "graduation_desc":
        return list.sort((a, b) => (b.graduation_rate ?? 0) - (a.graduation_rate ?? 0));
      case "rank_asc":
        return list.sort((a, b) => {
          const ra = a.usnews_national_rank ?? a.usnews_liberal_arts_rank ?? 999;
          const rb = b.usnews_national_rank ?? b.usnews_liberal_arts_rank ?? 999;
          return ra - rb;
        });
      case "earnings_desc":
        return list.sort((a, b) => (b.earnings_median_10yr ?? 0) - (a.earnings_median_10yr ?? 0));
      default:
        return list;
    }
  }, [colleges, sortBy]);

  function toggleCompare(id: string) {
    setCompareList((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < 4) next.add(id);
      return next;
    });
  }

  function updateFilter(key: string, value: string) {
    // Leaving a field without changing it must not reload the results.
    if ((searchParams.get(key) ?? "") === value) return;
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    router.push(`/college-planning/discover?${params.toString()}`);
  }

  function clearFilters() {
    // Typed fields hold their own text, so they are redrawn empty.
    setFieldsVersion((v) => v + 1);
    router.push("/college-planning/discover");
  }

  function numberField(key: string, label: string, placeholder: string, percent = false) {
    const saved = searchParams.get(key) ?? "";
    return (
      <Input
        id={`filter-${key}`}
        label={label}
        type="number"
        min={0}
        max={percent ? 100 : undefined}
        placeholder={placeholder}
        defaultValue={percent && saved ? String(Math.round(Number(saved) * 1000) / 10) : saved}
        onBlur={(e) => {
          const typed = e.target.value;
          updateFilter(key, percent && typed ? String(Number(typed) / 100) : typed);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
    );
  }

  function getRankLabel(c: CollegeRow) {
    if (c.usnews_national_rank) return `#${c.usnews_national_rank}`;
    if (c.usnews_liberal_arts_rank) return `#${c.usnews_liberal_arts_rank} LAC`;
    return null;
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
        </div>
      ),
    },
    { key: "rank", header: "US News", render: (c) => getRankLabel(c) ?? "—" },
    { key: "accept", header: "Accept rate", align: "right", render: (c) => pct(c.acceptance_rate) },
    { key: "sat", header: "SAT", align: "right", render: (c) => c.sat_avg ?? "—" },
    { key: "act", header: "ACT", align: "right", render: (c) => c.act_avg ?? "—" },
    { key: "tuition", header: "Tuition", align: "right", render: (c) => usd(c.tuition_out_state) },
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

  return (
    <PageShell
      title="Discover Colleges"
      description="Search the whole college catalog"
      actions={
        compareList.size >= 2 ? (
          <Button
            icon="viewBoard"
            onClick={() =>
              router.push(
                `/college-planning/compare?ids=${[...compareList].join(",")}`
              )
            }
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
        <div id="college-filter-fields" hidden={!showFilters}>
          <div key={fieldsVersion} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Input
                  id="filter-search"
                  type="search"
                  label="College name"
                  placeholder="Search by name..."
                  defaultValue={searchParams.get("search") ?? ""}
                  onBlur={(e) => updateFilter("search", e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") updateFilter("search", (e.target as HTMLInputElement).value);
                  }}
                />
                <Select
                  id="filter-state"
                  label="State"
                  placeholder="Any state"
                  value={searchParams.get("state") ?? ""}
                  onChange={(e) => updateFilter("state", e.target.value)}
                  options={states.map((s) => ({ value: s, label: s }))}
                />
                <Select
                  id="filter-type"
                  label="School Type"
                  placeholder="Any type"
                  value={searchParams.get("institution_type") ?? ""}
                  onChange={(e) => updateFilter("institution_type", e.target.value)}
                  options={[
                    { value: "Public", label: "Public" },
                    { value: "Private nonprofit", label: "Private Nonprofit" },
                    { value: "Private for-profit", label: "Private For-Profit" },
                  ]}
                />
                <Select
                  id="filter-setting"
                  label="Setting"
                  placeholder="Any setting"
                  value={searchParams.get("locale_type") ?? ""}
                  onChange={(e) => updateFilter("locale_type", e.target.value)}
                  options={[
                    { value: "City", label: "City" },
                    { value: "Suburb", label: "Suburb" },
                    { value: "Town", label: "Town" },
                    { value: "Rural", label: "Rural" },
                  ]}
                />
              </div>
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {numberField("sat_min", "SAT at least", "e.g. 1200")}
                {numberField("sat_max", "SAT at most", "e.g. 1500")}
                {numberField("act_min", "ACT at least", "e.g. 25")}
                {numberField("act_max", "ACT at most", "e.g. 34")}
                {numberField("acceptance_rate_min", "Acceptance at least (%)", "e.g. 10", true)}
                {numberField("acceptance_rate_max", "Acceptance at most (%)", "e.g. 50", true)}
                {numberField("graduation_rate_min", "Graduation at least (%)", "e.g. 80", true)}
                {numberField("usnews_rank_max", "US News rank within", "e.g. 50")}
                {numberField("enrollment_min", "Students at least", "e.g. 5000")}
                {numberField("enrollment_max", "Students at most", "e.g. 30000")}
                {numberField("tuition_max", "Out-of-state tuition at most", "e.g. 50000")}
              </div>
          </div>
        </div>
      </SectionCard>

      <Card>
        <div className="toolbar flex flex-wrap items-center gap-3">
          <p className="text-sm text-gray-600">
            {activeFilters === 0
              ? "Showing colleges ranked in the US News top 100. Add a filter to search the whole catalog."
              : `${sorted.length} college${sorted.length === 1 ? "" : "s"} found`}
          </p>
          <Select
            aria-label="Sort colleges"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            options={sortOptions}
            className="w-64 sm:ml-auto"
          />
          <p className="meta w-full" aria-live="polite">
            {compareList.size === 0
              ? "Tick two to four colleges to compare them."
              : compareList.size === 1
                ? "1 selected. Tick at least one more to compare."
                : `${compareList.size} selected to compare${compareList.size === 4 ? ", the most you can pick" : ""}.`}
          </p>
        </div>
        {sorted.length === 0 ? (
          <EmptyState
            icon={<Icon name="search" className="h-6 w-6" />}
            title="No colleges match"
            description="Try widening or clearing a filter."
            actionLabel="Clear all filters"
            onAction={clearFilters}
          />
        ) : (
          <DataTable
            key={`${sortBy}-${searchParams.toString()}`}
            responsiveCards
            columns={columns}
            data={sorted}
            keyExtractor={(c) => c.id}
          />
        )}
      </Card>
    </PageShell>
  );
}
