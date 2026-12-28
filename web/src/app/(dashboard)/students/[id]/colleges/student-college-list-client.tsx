"use client";

import {
  useMemo,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { EmbeddedShell } from "@/components/layout/embedded-shell";
import { useToast } from "@/components/ui/toast";
import { Alert } from "@/components/ui/alert";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Modal } from "@/components/modals/modal";
import { useWriteRefresh } from "@/lib/hooks/use-write-refresh";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import {
  addStudentCollege,
  updateStudentCollege,
  removeStudentCollege,
  reorderStudentColleges,
} from "@/lib/actions/colleges";
import { ApplyPlan } from "@/components/workflows/apply-plan";
import { createApplicationFromList } from "@/lib/actions/applications";
import { EngagementModal } from "@/components/colleges/engagement-modal";
import { CollegeBalance } from "@/components/colleges/portal-college-card";
import { CategoryLabel } from "@/components/colleges/category-label";
import { RowActions } from "@/components/ui/row-actions";
import { StatusChip } from "@/components/ui/status-chip";
import {
  COLLEGE_LIST_CATEGORIES,
  COLLEGE_LIST_STATUSES,
  COLLEGE_LIST_STATUS_LABELS,
} from "@/lib/constants/colleges";
import {
  DECISION_LABELS,
  DECISION_TONES,
  ROUND_SHORT_LABELS,
  STAGE_LABELS,
  STAGE_TONES,
} from "@/lib/constants/applications";
import { formatCalendarDate, humanizeToken } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface College {
  id: string;
  name: string;
  slug: string;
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
  scorecard_synced_at: string | null;
  usnews_national_rank: number | null;
  usnews_liberal_arts_rank: number | null;
  usnews_business_rank: number | null;
}

interface ApplicationRow {
  id: string;
  stage: string;
  application_type: string;
  deadline_at: string | null;
  submitted_at: string | null;
  decision_result: string | null;
}

interface StudentCollegeRow {
  id: string;
  student_id: string;
  category: string;
  round_type: string | null;
  intended_major: string | null;
  status: string;
  interest_level: number | null;
  counselor_fit_rating: number | null;
  notes: string | null;
  sort_order: number;
  interview_status: string | null;
  interview_at: string | null;
  engagement_log_json: unknown;
  colleges: College | null;
  application: ApplicationRow | null;
}

interface PerCollegeTemplate {
  id: string;
  name: string;
  description: string | null;
  step_count: number;
}

interface Props {
  studentId: string;
  studentName: string;
  graduationYear: number;
  collegeList: StudentCollegeRow[];
  allColleges: { id: string; name: string }[];
  perCollegeTemplates: PerCollegeTemplate[];
}

/**
 * Category counts + balance nudge (fix plan 4.5): flags lists that are all
 * reaches with no likely admits.
 */
