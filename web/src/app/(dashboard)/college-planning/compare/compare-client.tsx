"use client";

import { CollegePlanningTabs } from "@/components/colleges/college-planning-tabs";
import Link from "next/link";
import { PageShell } from "@/components/layout/page-shell";
import { Card } from "@/components/ui/card";
import { ArrowLink } from "@/components/ui/arrow-link";
import { StatusIcon } from "@/components/ui/status-chip";
import { cn } from "@/lib/utils";

interface CollegeData {
  id: string;
  name: string;
  city: string | null;
  state_region: string | null;
  website_url: string | null;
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
  median_debt: number | null;
  federal_loan_rate: number | null;
  institution_type: string | null;
  locale_type: string | null;
  usnews_national_rank: number | null;
  usnews_liberal_arts_rank: number | null;
  usnews_business_rank: number | null;
}

function pct(v: number | null) { return v == null ? "—" : `${(v * 100).toFixed(1)}%`; }
function usd(v: number | null) { return v == null ? "—" : `$${v.toLocaleString()}`; }
function num(v: number | null) { return v == null ? "—" : v.toLocaleString(); }

interface CompareRow {
  label: string;
  group: string;
  getValue: (c: CollegeData) => string;
  highlight?: "lower-better" | "higher-better";
}

const COMPARE_ROWS: CompareRow[] = [
  // Overview
  { label: "Location", group: "Overview", getValue: (c) => [c.city, c.state_region].filter(Boolean).join(", ") || "—" },
  { label: "Type", group: "Overview", getValue: (c) => c.institution_type ?? "—" },
  { label: "Setting", group: "Overview", getValue: (c) => c.locale_type ?? "—" },
  { label: "Enrollment", group: "Overview", getValue: (c) => num(c.undergraduate_size) },
  // Rankings
  { label: "US News National", group: "Rankings", getValue: (c) => c.usnews_national_rank ? `#${c.usnews_national_rank}` : "—", highlight: "lower-better" },
  { label: "US News LAC", group: "Rankings", getValue: (c) => c.usnews_liberal_arts_rank ? `#${c.usnews_liberal_arts_rank}` : "—", highlight: "lower-better" },
  { label: "US News Business", group: "Rankings", getValue: (c) => c.usnews_business_rank ? `#${c.usnews_business_rank}` : "—", highlight: "lower-better" },
  // Admissions
  { label: "Acceptance Rate", group: "Admissions", getValue: (c) => pct(c.acceptance_rate) },
  { label: "SAT Average", group: "Admissions", getValue: (c) => c.sat_avg ? String(c.sat_avg) : "—", highlight: "higher-better" },
  { label: "ACT Average", group: "Admissions", getValue: (c) => c.act_avg ? String(c.act_avg) : "—", highlight: "higher-better" },
  // Cost
  { label: "Tuition (In-State)", group: "Cost", getValue: (c) => usd(c.tuition_in_state), highlight: "lower-better" },
  { label: "Tuition (Out-of-State)", group: "Cost", getValue: (c) => usd(c.tuition_out_state), highlight: "lower-better" },
  { label: "Average Net Price", group: "Cost", getValue: (c) => usd(c.net_price_avg), highlight: "lower-better" },
  { label: "Median Debt", group: "Cost", getValue: (c) => usd(c.median_debt), highlight: "lower-better" },
  { label: "Federal Loan Rate", group: "Cost", getValue: (c) => pct(c.federal_loan_rate) },
  // Outcomes
  { label: "Graduation Rate", group: "Outcomes", getValue: (c) => pct(c.graduation_rate), highlight: "higher-better" },
  { label: "Retention Rate", group: "Outcomes", getValue: (c) => pct(c.retention_rate), highlight: "higher-better" },
  { label: "10yr Median Earnings", group: "Outcomes", getValue: (c) => usd(c.earnings_median_10yr), highlight: "higher-better" },
];

/** Every college sharing the best value, so a tie marks them all. */
function getBest(colleges: CollegeData[], row: CompareRow): Set<number> {
  if (!row.highlight) return new Set();
  const values = colleges.map((c) => {
    const parsed = parseFloat(row.getValue(c).replace(/[$,%#]/g, ""));
    return Number.isNaN(parsed) ? null : parsed;
  });
  const known = values.filter((v): v is number => v !== null);
  if (known.length < 2 || new Set(known).size === 1) return new Set();
  const best = row.highlight === "lower-better" ? Math.min(...known) : Math.max(...known);
  return new Set(values.flatMap((v, i) => (v === best ? [i] : [])));
}

export function CompareClient({ colleges }: { colleges: CollegeData[] }) {
  const groups = [...new Set(COMPARE_ROWS.map((r) => r.group))];

  return (
    <PageShell
      title="Compare Colleges"
      description={`${colleges.length} colleges side by side`}
    >
      <CollegePlanningTabs />
      <ArrowLink back href="/college-planning/discover" className="mb-5">Back to Discover</ArrowLink>
      <Card>
        <p className="toolbar flex items-center gap-1.5 text-sm text-gray-600">
          <StatusIcon name="check" className="text-success-700" />
          marks the strongest figure in a row. A dash means we have no data.
        </p>
        <div className="relative overflow-x-auto" tabIndex={0} role="region" aria-label="College comparison">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col" className="sticky left-0 z-10 w-36 min-w-[8rem] bg-white px-4 py-4 sm:w-48 sm:min-w-[12rem]">
                  Metric
                </th>
                {colleges.map((c) => (
                  <th key={c.id} scope="col" className="min-w-[10rem] px-4 py-4 normal-case tracking-normal">
                    <Link href={`/college-planning/${c.id}`} className="link text-sm font-semibold">
                      {c.name}
                    </Link>
                  </th>
                ))}
              </tr>
            </thead>
            {groups.map((group) => (
              <tbody key={group}>
                <tr className="bg-canvas">
                  <th scope="rowgroup" colSpan={colleges.length + 1} className="eyebrow px-4 py-2">
                    {group}
                  </th>
                </tr>
                {COMPARE_ROWS.filter((r) => r.group === group).map((row) => {
                  const best = getBest(colleges, row);
                  return (
                    <tr key={row.label}>
                      <th scope="row" className="sticky left-0 z-10 bg-white px-4 py-3 font-medium text-gray-700">
                        {row.label}
                      </th>
                      {colleges.map((c, i) => (
                        <td
                          key={c.id}
                          className={cn(
                            "px-4 py-3 tabular-nums",
                            best.has(i) ? "bg-success-50 font-semibold text-success-800" : "text-gray-700"
                          )}
                        >
                          {row.getValue(c)}
                          {best.has(i) && (
                            <>
                              <StatusIcon name="check" className="ml-1.5 inline" />
                              <span className="sr-only"> (strongest)</span>
                            </>
                          )}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
        </div>
      </Card>
    </PageShell>
  );
}
