"use client";

import { CollegePlanningTabs } from "@/components/colleges/college-planning-tabs";
import Link from "next/link";

import { useState, useCallback, useTransition, useMemo } from "react";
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
import { PageShell } from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { CategoryLabel } from "@/components/colleges/category-label";
import { Modal } from "@/components/modals/modal";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Alert } from "@/components/ui/alert";
import { addStudentCollege, reorderStudentColleges } from "@/lib/actions/colleges";
import {
  COLLEGE_LIST_CATEGORIES,
  COLLEGE_LIST_STATUS_LABELS,
} from "@/lib/constants/colleges";
import { APPLICATION_ROUNDS, ROUND_SHORT_LABELS } from "@/lib/constants/applications";
import { useDebouncedFilter } from "@/lib/hooks/use-debounced-filter";
import { humanizeToken } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
export interface CollegeListRow {
  id: string;
  category: string;
  round_type: string | null;
  intended_major: string | null;
  status: string;
  interest_level: number | null;
  sort_order: number;
  student_id: string;
  student_name: string;
  college_id: string;
  college_name: string;
  college_slug: string;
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
  has_scorecard: boolean;
}

// ---------------------------------------------------------------------------
// Column definitions — all available columns
// ---------------------------------------------------------------------------
function pct(value: number | null) {
  if (value == null) return "—";
  return `${(value * 100).toFixed(0)}%`;
}
function usd(value: number | null) {
  if (value == null) return "—";
  return `$${value.toLocaleString()}`;
}
function num(value: number | null) {
  if (value == null) return "—";
  return value.toLocaleString();
}

interface ColumnDef {
  key: string;
  header: string;
  group: string;
  render: (row: CollegeListRow) => React.ReactNode;
}

const ALL_COLUMNS: ColumnDef[] = [
  {
    key: "college_name",
    header: "College",
    group: "Core",
    render: (row) => (
      <div>
        <Link prefetch={false} href={`/students/${row.student_id}/colleges/${row.id}`} onClick={(e) => e.stopPropagation()} className="font-semibold text-gray-900 hover:text-primary-700 hover:underline">{row.college_name}</Link>
        {!row.has_scorecard && (
          <span className="meta block">No college data yet</span>
        )}
      </div>
    ),
  },
  {
    key: "student_name",
    header: "Student",
    group: "Core",
    render: (row) => <span className="text-gray-700">{row.student_name}</span>,
  },
  {
    key: "category",
    header: "Category",
    group: "Core",
    render: (row) => (
      <CategoryLabel category={row.category} />
    ),
  },
  {
    key: "status",
    header: "Status",
    group: "Core",
    render: (row) => (
      <span className="text-gray-700">
        {COLLEGE_LIST_STATUS_LABELS[row.status] ?? humanizeToken(row.status)}
      </span>
    ),
  },
  {
    key: "round_type",
    header: "Round",
    group: "Application",
    render: (row) => (
      <span className="text-gray-700">
        {row.round_type ? ROUND_SHORT_LABELS[row.round_type] ?? row.round_type : "—"}
      </span>
    ),
  },
  {
    key: "intended_major",
    header: "Major",
    group: "Application",
    render: (row) => (
      <span className="text-gray-700">{row.intended_major ?? "—"}</span>
    ),
  },
  {
    key: "usnews_rank",
    header: "US News",
    group: "Rankings",
    render: (row) => {
      const label = row.usnews_national_rank
        ? `#${row.usnews_national_rank}`
        : row.usnews_liberal_arts_rank
          ? `#${row.usnews_liberal_arts_rank} LAC`
          : "—";
      return <span className="text-gray-700">{label}</span>;
    },
  },
  {
    key: "usnews_business_rank",
    header: "Business Rank",
    group: "Rankings",
    render: (row) => (
      <span className="text-gray-700">
        {row.usnews_business_rank ? `#${row.usnews_business_rank}` : "—"}
      </span>
    ),
  },
  {
    key: "acceptance_rate",
    header: "Accept Rate",
    group: "Admissions",
    render: (row) => (
      <span className="text-gray-700">{pct(row.acceptance_rate)}</span>
    ),
  },
  {
    key: "sat_avg",
    header: "SAT Avg",
    group: "Admissions",
    render: (row) => (
      <span className="text-gray-700">{row.sat_avg ?? "—"}</span>
    ),
  },
  {
    key: "act_avg",
    header: "ACT Avg",
    group: "Admissions",
    render: (row) => (
      <span className="text-gray-700">{row.act_avg ?? "—"}</span>
    ),
  },
  {
    key: "undergraduate_size",
    header: "Enrollment",
    group: "School Info",
    render: (row) => (
      <span className="text-gray-700">{num(row.undergraduate_size)}</span>
    ),
  },
  {
    key: "institution_type",
    header: "Type",
    group: "School Info",
    render: (row) => (
      <span className="text-gray-700">{row.institution_type ?? "—"}</span>
    ),
  },
  {
    key: "locale_type",
    header: "Setting",
    group: "School Info",
    render: (row) => (
      <span className="text-gray-700">{row.locale_type ?? "—"}</span>
    ),
  },
  {
    key: "tuition_in_state",
    header: "Tuition (In-State)",
    group: "Cost",
    render: (row) => (
      <span className="text-gray-700">{usd(row.tuition_in_state)}</span>
    ),
  },
  {
    key: "tuition_out_state",
    header: "Tuition (OOS)",
    group: "Cost",
    render: (row) => (
      <span className="text-gray-700">{usd(row.tuition_out_state)}</span>
    ),
  },
  {
    key: "net_price_avg",
    header: "Net Price",
    group: "Cost",
    render: (row) => (
      <span className="text-gray-700">{usd(row.net_price_avg)}</span>
    ),
  },
  {
    key: "median_debt",
    header: "Median Debt",
    group: "Cost",
    render: (row) => (
      <span className="text-gray-700">{usd(row.median_debt)}</span>
    ),
  },
  {
    key: "federal_loan_rate",
    header: "Loan Rate",
    group: "Cost",
    render: (row) => (
      <span className="text-gray-700">{pct(row.federal_loan_rate)}</span>
    ),
  },
  {
    key: "graduation_rate",
    header: "Grad Rate",
    group: "Outcomes",
    render: (row) => (
      <span className="text-gray-700">{pct(row.graduation_rate)}</span>
    ),
  },
  {
    key: "retention_rate",
    header: "Retention",
    group: "Outcomes",
    render: (row) => (
      <span className="text-gray-700">{pct(row.retention_rate)}</span>
    ),
  },
  {
    key: "earnings_median_10yr",
    header: "10yr Earnings",
    group: "Outcomes",
    render: (row) => (
      <span className="text-gray-700">{usd(row.earnings_median_10yr)}</span>
    ),
  },
];

