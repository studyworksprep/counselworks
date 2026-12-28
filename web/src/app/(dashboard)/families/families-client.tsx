"use client";

import { PageShell } from "@/components/layout/page-shell";
import { useDebouncedFilter } from "@/lib/hooks/use-debounced-filter";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/tables/data-table";
import { RowLink } from "@/components/tables/row-link";
import { LinkButton } from "@/components/ui/link-button";
import { IconTile } from "@/components/ui/icon-tile";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";

interface FamilyRow {
  id: string;
  household_name: string;
  students: { id: string; name: string }[];
  primary_contact: string | null;
  city: string | null;
  state_region: string | null;
}

/** Hidden in a narrow list, where the household cell carries the same facts. */
const WIDE_ONLY = "hidden @2xl:table-cell";

const VIEW_TABS = [
  { value: "", label: "Active" },
  { value: "archived", label: "Archived" },
];

const studentNames = (row: FamilyRow) => row.students.map((s) => s.name).join(", ");
const location = (row: FamilyRow) => [row.city, row.state_region].filter(Boolean).join(", ");

const buildColumns = (navigate: (href: string) => void): Column<FamilyRow>[] => [
  {
    key: "household_name",
    header: "Household",
    sortValue: (row) => row.household_name,
    render: (row) => (
      <div className="flex items-center gap-3">
        <IconTile icon="families" size="sm" />
        <div className="min-w-0">
          <RowLink href={`/families/${row.id}`} onNavigate={navigate}>{row.household_name}</RowLink>
          <p className="meta @2xl:hidden">{studentNames(row) || "No students"}</p>
          {row.primary_contact && <p className="meta @2xl:hidden">Contact: {row.primary_contact}</p>}
        </div>
      </div>
    ),
  },
  {
    // Derived from a join — not server-sortable (fix plan 11.1).
    key: "students",
    header: "Students",
    className: WIDE_ONLY,
    render: (row) =>
      row.students.length ? (
        <span className="text-gray-700">{studentNames(row)}</span>
      ) : (
        <span className="text-gray-500">None yet</span>
      ),
  },
  {
    // Derived from a join — not server-sortable.
    key: "primary_contact",
    header: "Primary Contact",
    className: WIDE_ONLY,
    render: (row) =>
      row.primary_contact ? (
        <span className="text-gray-700">{row.primary_contact}</span>
      ) : (
        <span className="text-gray-500">None yet</span>
      ),
  },
  {
    // Sorts by city (a real column); state is shown alongside.
    key: "city",
    header: "Location",
    className: WIDE_ONLY,
    sortValue: location,
    render: (row) => <span className="text-gray-700">{location(row) || "—"}</span>,
  },
];

export function FamiliesClient({
  families,
  pagination,
  canCreate,
}: {
  families: FamilyRow[];
  pagination: { page: number; pageSize: number; total: number };
  canCreate: boolean;
}) {
  const { searchParams, setParam, setSearchParamDebounced, setParams, navigate } =
    useDebouncedFilter("/families");

  const columns = buildColumns(navigate);
  const searching = !!searchParams.get("search");
  const showingArchived = searchParams.get("view") === "archived";
  const sortParam = searchParams.get("sort");
  const dirParam = searchParams.get("dir") === "desc" ? "desc" : "asc";

  return (
    <PageShell
      title="Families"
      description="Manage family and household records"
      actions={
        canCreate ? (
          <div className="flex flex-wrap items-center gap-2">
            <LinkButton icon="upload" variant="outline" href="/students/import">Import CSV</LinkButton>
            <LinkButton icon="add" href="/families/new">Add Family</LinkButton>
          </div>
        ) : undefined
      }
    >
      <Card>
        <div className="toolbar flex flex-wrap items-center gap-3">
          <div className="pill-tabs" role="group" aria-label="Households shown">
            {VIEW_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                className="pill-tab"
                aria-pressed={showingArchived === (tab.value === "archived")}
                onClick={() => setParam("view", tab.value)}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <Input
            type="search"
            aria-label="Search families by household name"
            placeholder="Search families..."
            defaultValue={searchParams.get("search") ?? ""}
            onChange={(e) =>
              setSearchParamDebounced("search", e.target.value)
            }
            className="sm:max-w-xs"
          />
          <p className="meta ml-auto" role="status">
            {pagination.total} {pagination.total === 1 ? "family" : "families"}
          </p>
        </div>

        {families.length === 0 ? (
          <EmptyState
            icon={<Icon name="families" className="h-6 w-6" />}
            title={searching ? "No families match" : showingArchived ? "No archived families" : "No families yet"}
            description={
              searching
                ? "Try a different household name."
                : showingArchived
                ? "Households archived from their family page appear here."
                : canCreate
                  ? "Add a family household to start linking students and parents."
                  : "Families appear here once an owner or admin assigns their students to you."
            }
            actionLabel={canCreate && !showingArchived && !searching ? "Add Family" : undefined}
            actionHref="/families/new"
          />
        ) : (
          <div className="@container">
            <DataTable
              columns={columns}
              data={families}
              keyExtractor={(f) => f.id}
              onRowClick={(f) => navigate(`/families/${f.id}`)}
              server={{
                page: pagination.page,
                pageSize: pagination.pageSize,
                total: pagination.total,
                sort: sortParam
                  ? { key: sortParam, dir: dirParam }
                  : { key: "household_name", dir: "asc" },
                onPageChange: (p) => setParams({ page: String(p) }),
                onSortChange: (key, dir) =>
                  setParams({ sort: key, dir, page: "" }),
              }}
            />
          </div>
        )}
      </Card>
    </PageShell>
  );
}