function ListBalanceSummary({ list }: { list: StudentCollegeRow[] }) {
  const counts: Record<string, number> = {};
  for (const row of list) {
    counts[row.category] = (counts[row.category] ?? 0) + 1;
  }
  const reaches = (counts.reach ?? 0) + (counts.far_reach ?? 0);
  const safeties = (counts.safety ?? 0) + (counts.likely ?? 0);
  const unbalanced =
    (reaches > 0 && safeties === 0) || (list.length >= 8 && safeties < 2);

  return (
    <CollegeBalance counts={counts} className="mb-4">
      {unbalanced && (
        <Alert variant="warning" className="mt-3">
          Top-heavy list. Add likely or safety schools to balance the reaches.
        </Alert>
      )}
    </CollegeBalance>
  );
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const CATEGORIES = COLLEGE_LIST_CATEGORIES.map((c) => ({
  key: c.value as string,
  label: c.label as string,
}));

const ROUND_OPTIONS = [
  { value: "ea", label: "Early Action" },
  { value: "ed", label: "Early Decision" },
  { value: "ed2", label: "ED II" },
  { value: "rea", label: "REA" },
  { value: "rd", label: "Regular Decision" },
  { value: "rolling", label: "Rolling" },
];

const STATUS_OPTIONS = COLLEGE_LIST_STATUSES.map((s) => ({
  value: s.value as string,
  label: s.label as string,
}));

// ---------------------------------------------------------------------------
// Format helpers
// ---------------------------------------------------------------------------
function pct(v: number | null) {
  return v == null ? "—" : `${(v * 100).toFixed(0)}%`;
}
function usd(v: number | null) {
  return v == null ? "—" : `$${v.toLocaleString()}`;
}
function num(v: number | null) {
  return v == null ? "—" : v.toLocaleString();
}

// ---------------------------------------------------------------------------
// Column config
// ---------------------------------------------------------------------------
type SortValue = string | number | null;

interface ColumnDef {
  key: string;
  header: string;
  group: string;
  align?: "left" | "right";
  /** Value used both for sorting and rendering. */
  value: (row: StudentCollegeRow) => SortValue;
  /** Optional custom renderer. Falls back to formatted value. */
  render?: (row: StudentCollegeRow) => React.ReactNode;
}

const ALL_COLUMNS: ColumnDef[] = [
  {
    key: "college_name",
    header: "College",
    group: "Core",
    value: (r) => r.colleges?.name ?? null,
    render: (r) => (
      <Link
        prefetch={false}
        href={`/students/${r.student_id}/colleges/${r.id}`}
        className="font-semibold text-gray-900 hover:text-primary-700 hover:underline"
      >
        {r.colleges?.name ?? "—"}
      </Link>
    ),
  },
  {
    key: "category",
    header: "Category",
    group: "Core",
    value: (r) => r.category,
    render: (r) => (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        <CategoryLabel category={r.category} />
        {r.category === "unclassified" && <StatusChip tone="attention">Added by student</StatusChip>}
      </span>
    ),
  },
  {
    key: "round_type",
    header: "Round",
    group: "Core",
    value: (r) => r.round_type,
    render: (r) =>
      r.round_type ? (
        <span className="text-gray-700">
          {ROUND_SHORT_LABELS[r.round_type] ?? humanizeToken(r.round_type)}
        </span>
      ) : (
        <span className="text-gray-700">—</span>
      ),
  },
  {
    key: "intended_major",
    header: "Major",
    group: "Core",
    value: (r) => r.intended_major,
    render: (r) => (
      <span className="text-gray-700">{r.intended_major ?? "—"}</span>
    ),
  },
  {
    key: "status",
    header: "Status",
    group: "Core",
    value: (r) => r.status,
    render: (r) => (
      <span className="text-gray-700">
        {COLLEGE_LIST_STATUS_LABELS[r.status] ?? humanizeToken(r.status)}
      </span>
    ),
  },
  {
    key: "application",
    header: "Application",
    group: "Core",
    value: (r) => r.application?.decision_result ?? r.application?.stage ?? null,
    render: (r) =>
      r.application ? (
        // Decision outcome outranks the stage badge (fix plan 8.8), and the
        // badge deep-links to the application record (8.6).
        <Link
          href={`/applications/${r.application.id}`}
          onClick={(e) => e.stopPropagation()}
        >
          {r.application.decision_result ? (
            <StatusChip
              tone={DECISION_TONES[r.application.decision_result] ?? "neutral"}
            >
              {DECISION_LABELS[r.application.decision_result] ??
                humanizeToken(r.application.decision_result)}
            </StatusChip>
          ) : (
            <StatusChip tone={STAGE_TONES[r.application.stage] ?? "neutral"}>
              {STAGE_LABELS[r.application.stage] ??
                humanizeToken(r.application.stage)}
            </StatusChip>
          )}
        </Link>
      ) : (
        <span className="text-gray-700">—</span>
      ),
  },
  {
    key: "deadline_at",
    header: "Deadline",
    group: "Core",
    value: (r) => r.application?.deadline_at ?? null,
    render: (r) => (
      <span className="whitespace-nowrap text-gray-700">
        {r.application?.deadline_at
          ? formatCalendarDate(r.application.deadline_at)
          : "—"}
      </span>
    ),
  },
  {
    key: "city_state",
    header: "Location",
    group: "School Info",
    value: (r) =>
      [r.colleges?.city, r.colleges?.state_region].filter(Boolean).join(", ") || null,
    render: (r) => (
      <span className="text-gray-700">
        {[r.colleges?.city, r.colleges?.state_region].filter(Boolean).join(", ") ||
          "—"}
      </span>
    ),
  },
  {
    key: "institution_type",
    header: "Type",
    group: "School Info",
    value: (r) => r.colleges?.institution_type ?? null,
    render: (r) => (
      <span className="text-gray-700">
        {r.colleges?.institution_type ?? "—"}
      </span>
    ),
  },
  {
    key: "locale_type",
    header: "Setting",
    group: "School Info",
    value: (r) => r.colleges?.locale_type ?? null,
    render: (r) => (
      <span className="text-gray-700">{r.colleges?.locale_type ?? "—"}</span>
    ),
  },
  {
    key: "undergraduate_size",
    header: "Enrollment",
    group: "School Info",
    align: "right",
    value: (r) => r.colleges?.undergraduate_size ?? null,
    render: (r) => (
      <span className="text-gray-700">{num(r.colleges?.undergraduate_size ?? null)}</span>
    ),
  },
  {
    key: "usnews_national_rank",
    header: "US News (Nat'l)",
    group: "Rankings",
    align: "right",
    value: (r) => r.colleges?.usnews_national_rank ?? null,
    render: (r) => (
      <span className="text-gray-700">
        {r.colleges?.usnews_national_rank
          ? `#${r.colleges.usnews_national_rank}`
          : "—"}
      </span>
    ),
  },
  {
    key: "usnews_liberal_arts_rank",
    header: "US News (LAC)",
    group: "Rankings",
    align: "right",
    value: (r) => r.colleges?.usnews_liberal_arts_rank ?? null,
    render: (r) => (
      <span className="text-gray-700">
        {r.colleges?.usnews_liberal_arts_rank
          ? `#${r.colleges.usnews_liberal_arts_rank}`
          : "—"}
      </span>
    ),
  },
  {
    key: "usnews_business_rank",
    header: "US News (Bus.)",
    group: "Rankings",
    align: "right",
    value: (r) => r.colleges?.usnews_business_rank ?? null,
    render: (r) => (
      <span className="text-gray-700">
        {r.colleges?.usnews_business_rank
          ? `#${r.colleges.usnews_business_rank}`
          : "—"}
      </span>
    ),
  },
  {
    key: "acceptance_rate",
    header: "Accept Rate",
    group: "Admissions",
    align: "right",
    value: (r) => r.colleges?.acceptance_rate ?? null,
    render: (r) => <span className="text-gray-700">{pct(r.colleges?.acceptance_rate ?? null)}</span>,
  },
  {
    key: "sat_avg",
    header: "SAT Avg",
    group: "Admissions",
    align: "right",
    value: (r) => r.colleges?.sat_avg ?? null,
    render: (r) => <span className="text-gray-700">{r.colleges?.sat_avg ?? "—"}</span>,
  },
  {
    key: "act_avg",
    header: "ACT Avg",
    group: "Admissions",
    align: "right",
    value: (r) => r.colleges?.act_avg ?? null,
    render: (r) => <span className="text-gray-700">{r.colleges?.act_avg ?? "—"}</span>,
  },
  {
    key: "tuition_in_state",
    header: "Tuition (In)",
    group: "Cost",
    align: "right",
    value: (r) => r.colleges?.tuition_in_state ?? null,
    render: (r) => <span className="text-gray-700">{usd(r.colleges?.tuition_in_state ?? null)}</span>,
  },
  {
    key: "tuition_out_state",
    header: "Tuition (OOS)",
    group: "Cost",
    align: "right",
    value: (r) => r.colleges?.tuition_out_state ?? null,
    render: (r) => <span className="text-gray-700">{usd(r.colleges?.tuition_out_state ?? null)}</span>,
  },
  {
    key: "net_price_avg",
    header: "Net Price",
    group: "Cost",
    align: "right",
    value: (r) => r.colleges?.net_price_avg ?? null,
    render: (r) => <span className="text-gray-700">{usd(r.colleges?.net_price_avg ?? null)}</span>,
  },
  {
    key: "median_debt",
    header: "Median Debt",
    group: "Cost",
    align: "right",
    value: (r) => r.colleges?.median_debt ?? null,
    render: (r) => <span className="text-gray-700">{usd(r.colleges?.median_debt ?? null)}</span>,
  },
  {
    key: "federal_loan_rate",
    header: "Loan Rate",
    group: "Cost",
    align: "right",
    value: (r) => r.colleges?.federal_loan_rate ?? null,
    render: (r) => <span className="text-gray-700">{pct(r.colleges?.federal_loan_rate ?? null)}</span>,
  },
  {
    key: "graduation_rate",
    header: "Grad Rate",
    group: "Outcomes",
    align: "right",
    value: (r) => r.colleges?.graduation_rate ?? null,
    render: (r) => <span className="text-gray-700">{pct(r.colleges?.graduation_rate ?? null)}</span>,
  },
  {
    key: "retention_rate",
    header: "Retention",
    group: "Outcomes",
    align: "right",
    value: (r) => r.colleges?.retention_rate ?? null,
    render: (r) => <span className="text-gray-700">{pct(r.colleges?.retention_rate ?? null)}</span>,
  },
  {
    key: "earnings_median_10yr",
    header: "10yr Earnings",
    group: "Outcomes",
    align: "right",
    value: (r) => r.colleges?.earnings_median_10yr ?? null,
    render: (r) => <span className="text-gray-700">{usd(r.colleges?.earnings_median_10yr ?? null)}</span>,
  },
  {
    key: "interest_level",
    header: "Student Interest",
    group: "Notes",
    align: "right",
    value: (r) => r.interest_level,
    render: (r) => (
      <span className="text-gray-700">
        {r.interest_level ? `${r.interest_level}/5` : "—"}
      </span>
    ),
  },
  {
    key: "counselor_fit_rating",
    header: "Counselor Fit",
    group: "Notes",
    align: "right",
    value: (r) => r.counselor_fit_rating,
    render: (r) => (
      <span className="text-gray-700">
        {r.counselor_fit_rating ? `${r.counselor_fit_rating}/5` : "—"}
      </span>
    ),
  },
  {
    key: "notes",
    header: "Notes",
    group: "Notes",
    value: (r) => r.notes,
    render: (r) => (
      <span className="line-clamp-2 text-gray-700">{r.notes ?? "—"}</span>
    ),
  },
];

const DEFAULT_VISIBLE_COLUMNS = [
  "college_name",
  "category",
  "round_type",
  "intended_major",
  "status",
  "application",
  "deadline_at",
  "acceptance_rate",
  "sat_avg",
];

const STORAGE_KEY = "counselworks:student-colleges:columns";

// Column visibility is persisted in localStorage, exposed as an external
// store so server render and hydration both see the default snapshot.
const columnPrefsListeners = new Set<() => void>();

function subscribeToColumnPrefs(listener: () => void) {
  columnPrefsListeners.add(listener);
  return () => {
    columnPrefsListeners.delete(listener);
  };
}

function getColumnPrefsSnapshot(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function getColumnPrefsServerSnapshot(): string | null {
  return null;
}

function saveVisibleColumns(keys: string[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
  } catch {}
  columnPrefsListeners.forEach((listener) => listener());
}

// ---------------------------------------------------------------------------
// Sortable row
// ---------------------------------------------------------------------------
function SortableRow({
  row,
  visibleColumns,
  canDrag,
  onEdit,
  onRemove,
  onAddWorkflow,
  onCreateApplication,
  onEngagement,
  hasPerCollegeTemplates,
  isCreatingApp,
}: {
  row: StudentCollegeRow;
  visibleColumns: ColumnDef[];
  canDrag: boolean;
  onEdit: (row: StudentCollegeRow) => void;
  onRemove: (row: StudentCollegeRow) => void;
  onAddWorkflow: (row: StudentCollegeRow) => void;
  onCreateApplication: (row: StudentCollegeRow) => void;
  onEngagement: (row: StudentCollegeRow) => void;
  hasPerCollegeTemplates: boolean;
  isCreatingApp: boolean;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: row.id, disabled: !canDrag });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <tr ref={setNodeRef} style={style}>
      {visibleColumns.map((col, index) => (
        <td
          key={col.key}
          data-label={col.header}
          data-column={index === 0 ? "title" : col.key}
          className={cn("px-3 py-3 align-middle", index === 0 && "min-w-40", col.align === "right" && "text-right tabular-nums")}
        >
          {index === 0 ? (
            <span className="flex items-center gap-2">
              <button
                type="button"
                aria-label={canDrag ? "Drag to reorder" : "Switch to your order to drag"}
                title={canDrag ? "Drag to reorder" : "Switch to your order to drag"}
                className={cn(
                  "-ml-1 shrink-0 touch-none rounded p-1",
                  canDrag ? "cursor-grab text-gray-500 hover:bg-gray-100 hover:text-gray-700" : "cursor-not-allowed text-gray-300"
                )}
                {...(canDrag ? attributes : {})}
                {...(canDrag ? listeners : {})}
                disabled={!canDrag}
              >
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="currentColor">
                  <circle cx="5" cy="3" r="1.5" />
                  <circle cx="11" cy="3" r="1.5" />
                  <circle cx="5" cy="8" r="1.5" />
                  <circle cx="11" cy="8" r="1.5" />
                  <circle cx="5" cy="13" r="1.5" />
                  <circle cx="11" cy="13" r="1.5" />
                </svg>
              </button>
              <span className="min-w-0">{col.render ? col.render(row) : String(col.value(row) ?? "—")}</span>
            </span>
          ) : col.render ? (
            col.render(row)
          ) : (
            String(col.value(row) ?? "—")
          )}
        </td>
      ))}
      <td data-column="actions" className="px-3 py-3 text-right align-middle">
        <RowActions
          actions={[
            { label: "Edit details", icon: "edit", onSelect: () => onEdit(row) },
            {
              label: row.application ? "View application" : isCreatingApp ? "Creating…" : "Create application",
              icon: "applications",
              disabled: isCreatingApp,
              onSelect: () => onCreateApplication(row),
            },
            { label: "Interviews & visits", icon: "interview", onSelect: () => onEngagement(row) },
            ...(hasPerCollegeTemplates
              ? [{ label: "Add supplement workflow", icon: "workflows" as const, onSelect: () => onAddWorkflow(row) }]
              : []),
            { label: "Remove from list", icon: "delete", destructive: true, onSelect: () => onRemove(row) },
          ]}
        />
      </td>
    </tr>
  );
}

