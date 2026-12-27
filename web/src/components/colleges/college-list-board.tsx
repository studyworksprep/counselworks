"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { CompareToggle } from "@/components/colleges/comparison-picker";
import { TONE_BAR } from "@/components/ui/area-tones";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Select } from "@/components/ui/select";
import { saveCollegeOrder } from "@/lib/actions/saved-colleges";
import {
  COLLEGE_LIST_COLUMNS, formatCollegeListCell, parseCollegeListPrefs, sortCollegeList,
  type CollegeListColumn, type CollegeListPrefs, type CollegeListRow, type CollegeListSort,
} from "@/lib/colleges/list-columns";
import { COLLEGE_BALANCE_CATEGORIES, COLLEGE_LIST_CATEGORY_LABELS } from "@/lib/constants/colleges";
import { cn } from "@/lib/utils";
import { categoryTone } from "./category-tones";
import { StartApplicationButton } from "./student-list-actions";

// View settings (columns, sort, grouping) are a per-browser preference, like
// the staff planning table's columns. The order itself is saved to the
// student's account (saveCollegeOrder).
const listeners = new Set<() => void>();
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function readPrefs(key: string) {
  try { return window.localStorage.getItem(key) ?? ""; } catch { return ""; }
}
function writePrefs(key: string, prefs: CollegeListPrefs) {
  try { window.localStorage.setItem(key, JSON.stringify(prefs)); } catch { /* keep this visit's view */ }
  listeners.forEach((listener) => listener());
}

const cell = "px-3 py-1.5 align-middle";
const iconButton = "inline-flex h-7 w-7 items-center justify-center rounded-md text-gray-600 hover:bg-gray-100 hover:text-ink-900 disabled:cursor-not-allowed disabled:opacity-30";

function Interest({ value }: { value: number | null }) {
  if (!value) return <span className="text-gray-500">Not rated</span>;
  return (
    <span role="img" aria-label={`${value} out of 5`} className="inline-flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={cn("h-2 w-2 rounded-full", n <= value ? "bg-primary-600" : "bg-gray-300")} />
      ))}
    </span>
  );
}

function Cell({ row, column, readOnly }: { row: CollegeListRow; column: CollegeListColumn; readOnly: boolean }) {
  if (column.kind === "category") return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span aria-hidden="true" className={cn("h-2.5 w-2.5 rounded-full", TONE_BAR[categoryTone(row.category)])} />
      {COLLEGE_LIST_CATEGORY_LABELS[row.category] ?? row.category}
    </span>
  );
  if (column.kind === "interest") return <Interest value={row.interest} />;
  if (column.kind === "status" && readOnly) return <span className="whitespace-nowrap">{row.status}</span>;
  if (column.kind === "status") return row.application ? (
    <Link prefetch={false} href={row.application.href} onClick={(event) => event.stopPropagation()}
      className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-primary-700 hover:underline">
      <Icon name="applications" className="h-4 w-4 shrink-0" />In Applications
    </Link>
  ) : (
    // The dialog renders inside this cell; keep its clicks from opening the row.
    <span className="flex items-center gap-x-1 whitespace-nowrap" onClick={(event) => event.stopPropagation()}>
      <span className="whitespace-nowrap">{row.status}</span>
      <StartApplicationButton compact studentCollegeId={row.id} collegeName={row.name} round={row.roundValue} />
    </span>
  );
  return <span className={column.kind === "text" ? undefined : "tabular-nums"}>{formatCollegeListCell(row, column)}</span>;
}

/**
 * The big-picture layout of "On my list": every college in one compact,
 * sortable table. The student picks the columns, drags rows into their own
 * order, ticks colleges to compare, and opens any row in a side panel that
 * holds the full college card (rendered on the server and passed in).
 *
 * `readOnly` is a parent's view of a child's list: the counselor's order,
 * no arranging, comparing or starting applications, and no "My interest"
 * column, which is private to the student.
 */
