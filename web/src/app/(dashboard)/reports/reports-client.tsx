"use client";

import Link from "next/link";
import { PageShell } from "@/components/layout/page-shell";
import { StatCard } from "@/components/cards/stat-card";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { useDebouncedFilter } from "@/lib/hooks/use-debounced-filter";
import { StatusChip } from "@/components/ui/status-chip";
import {
  DECISION_LABELS,
  DECISION_TONES,
  DEPOSIT_STATUS_LABELS,
  ROUND_SHORT_LABELS,
  STAGE_LABELS,
  STAGE_TONES,
} from "@/lib/constants/applications";
import { TASK_STATUS_LABELS, TASK_STATUS_TONES } from "@/lib/constants/tasks";
import {
  STUDENT_STATUS_BADGES,
  STUDENT_STATUS_LABELS,
} from "@/lib/constants/students";
import { BADGE_VARIANT_TONES, type StatusTone } from "@/lib/constants/tones";
import { TONE_FILL } from "@/components/ui/tones";
import { cn, formatCalendarDate, humanizeToken } from "@/lib/utils";
import { AGING_BUCKETS } from "@/lib/constants/billing";
import { formatCents } from "@/lib/agreements/schedule";
import type {
  AccountsReceivable,
  DecisionRosterRow,
  ReceivableFamilyRow,
} from "@/lib/db/queries";

