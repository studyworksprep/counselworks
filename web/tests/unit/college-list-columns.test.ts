import { describe, expect, it } from "vitest";
import {
  COLLEGE_LIST_COLUMNS, DEFAULT_COLLEGE_LIST_PREFS, formatCollegeListCell, parseCollegeListPrefs,
  sortCollegeList, type CollegeListRow,
} from "@/lib/colleges/list-columns";
import { liberalArts, national } from "@/lib/colleges/rankings/rank-order";

const rank = {
  rank: 40, group: national, title: "National Universities", edition: "2027", tied: true,
  label: "#40 (tie) · National Universities · 2027",
};

const base: CollegeListRow = {
  id: "a", collegeId: "ca", name: "Alder College", category: "target", round: "RD", roundValue: "rd", status: "Considering",
  major: null, location: "Troy, NY", type: null, setting: null, undergrads: 5200, admitRate: 0.31, sat: 1400,
  act: null, netPrice: 24100, tuitionIn: null, tuitionOut: 52000, gradRate: 0.9, retention: null, earnings: null,
  rank, interest: 3, questions: "", application: null, position: null,
};
const rows: CollegeListRow[] = [
  base,
  { ...base, id: "b", collegeId: "cb", name: "Birch University", category: "far_reach", admitRate: 0.06, interest: null, position: 0 },
  { ...base, id: "c", collegeId: "cc", name: "Cedar State", category: "safety", admitRate: null, interest: 5, position: 1 },
  { ...base, id: "d", collegeId: "cd", name: "Dogwood College", category: "unclassified", admitRate: 0.62, interest: 1 },
];
const ids = (list: CollegeListRow[]) => list.map((row) => row.id).join("");

describe("student college list columns", () => {
  it("puts placed colleges first in the student's order and keeps the rest in the counselor's order", () => {
    expect(ids(sortCollegeList(rows, "mine"))).toBe("bcad");
    // Direction never applies to the student's own order.
    expect(ids(sortCollegeList(rows, "mine", true))).toBe("bcad");
  });

  it("sorts by any column with missing values last in both directions", () => {
    expect(ids(sortCollegeList(rows, "admitRate"))).toBe("badc");
    expect(ids(sortCollegeList(rows, "admitRate", true))).toBe("dabc");
    expect(ids(sortCollegeList(rows, "interest", true))).toBe("cadb");
    expect(ids(sortCollegeList(rows, "category"))).toBe("cabd");
    expect(ids(sortCollegeList(rows, "name", true))).toBe("dcba");
    expect(ids(rows)).toBe("abcd");
  });

  it("sorts within each rank category, keeps ties stable and leaves missing ranks last", () => {
    const ranked = [
      { ...base, id: "m", rank: null },
      { ...base, id: "l", rank: { ...rank, rank: 1, group: liberalArts } },
      base, { ...base, id: "t" },
      { ...base, id: "n", rank: { ...rank, rank: 20 } },
      { ...base, id: "p", rank: { ...rank, rank: 1, edition: "2026" } },
    ];
    expect(ids(sortCollegeList(ranked, "rank"))).toBe("natplm");
    expect(ids(sortCollegeList(ranked, "rank", true))).toBe("atnplm");
  });

  it("formats cells by kind and shows a dash for missing data", () => {
    const column = (key: string) => COLLEGE_LIST_COLUMNS.find((c) => c.key === key)!;
    expect(formatCollegeListCell(rows[0], column("admitRate"))).toBe("31%");
    expect(formatCollegeListCell(rows[1], column("admitRate"))).toBe("6.0%");
    expect(formatCollegeListCell(rows[0], column("netPrice"))).toBe("$24,100");
    expect(formatCollegeListCell(rows[0], column("undergrads"))).toBe("5,200");
    expect(formatCollegeListCell(rows[0], column("rank"))).toBe(rank.label);
    expect(formatCollegeListCell({ ...base, rank: null }, column("rank"))).toBe("—");
    expect(formatCollegeListCell(rows[0], column("act"))).toBe("—");
  });

  it("restores saved view settings and ignores anything it does not know", () => {
    expect(parseCollegeListPrefs(null)).toBe(DEFAULT_COLLEGE_LIST_PREFS);
    expect(parseCollegeListPrefs("{not json")).toBe(DEFAULT_COLLEGE_LIST_PREFS);
    expect(parseCollegeListPrefs(JSON.stringify({
      columns: ["sat", "category", "counselor_fit_rating"], sort: "interest_level", descending: "yes", grouped: true,
    }))).toEqual({ columns: ["category", "sat"], sort: "mine", descending: false, grouped: true });
    expect(parseCollegeListPrefs(JSON.stringify({ columns: [], sort: "name", descending: true })))
      .toEqual({ columns: [], sort: "name", descending: true, grouped: false });
  });

  it("offers no counselor-private field as a column", () => {
    expect(COLLEGE_LIST_COLUMNS.map((c) => c.key).join(" "))
      .not.toMatch(/fit|risk|strategy|internal|financial|notes/i);
  });
});
