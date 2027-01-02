import { COLLEGE_BALANCE_CATEGORIES } from "../constants/colleges";
import { compareRanks, type DiscoveryRank } from "./rankings/rank-order";

/**
 * The big-picture list on My College List: one compact row per college,
 * with columns the student picks. Every field here is either campus
 * data or the student's own (interest, questions, order). Counselor-private
 * fields are never part of a row.
 */
export type CollegeListRow = {
  /** student_colleges.id */
  id: string;
  collegeId: string;
  name: string;
  /** A COLLEGE_BALANCE_CATEGORIES value ("unclassified" when unset). */
  category: string;
  round: string | null;
  /** The stored round code, to prefill "Start application". */
  roundValue: string | null;
  status: string;
  major: string | null;
  location: string | null;
  type: string | null;
  setting: string | null;
  undergrads: number | null;
  admitRate: number | null;
  sat: number | null;
  act: number | null;
  netPrice: number | null;
  tuitionIn: number | null;
  tuitionOut: number | null;
  gradRate: number | null;
  retention: number | null;
  earnings: number | null;
  rank: DiscoveryRank | null;
  interest: number | null;
  questions: string;
  application: { href: string; status: string } | null;
  /** The student's own order; null until they place the college. */
  position: number | null;
};

type Kind = "text" | "percent" | "usd" | "number" | "category" | "interest" | "status";

export const COLLEGE_LIST_COLUMNS = [
  { key: "category", label: "Category", kind: "category", shown: true },
  { key: "round", label: "Round", kind: "text", shown: true },
  { key: "admitRate", label: "Admit rate", kind: "percent", shown: true },
  { key: "netPrice", label: "Avg. net price", kind: "usd", shown: true },
  { key: "interest", label: "My interest", kind: "interest", shown: true },
  { key: "status", label: "Status", kind: "status", shown: true },
  { key: "location", label: "Location", kind: "text", shown: false },
  { key: "major", label: "Intended major", kind: "text", shown: false },
  { key: "type", label: "School type", kind: "text", shown: false },
  { key: "setting", label: "Setting", kind: "text", shown: false },
  { key: "undergrads", label: "Undergraduates", kind: "number", shown: false },
  { key: "sat", label: "Avg. SAT", kind: "number", shown: false },
  { key: "act", label: "Avg. ACT", kind: "number", shown: false },
  { key: "gradRate", label: "Graduation rate", kind: "percent", shown: false },
  { key: "retention", label: "Retention rate", kind: "percent", shown: false },
  { key: "earnings", label: "Median earnings (10 yr)", kind: "usd", shown: false },
  { key: "tuitionIn", label: "In-state tuition", kind: "usd", shown: false },
  { key: "tuitionOut", label: "Out-of-state tuition", kind: "usd", shown: false },
  { key: "rank", label: "U.S. News rank by category", kind: "number", shown: false },
] as const satisfies readonly { key: keyof CollegeListRow; label: string; kind: Kind; shown: boolean }[];

export type CollegeListColumn = (typeof COLLEGE_LIST_COLUMNS)[number];
export type CollegeListColumnKey = CollegeListColumn["key"];

const KEYS = new Set<string>(COLLEGE_LIST_COLUMNS.map((column) => column.key));
export const DEFAULT_COLLEGE_LIST_COLUMNS: CollegeListColumnKey[] =
  COLLEGE_LIST_COLUMNS.filter((column) => column.shown).map((column) => column.key);

/** "mine" is the student's own drag order; "name" and every column sort too. */
export type CollegeListSort = "mine" | "name" | CollegeListColumnKey;
export type CollegeListPrefs = {
  columns: CollegeListColumnKey[];
  sort: CollegeListSort;
  descending: boolean;
  grouped: boolean;
};

export const DEFAULT_COLLEGE_LIST_PREFS: CollegeListPrefs = {
  columns: DEFAULT_COLLEGE_LIST_COLUMNS, sort: "mine", descending: false, grouped: false,
};

/** Read saved view settings; anything unknown falls back to the default. */
export function parseCollegeListPrefs(raw: string | null | undefined): CollegeListPrefs {
  if (!raw) return DEFAULT_COLLEGE_LIST_PREFS;
  try {
    const saved: unknown = JSON.parse(raw);
    if (!saved || typeof saved !== "object") return DEFAULT_COLLEGE_LIST_PREFS;
    const { columns, sort, descending, grouped } = saved as Record<string, unknown>;
    const picked = Array.isArray(columns)
      ? COLLEGE_LIST_COLUMNS.map((column) => column.key).filter((key) => columns.includes(key))
      : DEFAULT_COLLEGE_LIST_COLUMNS;
    return {
      columns: picked,
      sort: sort === "name" || (typeof sort === "string" && KEYS.has(sort)) ? sort as CollegeListSort : "mine",
      descending: descending === true,
      grouped: grouped === true,
    };
  } catch {
    return DEFAULT_COLLEGE_LIST_PREFS;
  }
}

const categoryRank = new Map<string, number>(COLLEGE_BALANCE_CATEGORIES.map((c, index) => [c.value, index]));

function sortValue(row: CollegeListRow, sort: Exclude<CollegeListSort, "rank">): string | number | null {
  if (sort === "mine") return row.position;
  if (sort === "category") return categoryRank.get(row.category) ?? null;
  if (sort === "status") return row.status;
  const value = row[sort];
  return value === "" ? null : value;
}

/**
 * Sort a copy of the rows. Missing values go last in either direction, and
 * ties keep the incoming order (the counselor's), so "My order" shows placed
 * colleges first and the rest as the counselor arranged them.
 */
export function sortCollegeList(rows: readonly CollegeListRow[], sort: CollegeListSort, descending = false) {
  if (sort === "rank") return [...rows].sort((a, b) => compareRanks(a.rank, b.rank, descending));
  const flip = descending && sort !== "mine" ? -1 : 1;
  return rows.map((row, index) => ({ row, index, value: sortValue(row, sort) })).sort((a, b) => {
    if (a.value == null || b.value == null) {
      if (a.value != null) return -1;
      if (b.value != null) return 1;
      return a.index - b.index;
    }
    const order = typeof a.value === "number" && typeof b.value === "number"
      ? a.value - b.value
      : String(a.value).localeCompare(String(b.value), "en", { numeric: true, sensitivity: "base" });
    return order * flip || a.index - b.index;
  }).map(({ row }) => row);
}

/** Plain text for one cell. Category, interest and status draw their own. */
export function formatCollegeListCell(row: CollegeListRow, column: CollegeListColumn): string {
  const value = column.key === "rank" ? row.rank?.label : row[column.key];
  if (value == null || value === "") return "—";
  if (typeof value !== "number") return String(value);
  if (column.kind === "percent") return `${(value * 100).toFixed(value < 0.1 ? 1 : 0)}%`;
  if (column.kind === "usd") return `$${value.toLocaleString("en-US")}`;
  return value.toLocaleString("en-US");
}