const DEFAULT_VISIBLE_COLUMNS = [
  "college_name",
  "student_name",
  "category",
  "usnews_rank",
  "acceptance_rate",
  "sat_avg",
  "tuition_out_state",
  "graduation_rate",
  "round_type",
  "status",
];

const STORAGE_KEY = "counselworks:college-planning:columns";

function loadVisibleColumns(): string[] {
  if (typeof window === "undefined") return DEFAULT_VISIBLE_COLUMNS;
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return JSON.parse(saved);
  } catch {}
  return DEFAULT_VISIBLE_COLUMNS;
}

// ---------------------------------------------------------------------------
// Sortable row component
// ---------------------------------------------------------------------------
function SortableRow({
  row,
  columns,
  onRowClick,
}: {
  row: CollegeListRow;
  columns: ColumnDef[];
  onRowClick: (row: CollegeListRow) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: row.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  return (
    <tr
      ref={setNodeRef}
      style={style}
      data-clickable="true"
      onClick={() => onRowClick(row)}
    >
      <td data-column="actions" className="w-8 px-2 py-3">
        <button
          type="button"
          aria-label={`Reorder ${row.college_name} for ${row.student_name}`}
          className="cursor-grab touch-none rounded p-1 text-gray-500 hover:text-gray-700 focus-visible:outline-2 focus-visible:outline-primary-500"
          {...attributes}
          {...listeners}
          onClick={(e) => e.stopPropagation()}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="currentColor"
            aria-hidden="true"
          >
            <circle cx="5" cy="3" r="1.5" />
            <circle cx="11" cy="3" r="1.5" />
            <circle cx="5" cy="8" r="1.5" />
            <circle cx="11" cy="8" r="1.5" />
            <circle cx="5" cy="13" r="1.5" />
            <circle cx="11" cy="13" r="1.5" />
          </svg>
        </button>
      </td>
      {columns.map((col) => (
        <td key={col.key} data-label={col.header} data-column={col.key === "college_name" ? "title" : col.key} className="px-4 py-3">
          {col.render(row)}
        </td>
      ))}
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
  const [selected, setSelected] = useState<Set<string>>(
    new Set(visibleKeys)
  );

  // Reset selections when modal opens
  const handleClose = () => {
    setSelected(new Set(visibleKeys));
    onClose();
  };

  function toggle(key: string) {
    // College name is always visible
    if (key === "college_name") return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const groups = useMemo(() => {
    const map = new Map<string, ColumnDef[]>();
    for (const col of ALL_COLUMNS) {
      const list = map.get(col.group) ?? [];
      list.push(col);
      map.set(col.group, list);
    }
    return map;
  }, []);

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Customize Columns"
      description="Choose what the table shows. Saved on this browser."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={handleClose}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              // Preserve order from ALL_COLUMNS
              const ordered = ALL_COLUMNS
                .filter((c) => selected.has(c.key))
                .map((c) => c.key);
              onSave(ordered);
              onClose();
            }}
          >
            Apply
          </Button>
        </>
      }
    >
      <div className="space-y-4 max-h-[60vh] overflow-y-auto">
        {Array.from(groups.entries()).map(([group, cols]) => (
          <div key={group}>
            <h3 className="eyebrow mb-2">
              {group}
            </h3>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {cols.map((col) => (
                <label
                  key={col.key}
                  className="option-card select-none"
                >
                  <input
                    type="checkbox"
                    checked={selected.has(col.key)}
                    disabled={col.key === "college_name"}
                    onChange={() => toggle(col.key)}
                  />
                  {col.header}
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
// Add to College List modal
// ---------------------------------------------------------------------------
function AddCollegeModal({
  open,
  onClose,
  students,
  colleges,
}: {
  open: boolean;
  onClose: () => void;
  students: { id: string; name: string }[];
  colleges: { id: string; name: string }[];
}) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [collegeSearch, setCollegeSearch] = useState("");

  const filteredColleges = useMemo(() => {
    if (!collegeSearch) return colleges;
    const term = collegeSearch.toLowerCase();
    return colleges.filter((c) => c.name.toLowerCase().includes(term));
  }, [colleges, collegeSearch]);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await addStudentCollege(formData);
      if (result.error) {
        setError(result.error);
      } else {
        setCollegeSearch("");
        onClose();
      }
    });
  }

  function handleClose() {
    setError(null);
    setCollegeSearch("");
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Add to College List"
      description="Add a college to a student's research list"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-sm text-gray-600">Verified required supplements for the student’s entry year will appear in Essays automatically. <a href="/essays/library" target="_blank" rel="noreferrer" className="link">Check library coverage</a>.</p>
        {error && (
          <Alert>{error}</Alert>
        )}

        <Select
          id="add-student_id"
          name="student_id"
          label="Student"
          required
          placeholder="Select a student"
          options={students.map((s) => ({
            value: s.id,
            label: s.name,
          }))}
        />

        <div>
          <label htmlFor="add-college-search" className="field-label">
            College<span className="ml-0.5 text-danger-500" aria-hidden="true">*</span>
          </label>
          <Input
            id="add-college-search"
            type="search"
            placeholder="Type to search colleges..."
            value={collegeSearch}
            onChange={(e) => setCollegeSearch(e.target.value)}
            className="mb-1"
          />
          <select
            aria-label="Select college"
            name="college_id"
            required className="field"
            size={5}
          >
            {filteredColleges.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <p className="meta mt-1">
            {filteredColleges.length} college{filteredColleges.length !== 1 && "s"}
          </p>
        </div>

        <Select
          id="add-category"
          name="category"
          label="Category"
          required
          placeholder="Select category"
          options={[...COLLEGE_LIST_CATEGORIES]}
        />

        <Select
          id="add-round_type"
          name="round_type"
          label="Application Round"
          placeholder="Select round (optional)"
          options={[...APPLICATION_ROUNDS]}
        />

        <Input id="add-major" name="intended_major" label="Intended Major" placeholder="e.g. Computer Science" />

        <div className="form-actions">
          <Button icon="add" type="submit" loading={isPending}>
            Add to List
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
// Main component
// ---------------------------------------------------------------------------
export function CollegePlanningClient({
  list,
  students,
  colleges,
}: {
  list: CollegeListRow[];
  students: { id: string; name: string }[];
  colleges: { id: string; name: string }[];
}) {
  const { searchParams, setParam, setSearchParamDebounced, navigate } =
    useDebouncedFilter("/college-planning");
  const [, startTransition] = useTransition();

  // Modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [showColumnModal, setShowColumnModal] = useState(false);

  // Column visibility
  const [visibleKeys, setVisibleKeys] = useState<string[]>(loadVisibleColumns);
  const visibleColumns = useMemo(
    () => ALL_COLUMNS.filter((c) => visibleKeys.includes(c.key)),
    [visibleKeys]
  );

  function saveColumns(keys: string[]) {
    setVisibleKeys(keys);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(keys));
    } catch {}
  }

  // Drag-and-drop state — local list for optimistic reorder
  const [localList, setLocalList] = useState(list);
  // Follow the server list whenever it refreshes, so edits made elsewhere show.
  const [serverList, setServerList] = useState(list);
  if (list !== serverList) {
    setServerList(list);
    setLocalList(list);
  }
  const [orderError, setOrderError] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id) return;

      const from = localList.findIndex((r) => r.id === active.id);
      const to = localList.findIndex((r) => r.id === over.id);
      if (from < 0 || to < 0) return;
      const next = arrayMove(localList, from, to);
      setLocalList(next);
      setOrderError(null);
      startTransition(async () => {
        const result = await reorderStudentColleges(next.map((r) => r.id));
        if ("error" in result && result.error) {
          setLocalList(localList);
          setOrderError("The new order wasn't saved. Try moving it again.");
        }
      });
    },
    [localList, startTransition]
  );

  return (
    <PageShell
      title="College Planning"
      description="Every student's college list in one place"
      actions={
        <div className="flex flex-wrap gap-2">
          <Button icon="adjust" variant="outline" onClick={() => setShowColumnModal(true)}>
            Columns
          </Button>
          <Button icon="add" onClick={() => setShowAddModal(true)}>
            Add to College List
          </Button>
        </div>
      }
    >
      <CollegePlanningTabs />
      {orderError && <Alert className="mb-4">{orderError}</Alert>}
      <Card>
        <div className="toolbar">
          <div className="flex flex-wrap items-center gap-3">
            <Input
              type="search"
              aria-label="Filter by college or student"
              placeholder="Filter list by college or student..."
              defaultValue={searchParams.get("search") ?? ""}
              onChange={(e) => setSearchParamDebounced("search", e.target.value)}
              className="sm:max-w-xs"
            />
            <Select
              aria-label="Filter by category"
              placeholder="All categories"
              value={searchParams.get("category") ?? ""}
              onChange={(e) => setParam("category", e.target.value)}
              options={[...COLLEGE_LIST_CATEGORIES]}
              className="w-44"
            />
            <p className="meta ml-auto">
              {localList.length} college{localList.length !== 1 && "s"}
            </p>
          </div>
          <p className="mt-2 text-sm text-gray-600">
            Looking for a college that isn&apos;t on a list?{" "}
            <Link href="/college-planning/discover" className="link">Search the catalog</Link>
          </p>
        </div>

        {localList.length === 0 ? (
          searchParams.get("search") || searchParams.get("category") ? (
            <EmptyState
              icon={<Icon name="search" className="h-6 w-6" />}
              title="No colleges match"
              description="This page only shows colleges already on a student's list. Discover searches the whole catalog."
              actionLabel="Open Discover"
              actionHref="/college-planning/discover"
            />
          ) : (
            <EmptyState
              icon={<Icon name="colleges" className="h-6 w-6" />}
              title="No college lists yet"
              description="Start adding colleges to student lists to track applications and deadlines."
              actionLabel="Add to College List"
              onAction={() => setShowAddModal(true)}
            />
          )
        ) : (
          <div className="task-table-container overflow-x-auto">
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <table className="data-table task-responsive-table">
                <thead>
                  <tr>
                    <th className="w-8 px-2 py-3"><span className="sr-only">Reorder</span></th>
                    {visibleColumns.map((col) => (
                      <th key={col.key} className="px-4 py-3">{col.header}</th>
                    ))}
                  </tr>
                </thead>
                <SortableContext
                  items={localList.map((r) => r.id)}
                  strategy={verticalListSortingStrategy}
                >
                  <tbody>
                    {localList.map((row) => (
                      <SortableRow
                        key={row.id}
                        row={row}
                        columns={visibleColumns}
                        onRowClick={(r) =>
                          navigate(`/college-planning/${r.college_id}`)
                        }
                      />
                    ))}
                  </tbody>
                </SortableContext>
              </table>
            </DndContext>
          </div>
        )}
      </Card>

      <AddCollegeModal
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        students={students}
        colleges={colleges}
      />

      <ColumnSettingsModal
        open={showColumnModal}
        onClose={() => setShowColumnModal(false)}
        visibleKeys={visibleKeys}
        onSave={saveColumns}
      />
    </PageShell>
  );
}