/** Client-side CSV export (fix plan 10.2). */
function exportRosterCsv(rows: DecisionRosterRow[]) {
  const esc = (v: string | number | null) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  const header = [
    "Student",
    "Class",
    "College",
    "Round",
    "Decision",
    "Decision date",
    "Deposit",
  ];
  const lines = [
    header.join(","),
    ...rows.map((r) =>
      [
        esc(r.student_name),
        esc(r.graduation_year),
        esc(r.college_name),
        esc(ROUND_SHORT_LABELS[r.application_type] ?? r.application_type),
        esc(r.decision_result),
        esc(r.decision_at ? r.decision_at.slice(0, 10) : ""),
        esc(r.deposit_status),
      ].join(",")
    ),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "decision-roster.csv";
  a.click();
  URL.revokeObjectURL(url);
}

/** Client-side CSV export of the AR aging table (fix plan 12.6). */
function exportReceivablesCsv(rows: ReceivableFamilyRow[], asOf: string) {
  const esc = (v: string | number | null) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  const dollars = (cents: number) => (cents / 100).toFixed(2);
  const header = [
    "Family",
    "Open invoices",
    "Open balance",
    "Overdue balance",
    "Days past due",
    ...AGING_BUCKETS.map((b) => b.label),
    "Paid to date",
    "Last payment",
  ];
  const lines = [
    header.join(","),
    ...rows.map((r) =>
      [
        esc(r.household_name),
        r.open_count,
        dollars(r.open_cents),
        dollars(r.overdue_cents),
        r.oldest_overdue_days,
        ...AGING_BUCKETS.map((b) => dollars(r.aging[b.value])),
        dollars(r.paid_cents),
        esc(r.last_paid_at ? r.last_paid_at.slice(0, 10) : ""),
      ].join(",")
    ),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `receivables-${asOf}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

interface ReportData {
  studentsByStatus: Record<string, number>;
  applicationsByStage: Record<string, number>;
  decisionOutcomes: Record<string, number>;
  tasksByStatus: Record<string, number>;
  totalConversations: number;
  caseload: { name: string; count: number }[];
}

// ---------------------------------------------------------------------------
// Bars, one per value, longest first
// ---------------------------------------------------------------------------
function BarChart({
  data,
  labels,
  colorFn,
  empty,
}: {
  data: Record<string, number>;
  labels?: Record<string, string>;
  colorFn?: (key: string) => string;
  empty: string;
}) {
  const entries = Object.entries(data).sort((a, b) => b[1] - a[1]);
  const max = Math.max(...entries.map(([, v]) => v), 1);

  if (entries.every(([, value]) => value === 0)) return <SectionEmpty>{empty}</SectionEmpty>;

  return (
    <ul className="space-y-3">
      {entries.map(([label, value]) => (
        <li key={label}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="text-gray-700">{labels?.[label] ?? humanizeToken(label)}</span>
            <span className="font-semibold tabular-nums text-gray-900">{value}</span>
          </div>
          <span className="meter" aria-hidden="true">
            <span className={colorFn?.(label) ?? "bg-primary-500"} style={{ width: `${(value / max) * 100}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** One table cell with its column name, which leads the value on a phone. */
function Cell({
  label,
  numeric,
  title,
  className,
  children,
}: {
  label: string;
  numeric?: boolean;
  /** The row's name: spans the card on a phone. */
  title?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <td
      data-label={label}
      data-column={title ? "title" : undefined}
      className={cn("py-3 pr-4 text-gray-700", numeric && "text-right tabular-nums", title && "font-semibold text-gray-900", className)}
    >
      {children}
    </td>
  );
}

function ReportTable({ columns, children }: { columns: { label: string; numeric?: boolean }[]; children: React.ReactNode }) {
  return (
    <div className="phone-table-container relative overflow-x-auto">
      <table className="data-table task-responsive-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.label} className={cn("whitespace-nowrap pr-4", column.numeric && "text-right")}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Color maps
// ---------------------------------------------------------------------------
// Bars take each enum's shared status tone (constants/tones.ts), so the
// reports, the board, and every chip agree on what a color means. Labels come
// from the same constants modules as the rest of the app.
const toneFill =
  (tones: Record<string, StatusTone>) =>
  (key: string): string =>
    TONE_FILL[tones[key] ?? "neutral"];

const STUDENT_STATUS_TONES: Record<string, StatusTone> = Object.fromEntries(
  Object.entries(STUDENT_STATUS_BADGES).map(([value, badge]) => [
    value,
    BADGE_VARIANT_TONES[badge] ?? "neutral",
  ])
);

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------
interface ListBalanceRow {
  student_id: string;
  student_name: string;
  graduation_year: number;
  list_size: number;
  balance: {
    reach: number;
    target: number;
    likely: number;
    unclassified: number;
    warnings: string[];
  };
}

export function ReportsClient({
  data,
  roster = [],
  staff = [],
  listBalance = [],
  receivables,
}: {
  data: ReportData | null;
  roster?: DecisionRosterRow[];
  staff?: { id: string; name: string }[];
  listBalance?: ListBalanceRow[];
  receivables?: AccountsReceivable;
}) {
  const { searchParams, setParam } = useDebouncedFilter("/reports");
  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 8 }, (_, i) => ({
    value: String(currentYear - 1 + i),
    label: `Class of ${currentYear - 1 + i}`,
  }));

  if (!data) {
    return (
      <PageShell title="Reports" description="Where students, applications, decisions and payments stand">
        <Alert>Reports couldn’t load. Refresh the page to try again.</Alert>
      </PageShell>
    );
  }

  const totalStudents = Object.values(data.studentsByStatus).reduce(
    (a, b) => a + b,
    0
  );
  const totalApps = Object.values(data.applicationsByStage).reduce(
    (a, b) => a + b,
    0
  );
  const totalTasks = Object.values(data.tasksByStatus).reduce(
    (a, b) => a + b,
    0
  );
  const filtered = !!(searchParams.get("class_year") || searchParams.get("counselor_id"));

  return (
    <PageShell title="Reports" description="Where students, applications, decisions and payments stand">
      {/* Scoping (fix plan 10.2) */}
      <div className="surface mb-6 flex flex-wrap items-center gap-3 px-5 py-3.5 sm:px-6">
        <Select
          aria-label="Filter by class year"
          placeholder="All class years"
          value={searchParams.get("class_year") ?? ""}
          onChange={(e) => setParam("class_year", e.target.value)}
          options={yearOptions}
          className="w-full sm:w-44"
        />
        <Select
          aria-label="Filter by counselor"
          placeholder="All counselors"
          value={searchParams.get("counselor_id") ?? ""}
          onChange={(e) => setParam("counselor_id", e.target.value)}
          options={staff.map((s) => ({ value: s.id, label: s.name }))}
          className="w-full sm:w-52"
        />
      </div>

      <div className="mb-6 grid auto-rows-fr grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard title="Students" icon="students" value={totalStudents} />
        <StatCard title="Applications" icon="applications" value={totalApps} />
        <StatCard title="Tasks" icon="tasks" value={totalTasks} />
        <StatCard title="Conversations" icon="messages" value={data.totalConversations} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 xl:grid-cols-3">
        <SectionCard title="Application pipeline" icon="applications" headingId="report-pipeline" className="xl:row-span-2">
          <BarChart
            data={data.applicationsByStage}
            labels={STAGE_LABELS}
            colorFn={toneFill(STAGE_TONES)}
            empty="No applications yet."
          />
        </SectionCard>
        <SectionCard title="Caseload" icon="caseload" headingId="report-caseload">
          {data.caseload.length === 0 ? (
            <SectionEmpty>No counselor assignments yet.</SectionEmpty>
          ) : (
            <ul className="row-list">
              {data.caseload.map((c) => (
                <li key={c.name} className="list-row">
                  <span className="text-sm font-semibold text-gray-900">{c.name}</span>
                  <span className="text-sm tabular-nums text-gray-700">
                    {c.count} {c.count === 1 ? "student" : "students"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
        <SectionCard title="Decision outcomes" icon="decisions" headingId="report-decisions">
          <BarChart
            data={data.decisionOutcomes}
            labels={DECISION_LABELS}
            colorFn={toneFill(DECISION_TONES)}
            empty="No decisions recorded yet."
          />
        </SectionCard>
        <SectionCard title="Students by status" icon="students" headingId="report-students">
          <BarChart
            data={data.studentsByStatus}
            labels={STUDENT_STATUS_LABELS}
            colorFn={toneFill(STUDENT_STATUS_TONES)}
            empty="No students yet."
          />
        </SectionCard>
        <SectionCard title="Tasks by status" icon="tasks" headingId="report-tasks">
          <BarChart
            data={data.tasksByStatus}
            labels={TASK_STATUS_LABELS}
            colorFn={toneFill(TASK_STATUS_TONES)}
            empty="No tasks yet."
          />
        </SectionCard>
      </div>

      {/* Decision roster (fix plan 10.2): where everyone stands */}
      <SectionCard
        title="Decision roster"
        icon="decisions"
        headingId="decision-roster"
        className="mt-6"
        count={roster.length || undefined}
        action={
          roster.length > 0 && (
            <Button icon="download" size="sm" variant="outline" onClick={() => exportRosterCsv(roster)}>
              Export CSV
            </Button>
          )
        }
      >
        {roster.length === 0 ? (
          <SectionEmpty>{filtered ? "No decisions for these filters." : "No decisions recorded yet."}</SectionEmpty>
        ) : (
          <ReportTable
            columns={["Student", "Class", "College", "Round", "Decision", "Date", "Deposit"].map((label) => ({ label }))}
          >
            {roster.map((r, i) => (
              <tr key={i}>
                <Cell label="Student" title>
                  <Link href={`/students/${r.student_id}`} className="hover:text-primary-700 hover:underline">
                    {r.student_name}
                  </Link>
                </Cell>
                <Cell label="Class">{r.graduation_year}</Cell>
                <Cell label="College">
                  {r.college_id ? (
                    <Link
                      href={`/college-planning/${r.college_id}#admissions-history`}
                      className="link"
                      title="Open this college's admission outcomes"
                    >
                      {r.college_name}
                    </Link>
                  ) : (
                    r.college_name
                  )}
                </Cell>
                <Cell label="Round">{ROUND_SHORT_LABELS[r.application_type] ?? humanizeToken(r.application_type)}</Cell>
                <Cell label="Decision">
                  <StatusChip tone={DECISION_TONES[r.decision_result] ?? "neutral"}>
                    {DECISION_LABELS[r.decision_result] ?? humanizeToken(r.decision_result)}
                  </StatusChip>
                </Cell>
                <Cell label="Date" className="whitespace-nowrap">
                  {r.decision_at ? formatCalendarDate(r.decision_at) : "—"}
                </Cell>
                <Cell label="Deposit">
                  {r.deposit_status ? (DEPOSIT_STATUS_LABELS[r.deposit_status] ?? humanizeToken(r.deposit_status)) : "—"}
                </Cell>
              </tr>
            ))}
          </ReportTable>
        )}
      </SectionCard>

      {/* List balance (fix plan 10.8): reach/target/likely across students */}
      <SectionCard title="College list balance" icon="colleges" headingId="list-balance" className="mt-6">
        <p className="mb-4 text-sm text-gray-600">
          Each active student&apos;s mix of reach, target and likely colleges, judged from acceptance rates and test scores.
        </p>
        {listBalance.length === 0 ? (
          <SectionEmpty>{filtered ? "No active students for these filters." : "No active students yet."}</SectionEmpty>
        ) : (
          <ReportTable
            columns={[
              { label: "Student" },
              { label: "Class" },
              { label: "On the list", numeric: true },
              { label: "Reach", numeric: true },
              { label: "Target", numeric: true },
              { label: "Likely", numeric: true },
              { label: "Balance" },
            ]}
          >
            {listBalance.map((r) => (
              <tr key={r.student_id}>
                <Cell label="Student" title>
                  <Link href={`/students/${r.student_id}/colleges`} className="hover:text-primary-700 hover:underline">
                    {r.student_name}
                  </Link>
                </Cell>
                <Cell label="Class">{r.graduation_year}</Cell>
                <Cell label="On the list" numeric>{r.list_size}</Cell>
                <Cell label="Reach" numeric>{r.balance.reach}</Cell>
                <Cell label="Target" numeric>{r.balance.target}</Cell>
                <Cell label="Likely" numeric>{r.balance.likely}</Cell>
                <Cell label="Balance">
                  {r.list_size === 0 ? (
                    <StatusChip tone="neutral">Empty list</StatusChip>
                  ) : r.balance.warnings.length > 0 ? (
                    <span className="flex flex-wrap gap-1">
                      {r.balance.warnings.map((w) => (
                        <StatusChip key={w} tone="attention">
                          {w}
                        </StatusChip>
                      ))}
                    </span>
                  ) : (
                    <StatusChip tone="done">Balanced</StatusChip>
                  )}
                </Cell>
              </tr>
            ))}
          </ReportTable>
        )}
      </SectionCard>

      {/* Accounts receivable (fix plan 12.6): who owes what, aged */}
      {receivables && (
        <SectionCard
          title="Accounts receivable"
          icon="billing"
          headingId="receivables"
          className="mt-6"
          action={
            receivables.families.length > 0 && (
              <Button
                icon="download"
                size="sm"
                variant="outline"
                onClick={() => exportReceivablesCsv(receivables.families, receivables.as_of)}
              >
                Export CSV
              </Button>
            )
          }
        >
          <p className="mb-4 text-sm text-gray-600">
            Open invoices per family, grouped by days past due as of {formatCalendarDate(receivables.as_of)}. Overdue
            families are reminded automatically.
          </p>
          {receivables.families.length === 0 ? (
            <SectionEmpty>
              {filtered
                ? "No invoices for these filters."
                : "No invoices yet. They are created when an agreement with fee terms is fully executed."}
            </SectionEmpty>
          ) : (
            <>
              <div className="mb-6 grid auto-rows-fr grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                <StatCard
                  title="Open balance"
                  icon="billing"
                  value={formatCents(receivables.totals.open_cents)}
                  subtitle={`${receivables.totals.open_count} open invoice${receivables.totals.open_count === 1 ? "" : "s"}`}
                />
                <StatCard
                  title="Overdue"
                  icon="due"
                  tone={receivables.totals.overdue_cents > 0 ? "rose" : "slate"}
                  value={formatCents(receivables.totals.overdue_cents)}
                  subtitle={`${receivables.totals.overdue_count} overdue invoice${receivables.totals.overdue_count === 1 ? "" : "s"}`}
                />
                <StatCard
                  title="Collected"
                  icon="check"
                  tone="emerald"
                  value={formatCents(receivables.totals.paid_cents)}
                  subtitle="Paid to date"
                />
                <StatCard
                  title="Families billed"
                  icon="families"
                  value={receivables.families.length}
                  subtitle={`${receivables.families.filter((f) => f.overdue_count > 0).length} overdue`}
                />
              </div>
              <ReportTable
                columns={[
                  { label: "Family" },
                  { label: "Open", numeric: true },
                  { label: "Overdue", numeric: true },
                  ...AGING_BUCKETS.map((b) => ({ label: b.label, numeric: true })),
                  { label: "Paid", numeric: true },
                  { label: "Last payment" },
                ]}
              >
                {receivables.families.map((r) => (
                  <tr key={r.family_id}>
                    <Cell label="Family" title>
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <Link href={`/families/${r.family_id}/billing`} className="hover:text-primary-700 hover:underline">
                          {r.household_name}
                        </Link>
                        {r.oldest_overdue_days > 0 && (
                          <StatusChip tone="problem">
                            {r.oldest_overdue_days} day{r.oldest_overdue_days === 1 ? "" : "s"} past due
                          </StatusChip>
                        )}
                      </span>
                    </Cell>
                    <Cell label="Open" numeric>{formatCents(r.open_cents)}</Cell>
                    <Cell label="Overdue" numeric className={r.overdue_cents > 0 ? "font-semibold text-danger-700" : undefined}>
                      {formatCents(r.overdue_cents)}
                    </Cell>
                    {AGING_BUCKETS.map((b) => (
                      <Cell key={b.value} label={b.label} numeric>
                        {r.aging[b.value] > 0 ? formatCents(r.aging[b.value]) : "—"}
                      </Cell>
                    ))}
                    <Cell label="Paid" numeric>{formatCents(r.paid_cents)}</Cell>
                    <Cell label="Last payment" className="whitespace-nowrap">
                      {r.last_paid_at ? formatCalendarDate(r.last_paid_at.slice(0, 10)) : "—"}
                    </Cell>
                  </tr>
                ))}
              </ReportTable>
            </>
          )}
        </SectionCard>
      )}
    </PageShell>
  );
}