export function CollegeListBoard({ rows, details, owner, readOnly = false, label = "My colleges", hrefBase = "/student-applications/college" }: {
  rows: CollegeListRow[];
  /** The full card for each row, keyed by row id. */
  details: Record<string, ReactNode>;
  /** Scopes the saved view settings to this student on a shared browser. */
  owner: string;
  readOnly?: boolean;
  label?: string;
  /** Where a college's name leads; the row id is appended. */
  hrefBase?: string;
}) {
  const sortId = useId();
  const available = COLLEGE_LIST_COLUMNS.filter((column) => !readOnly || column.key !== "interest");
  const sortOptions = [
    { value: "mine", label: readOnly ? "Counselor's order" : "My order" },
    { value: "name", label: "College name" },
    ...available.map(({ key, label }) => ({ value: key as string, label: label as string })),
  ];
  const key = `counselworks:college-list:v1:${owner}`;
  const raw = useSyncExternalStore(subscribe, () => readPrefs(key), () => "");
  const prefs = parseCollegeListPrefs(raw);
  const setPrefs = (change: Partial<CollegeListPrefs>) => writePrefs(key, { ...prefs, ...change });

  // The student's order as last arranged here; the server order until then.
  const [placed, setPlaced] = useState<string[] | null>(null);
  const [pending, start] = useTransition();
  const [notice, setNotice] = useState<{ error?: boolean; text: string } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const closeButton = useRef<HTMLButtonElement | null>(null);

  const byId = new Map(rows.map((row) => [row.id, row]));
  const mine = placed
    ? [...placed.flatMap((id) => byId.get(id) ?? []), ...rows.filter((row) => !placed.includes(row.id))]
    : sortCollegeList(rows, "mine");
  const sorted = prefs.sort === "mine" ? mine : sortCollegeList(mine, prefs.sort, prefs.descending);
  const columns = available.filter((column) => prefs.columns.includes(column.key));
  const canArrange = !readOnly && prefs.sort === "mine" && !prefs.grouped;
  const groups = prefs.grouped
    ? COLLEGE_BALANCE_CATEGORIES.map((category) => ({
        label: category.label as string, value: category.value as string,
        rows: sorted.filter((row) => row.category === category.value),
      })).filter((group) => group.rows.length)
    : [{ label: "", value: "", rows: sorted }];
  const open = openId ? byId.get(openId) : undefined;

  function arrange(next: CollegeListRow[]) {
    setPlaced(next.map((row) => row.id));
    setNotice(null);
    start(async () => {
      const result = await saveCollegeOrder(next.map((row) => row.collegeId));
      setNotice("error" in result ? { error: true, text: result.error } : { text: "Order saved" });
    });
  }
  function move(id: string, to: number) {
    const from = mine.findIndex((row) => row.id === id);
    if (from < 0 || to < 0 || to >= mine.length || from === to) return;
    const next = [...mine];
    next.splice(to, 0, ...next.splice(from, 1));
    arrange(next);
  }
  function show(id: string, from: HTMLElement) {
    opener.current = from;
    setOpenId(id);
  }
  function close() {
    setOpenId(null);
    opener.current?.focus();
  }
  useEffect(() => {
    if (!openId) return;
    closeButton.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpenId(null);
      opener.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openId]);

  return (
    <section aria-label={label} data-testid="college-list-board" className="surface overflow-hidden">
      <div className="toolbar flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="w-48">
          <Select id={sortId} label="Sort by" options={sortOptions} value={prefs.sort}
            onChange={(event) => setPrefs({ sort: event.target.value as CollegeListSort })} />
        </div>
        {prefs.sort !== "mine" && (
          <>
            <Button variant="outline" size="sm" onClick={() => setPrefs({ descending: !prefs.descending })}>
              {prefs.descending ? "High to low" : "Low to high"}
            </Button>
            {!readOnly && (
              <Button variant="outline" size="sm" disabled={pending}
                onClick={() => { arrange(sorted); setPrefs({ sort: "mine" }); }}>
                Make this my order
              </Button>
            )}
          </>
        )}
        <label className="check-row min-h-9">
          <input type="checkbox" checked={prefs.grouped} onChange={(event) => setPrefs({ grouped: event.target.checked })} />
          Group by category
        </label>
        <details className="relative ml-auto">
          <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-2 rounded-[10px] border border-gray-300 bg-white px-3 text-sm font-semibold text-ink-800 shadow-sm hover:border-primary-300 [&::-webkit-details-marker]:hidden">
            <Icon name="adjust" className="h-4 w-4" />Columns
          </summary>
          <fieldset className="absolute right-0 z-30 mt-2 max-h-80 w-60 space-y-1 overflow-y-auto rounded-xl border border-gray-200 bg-white p-3 shadow-lift">
            <legend className="sr-only">Columns to show</legend>
            {available.map((column) => (
              <label key={column.key} className="check-row">
                <input type="checkbox" checked={prefs.columns.includes(column.key)}
                  onChange={(event) => setPrefs({
                    columns: COLLEGE_LIST_COLUMNS.map((c) => c.key).filter((k) =>
                      k === column.key ? event.target.checked : prefs.columns.includes(k)),
                  })} />
                {column.label}
              </label>
            ))}
          </fieldset>
        </details>
      </div>
      {/* relative: keeps the visually hidden headers inside the scroll area on a phone. */}
      <div className="relative overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr className="text-xs font-semibold text-gray-600">
              {!readOnly && <th scope="col" className={cn(cell, "w-px")}><span className="sr-only">Arrange and compare</span></th>}
              <th scope="col" className={cell}>College</th>
              {columns.map((column) => (
                <th key={column.key} scope="col" className={cn(cell, "whitespace-nowrap")}
                  aria-sort={prefs.sort === column.key ? (prefs.descending ? "descending" : "ascending") : undefined}>
                  <button type="button" className="inline-flex items-center gap-1 hover:text-ink-900"
                    onClick={() => setPrefs(prefs.sort === column.key
                      ? { descending: !prefs.descending } : { sort: column.key, descending: false })}>
                    {column.label}
                    {prefs.sort === column.key && <span aria-hidden="true">{prefs.descending ? "↓" : "↑"}</span>}
                  </button>
                </th>
              ))}
              <th scope="col" className={cn(cell, "w-px")}><span className="sr-only">Details</span></th>
            </tr>
          </thead>
          {groups.map((group) => (
            <tbody key={group.value}>
              {group.label && (
                <tr>
                  <th scope="colgroup" colSpan={columns.length + (readOnly ? 2 : 3)} className="bg-canvas px-3 py-1.5 text-left text-xs font-semibold text-gray-700">
                    {group.label} · {group.rows.length}
                  </th>
                </tr>
              )}
              {group.rows.map((row) => {
                const index = mine.indexOf(row);
                return (
                  <tr key={row.id} data-clickable="true" data-college={row.name}
                    className={cn(dragging === row.id && "opacity-50", openId === row.id && "bg-primary-50")}
                    draggable={canArrange}
                    onDragStart={(event) => { setDragging(row.id); event.dataTransfer.effectAllowed = "move"; }}
                    onDragEnd={() => setDragging(null)}
                    onDragOver={(event) => { if (dragging && canArrange) event.preventDefault(); }}
                    onDrop={(event) => { event.preventDefault(); if (dragging) move(dragging, index); setDragging(null); }}
                    onClick={(event) => {
                      if ((event.target as HTMLElement).closest("a, button, input, label")) return;
                      show(row.id, event.currentTarget);
                    }}>
                    {!readOnly && <td className={cn(cell, "whitespace-nowrap")}>
                      <span className="flex items-center gap-0.5">
                        {canArrange && (
                          <>
                            <span aria-hidden="true" title="Drag to rearrange" className="cursor-grab select-none px-1 text-gray-500">⋮⋮</span>
                            <button type="button" className={iconButton} disabled={pending || index === 0}
                              aria-label={`Move ${row.name} up`} onClick={() => move(row.id, index - 1)}>↑</button>
                            <button type="button" className={iconButton} disabled={pending || index === mine.length - 1}
                              aria-label={`Move ${row.name} down`} onClick={() => move(row.id, index + 1)}>↓</button>
                          </>
                        )}
                        <CompareToggle collegeId={row.collegeId} collegeName={row.name} compact />
                      </span>
                    </td>}
                    <th scope="row" className={cn(cell, "min-w-44 text-left text-sm font-semibold normal-case tracking-normal text-ink-900")}>
                      <Link prefetch={false} href={`${hrefBase}/${row.id}`} className="hover:text-primary-700 hover:underline">
                        {row.name}
                      </Link>
                    </th>
                    {columns.map((column) => (
                      <td key={column.key} className={cn(cell, "text-gray-800")}><Cell row={row} column={column} readOnly={readOnly} /></td>
                    ))}
                    <td className={cell}>
                      <button type="button" className={iconButton} aria-label={`Show details for ${row.name}`}
                        aria-haspopup="dialog" onClick={(event) => show(row.id, event.currentTarget)}>
                        <Icon name="next" className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      </div>
      <p className="meta flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-5 py-2.5">
        <span>
          {readOnly
            ? "Select a row to see the full college card."
            : canArrange
            ? "Drag a row or use the arrows to set your own order. Only you see it."
            : "Sort by My order, ungrouped, to rearrange your list."}
        </span>
        {notice && (
          <span role={notice.error ? "alert" : "status"} className={notice.error ? "text-danger-700" : undefined}>{notice.text}</span>
        )}
      </p>
      {open && (
        <div className="fixed inset-0 z-[45] flex justify-end bg-black/40" onClick={close}>
          <aside role="dialog" aria-modal="true" aria-label={`${open.name} details`}
            className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="dialog-header flex items-center justify-between gap-3">
              <p className="eyebrow">College details</p>
              <Button ref={closeButton} variant="ghost" size="sm" onClick={close}>Close</Button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">{details[open.id]}</div>
          </aside>
        </div>
      )}
    </section>
  );
}