// ---------------------------------------------------------------------------
// Column settings modal
// ---------------------------------------------------------------------------
function ColumnSettingsModal({
  open,
  onClose,
  visibleKeys,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  visibleKeys: string[];
  onSave: (keys: string[]) => void;
}) {
  const [selected, setSelected] = useState(new Set(visibleKeys));

  // Reset the selection during render whenever the modal opens or the saved
  // keys change while it is open.
  const [prevOpen, setPrevOpen] = useState(open);
  const [prevVisibleKeys, setPrevVisibleKeys] = useState(visibleKeys);
  if (prevOpen !== open || prevVisibleKeys !== visibleKeys) {
    setPrevOpen(open);
    setPrevVisibleKeys(visibleKeys);
    if (open) setSelected(new Set(visibleKeys));
  }

  function toggle(key: string) {
    if (key === "college_name") return; // Always visible
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function save() {
    const ordered = ALL_COLUMNS.map((c) => c.key).filter((k) => selected.has(k));
    onSave(ordered);
    onClose();
  }

  // Group by group
  const groups: Record<string, ColumnDef[]> = {};
  for (const col of ALL_COLUMNS) {
    if (!groups[col.group]) groups[col.group] = [];
    groups[col.group].push(col);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Columns"
      description="Choose which columns to show. College name is always visible."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save}>Save</Button>
        </>
      }
    >
      <div className="space-y-4">
        {Object.entries(groups).map(([group, cols]) => (
          <div key={group}>
            <h3 className="eyebrow mb-2">{group}</h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {cols.map((col) => (
                <label
                  key={col.key}
                  className="option-card"
                >
                  <input
                    type="checkbox"
                    checked={selected.has(col.key)}
                    onChange={() => toggle(col.key)}
                    disabled={col.key === "college_name"}
                  />
                  <span>{col.header}</span>
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Add college modal
// ---------------------------------------------------------------------------
function AddCollegeModal({
  open,
  onClose,
  studentId,
  allColleges,
  existingCollegeIds,
}: {
  open: boolean;
  onClose: () => void;
  studentId: string;
  allColleges: { id: string; name: string }[];
  existingCollegeIds: Set<string>;
}) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const commitWrite = useWriteRefresh();
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const available = allColleges.filter((c) => !existingCollegeIds.has(c.id));
    if (!search) return available;
    const term = search.toLowerCase();
    return available.filter((c) => c.name.toLowerCase().includes(term));
  }, [allColleges, existingCollegeIds, search]);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    formData.set("student_id", studentId);
    startTransition(async () => {
      const result = await addStudentCollege(formData);
      if (result.error) setError(result.error);
      else {
        // Repaint via useWriteRefresh: the action's own revalidation payload
        // is intermittently discarded client-side (PR #17).
        commitWrite(() => {
          setSearch("");
          onClose();
        });
      }
    });
  }

  function handleClose() {
    setError(null);
    setSearch("");
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Add College"
      description="Add a college to this student's list"
      trapFocus
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-sm text-gray-600">
          Verified required supplements for the student’s entry year appear in Essays automatically.{" "}
          <a href="/essays/library" target="_blank" rel="noreferrer" className="link">
            Check library coverage
          </a>
          .
        </p>
        {error && (
          <Alert>{error}</Alert>
        )}
        <div>
          <label htmlFor="add-college-search" className="field-label">
            College
            <span className="ml-0.5 text-danger-500" aria-hidden="true">
              *
            </span>
          </label>
          <Input
            id="add-college-search"
            type="search"
            placeholder="Search colleges..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="mb-2"
          />
          <select
            aria-label="Select college"
            name="college_id"
            required
            className="field"
            size={6}
          >
            {filtered.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <p className="meta mt-1" role="status">
            {filtered.length === 0
              ? "No colleges match, or they are already on the list."
              : `${filtered.length} college${filtered.length === 1 ? "" : "s"} available`}
          </p>
        </div>
        <Select
          id="add-college-category"
          name="category"
          label="Category"
          required
          placeholder="Select category"
          options={CATEGORIES.map((c) => ({ value: c.key, label: c.label }))}
        />
        <Select
          id="add-college-round_type"
          name="round_type"
          label="Application Round"
          placeholder="Select round (optional)"
          options={ROUND_OPTIONS}
        />
        <Input
          id="add-college-intended_major"
          name="intended_major"
          label="Intended Major"
          placeholder="e.g. Computer Science"
        />
        <div className="form-actions">
          <Button icon="add" type="submit" loading={isPending}>
            Add College
          </Button>
          <Button type="button" variant="outline" onClick={handleClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Edit college modal
// ---------------------------------------------------------------------------
function EditCollegeModal({
  open,
  onClose,
  entry,
}: {
  open: boolean;
  onClose: () => void;
  entry: StudentCollegeRow | null;
}) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const commitWrite = useWriteRefresh();

  if (!entry) return null;

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await updateStudentCollege(entry!.id, formData);
      if (result.error) setError(result.error);
      else commitWrite(onClose);
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Edit — ${entry.colleges?.name ?? "College"}`}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <Alert>{error}</Alert>
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Select
            id="edit-college-category"
            name="category"
            label="Category"
            // A college the student added has no category yet. Start empty
            // and require a choice, so saving never assigns one silently.
            defaultValue={CATEGORIES.some((c) => c.key === entry.category) ? entry.category : ""}
            placeholder="Choose a category"
            required
            options={CATEGORIES.map((c) => ({ value: c.key, label: c.label }))}
          />
          <Select
            id="edit-college-status"
            name="status"
            label="Status"
            defaultValue={entry.status}
            options={STATUS_OPTIONS}
          />
          <Select
            id="edit-college-round_type"
            name="round_type"
            label="Application Round"
            defaultValue={entry.round_type ?? ""}
            placeholder="None"
            options={ROUND_OPTIONS}
          />
          <Input
            id="edit-college-intended_major"
            name="intended_major"
            label="Intended Major"
            defaultValue={entry.intended_major ?? ""}
            placeholder="e.g. Computer Science"
          />
          <Select
            id="edit-college-interest_level"
            name="interest_level"
            label="Interest Level"
            defaultValue={entry.interest_level?.toString() ?? ""}
            placeholder="Not rated"
            options={[
              { value: "1", label: "1 — Low" },
              { value: "2", label: "2" },
              { value: "3", label: "3 — Medium" },
              { value: "4", label: "4" },
              { value: "5", label: "5 — High" },
            ]}
          />
          <Select
            id="edit-college-counselor_fit_rating"
            name="counselor_fit_rating"
            label="Counselor Fit Rating"
            defaultValue={entry.counselor_fit_rating?.toString() ?? ""}
            placeholder="Not rated"
            options={[
              { value: "1", label: "1 — Poor Fit" },
              { value: "2", label: "2" },
              { value: "3", label: "3 — Moderate" },
              { value: "4", label: "4" },
              { value: "5", label: "5 — Great Fit" },
            ]}
          />
        </div>
        <Textarea
          id="edit-college-notes"
          name="notes"
          label="Notes"
          defaultValue={entry.notes ?? ""}
          placeholder="Internal counselor notes about this college for this student..."
        />
        <div className="form-actions">
          <Button type="submit" loading={isPending}>
            Save Changes
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Remove confirmation modal
// ---------------------------------------------------------------------------
function RemoveConfirmModal({
  open,
  onClose,
  entry,
}: {
  open: boolean;
  onClose: () => void;
  entry: StudentCollegeRow | null;
}) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const commitWrite = useWriteRefresh();

  if (!entry) return null;

  function handleClose() {
    setError(null);
    onClose();
  }

  function handleRemove() {
    setError(null);
    startTransition(async () => {
      const result = await removeStudentCollege(entry!.id);
      if (result.error) setError(result.error);
      else commitWrite(handleClose);
    });
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title={`Remove ${entry.colleges?.name ?? "this college"} from the list?`}
      footer={
        <>
          <Button variant="outline" onClick={handleClose}>
            Cancel
          </Button>
          <Button icon="delete" variant="danger" onClick={handleRemove} loading={isPending}>
            Remove
          </Button>
        </>
      }
    >
      {error && <Alert className="mb-3">{error}</Alert>}
      <p className="text-sm text-gray-700">
        Any application already started stays, but it will no longer be linked to the college list.
      </p>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Apply per-college supplement workflow modal
// ---------------------------------------------------------------------------
function SupplementWorkflowModal({
  open,
  onClose,
  studentId,
  entry,
  templates,
}: {
  open: boolean;
  onClose: () => void;
  studentId: string;
  entry: StudentCollegeRow | null;
  templates: PerCollegeTemplate[];
}) {
  if (!entry) return null;
  return <Modal open={open} onClose={onClose} size="xl" trapFocus title={`Apply plan — ${entry.colleges?.name ?? 'College'}`}>
    <ApplyPlan key={entry.id} studentId={studentId} studentCollegeId={entry.id} templates={templates} onDone={onClose} onCancel={onClose}/>
  </Modal>;
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------
export function StudentCollegeListClient({
  studentId,
  studentName,
  graduationYear,
  collegeList,
  allColleges,
  perCollegeTemplates,
}: Props) {
  const toast = useToast();
  const router = useRouter();
  const [showAddModal, setShowAddModal] = useState(false);
  const [showColumnsModal, setShowColumnsModal] = useState(false);
  const [editEntry, setEditEntry] = useState<StudentCollegeRow | null>(null);
  const [removeEntry, setRemoveEntry] = useState<StudentCollegeRow | null>(null);
  const [workflowEntry, setWorkflowEntry] = useState<StudentCollegeRow | null>(null);
  const [engagementEntry, setEngagementEntry] =
    useState<StudentCollegeRow | null>(null);

  const visibleKeysRaw = useSyncExternalStore(
    subscribeToColumnPrefs,
    getColumnPrefsSnapshot,
    getColumnPrefsServerSnapshot,
  );
  const visibleKeys = useMemo(() => {
    if (visibleKeysRaw) {
      try {
        return JSON.parse(visibleKeysRaw) as string[];
      } catch {}
    }
    return DEFAULT_VISIBLE_COLUMNS;
  }, [visibleKeysRaw]);

  // Local sort state — when key is "sort_order", drag-to-reorder is enabled.
  const [sortKey, setSortKey] = useState<string>("sort_order");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  // Server data is the source of truth; re-sync the optimistic local copy
  // during render whenever a revalidation delivers a new list.
  const [localList, setLocalList] = useState<StudentCollegeRow[]>(collegeList);
  const [prevCollegeList, setPrevCollegeList] = useState(collegeList);
  if (prevCollegeList !== collegeList) {
    setPrevCollegeList(collegeList);
    setLocalList(collegeList);
  }

  const [creatingFor, setCreatingFor] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const visibleColumns = useMemo(
    () => ALL_COLUMNS.filter((c) => visibleKeys.includes(c.key)),
    [visibleKeys],
  );

  const sortedList = useMemo(() => {
    if (sortKey === "sort_order") {
      return [...localList].sort((a, b) => a.sort_order - b.sort_order);
    }
    const col = ALL_COLUMNS.find((c) => c.key === sortKey);
    if (!col) return localList;
    const dir = sortDir === "asc" ? 1 : -1;
    return [...localList].sort((a, b) => {
      const av = col.value(a);
      const bv = col.value(b);
      if (av == null && bv == null) return 0;
      if (av == null) return 1; // nulls last
      if (bv == null) return -1;
      if (typeof av === "number" && typeof bv === "number") return (av - bv) * dir;
      return String(av).localeCompare(String(bv)) * dir;
    });
  }, [localList, sortKey, sortDir]);

  const existingCollegeIds = useMemo(
    () =>
      new Set(localList.map((e) => e.colleges?.id).filter(Boolean) as string[]),
    [localList],
  );

  function toggleSort(key: string) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const oldIndex = sortedList.findIndex((r) => r.id === active.id);
    const newIndex = sortedList.findIndex((r) => r.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;

    const next = arrayMove(sortedList, oldIndex, newIndex);
    setLocalList(
      next.map((r, i) => ({ ...r, sort_order: i })),
    );
    startTransition(async () => {
      const result = await reorderStudentColleges(next.map((r) => r.id));
      if (result.error) {
        // Roll back on failure
        setLocalList(collegeList);
        toast(result.error, "error");
      } else {
        router.refresh();
      }
    });
  }

  function handleCreateApplication(row: StudentCollegeRow) {
    if (row.application) {
      router.push(`/applications/${row.application.id}`);
      return;
    }
    setCreatingFor(row.id);
    startTransition(async () => {
      const result = await createApplicationFromList(row.id);
      setCreatingFor(null);
      if ("error" in result) {
        toast(result.error, "error");
      } else {
        router.refresh();
      }
    });
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const hasPerCollegeTemplates = perCollegeTemplates.length > 0;
  const totalCount = localList.length;
  const canDrag = sortKey === "sort_order";

  return (
    <EmbeddedShell
      title={`${studentName}'s College List`}
      description={`Class of ${graduationYear} · ${totalCount} college${totalCount !== 1 ? "s" : ""}`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-auto text-sm text-gray-600">
            {totalCount} college{totalCount !== 1 ? "s" : ""} on the list
          </span>
          {sortKey !== "sort_order" && (
            <Button
              icon="undo"
              variant="ghost"
              onClick={() => {
                setSortKey("sort_order");
                setSortDir("asc");
              }}
            >
              Back to your order
            </Button>
          )}
          <Button icon="adjust" variant="outline" onClick={() => setShowColumnsModal(true)}>
            Columns
          </Button>
          <Button icon="download"
            variant="outline"
            onClick={() =>
              window.open(
                `/students/${studentId}/colleges/print`,
                "_blank",
                "noopener",
              )
            }
            disabled={totalCount === 0}
            title={
              totalCount === 0 ? "Add colleges before exporting" : undefined
            }
          >
            Export to PDF
          </Button>
          <Button icon="add" onClick={() => setShowAddModal(true)}>Add College</Button>
        </div>
      }
    >
      {totalCount > 0 && <ListBalanceSummary list={localList} />}
      {totalCount === 0 ? (
        <div className="surface">
          <EmptyState
            icon={<Icon name="colleges" className="h-6 w-6" />}
            title="No colleges yet"
            description="Add the first college to start this student's list."
            actionLabel="Add College"
            onAction={() => setShowAddModal(true)}
          />
        </div>
      ) : (
        <div className="surface">
          <div className="phone-table-container relative overflow-x-auto">
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <table className="data-table task-responsive-table">
                <thead>
                  <tr>
                    {visibleColumns.map((col) => (
                      <th
                        key={col.key}
                        data-sortable="true"
                        aria-sort={sortKey === col.key ? (sortDir === "asc" ? "ascending" : "descending") : undefined}
                        className={cn("select-none whitespace-nowrap px-3 pt-4", col.align === "right" && "text-right")}
                      >
                        <button
                          type="button"
                          onClick={() => toggleSort(col.key)}
                          className="inline-flex items-center gap-1 hover:text-gray-900"
                        >
                          {col.header}
                          {sortKey === col.key && (
                            <span aria-hidden className="text-[10px]">
                              {sortDir === "asc" ? "▲" : "▼"}
                            </span>
                          )}
                        </button>
                      </th>
                    ))}
                    <th data-sortable="false" className="px-3 pt-4">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <SortableContext
                  items={sortedList.map((r) => r.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <tbody>
                    {sortedList.map((row) => (
                      <SortableRow
                        key={row.id}
                        row={row}
                        visibleColumns={visibleColumns}
                        canDrag={canDrag}
                        onEdit={setEditEntry}
                        onRemove={setRemoveEntry}
                        onAddWorkflow={setWorkflowEntry}
                        onEngagement={setEngagementEntry}
                        onCreateApplication={handleCreateApplication}
                        hasPerCollegeTemplates={hasPerCollegeTemplates}
                        isCreatingApp={creatingFor === row.id}
                      />
                    ))}
                  </tbody>
                </SortableContext>
              </table>
            </DndContext>
          </div>
        </div>
      )}

      <AddCollegeModal
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        studentId={studentId}
        allColleges={allColleges}
        existingCollegeIds={existingCollegeIds}
      />

      <EditCollegeModal
        open={!!editEntry}
        onClose={() => setEditEntry(null)}
        entry={editEntry}
      />

      <RemoveConfirmModal
        open={!!removeEntry}
        onClose={() => setRemoveEntry(null)}
        entry={removeEntry}
      />

      <SupplementWorkflowModal
        open={!!workflowEntry}
        onClose={() => setWorkflowEntry(null)}
        studentId={studentId}
        entry={workflowEntry}
        templates={perCollegeTemplates}
      />

      {engagementEntry && (
        <EngagementModal
          open={!!engagementEntry}
          onClose={() => setEngagementEntry(null)}
          studentCollegeId={engagementEntry.id}
          collegeName={engagementEntry.colleges?.name ?? "College"}
          interviewStatus={engagementEntry.interview_status}
          interviewAt={engagementEntry.interview_at}
          engagementLog={engagementEntry.engagement_log_json}
        />
      )}

      <ColumnSettingsModal
        open={showColumnsModal}
        onClose={() => setShowColumnsModal(false)}
        visibleKeys={visibleKeys}
        onSave={(keys) => {
          saveVisibleColumns(keys);
        }}
      />
    </EmbeddedShell>
  );
}
