import { describe, expect, it } from "vitest";
import {
  APPLICATION_STAGES,
  AWAITING_DECISION_STAGE_VALUES,
  OPEN_STAGE_VALUES,
} from "@/lib/constants/applications";
import {
  COLLAPSED_ROWS,
  LANE_CARDS,
  collapses,
  deadlineGroups,
  deadlineStatus,
  decisionGroups,
  describeDeadline,
  laneGroups,
  limitGroups,
  matchesDueFilter,
  nameInitials,
  parseApplicationView,
  relativeDeadline,
  seasonSummary,
  timelineGroups,
  type SeasonApplication,
} from "@/lib/applications/season";

const TODAY = "2026-11-30";

let seq = 0;
function app(overrides: Partial<SeasonApplication>): SeasonApplication {
  seq += 1;
  return {
    id: `app-${seq}`,
    stage: "in_progress",
    application_type: "rd",
    deadline_at: null,
    submitted_on: null,
    decision_result: null,
    decision_at: null,
    checklist_done: 0,
    checklist_total: 8,
    checklist_next: "Application form completed",
    student_id: "student-1",
    student_name: "Maya Chen",
    college_id: `college-${seq}`,
    college_name: `College ${seq}`,
    ...overrides,
  };
}

/** Deadlines are stored at UTC midnight. */
const at = (day: string) => `${day}T00:00:00+00:00`;

describe("season stage groups", () => {
  it("split the shared stage enum without overlap", () => {
    const grouped = [
      ...OPEN_STAGE_VALUES,
      ...AWAITING_DECISION_STAGE_VALUES,
      "decision_received",
      "withdrawn",
    ];
    expect(new Set(grouped).size).toBe(grouped.length);
    expect([...grouped].sort()).toEqual(APPLICATION_STAGES.map((s) => s.value).sort());
  });
});

describe("deadlineStatus", () => {
  it("compares calendar days against the firm's today, not instants", () => {
    expect(deadlineStatus(at("2026-11-29"), TODAY)).toMatchObject({ kind: "past", days: -1 });
    expect(deadlineStatus(at("2026-11-30"), TODAY)).toMatchObject({ kind: "today", days: 0 });
    expect(deadlineStatus(at("2026-12-01"), TODAY)).toMatchObject({ kind: "soon", days: 1 });
    expect(deadlineStatus(at("2026-12-07"), TODAY)).toMatchObject({ kind: "soon", days: 7 });
    expect(deadlineStatus(at("2026-12-08"), TODAY)).toMatchObject({ kind: "later", days: 8 });
    expect(deadlineStatus("2027-01-05", TODAY)).toMatchObject({ kind: "later", days: 36 });
  });

  it("has no status without a valid deadline", () => {
    expect(deadlineStatus(null, TODAY)).toBeNull();
    expect(deadlineStatus("not a date", TODAY)).toBeNull();
  });

  it("describes each kind in words", () => {
    const describe = (day: string) => describeDeadline(deadlineStatus(at(day), TODAY)!);
    expect(describe("2026-11-29")).toBe("1 day past deadline");
    expect(describe("2026-11-18")).toBe("12 days past deadline");
    expect(describe("2026-11-30")).toBe("Due today");
    expect(describe("2026-12-01")).toBe("Due tomorrow");
    expect(describe("2026-12-04")).toBe("Due in 4 days");
    expect(describe("2027-01-05")).toBe("Due Jan 5 · in 36 days");
    expect(relativeDeadline(deadlineStatus(at("2027-01-05"), TODAY)!)).toBe("in 36 days");
    expect(relativeDeadline(deadlineStatus(at("2026-12-01"), TODAY)!)).toBe("due tomorrow");
  });
});

describe("matchesDueFilter", () => {
  it("only open applications have a live deadline", () => {
    const late = at("2026-11-01");
    expect(matchesDueFilter(app({ deadline_at: late }), "overdue", TODAY)).toBe(true);
    expect(matchesDueFilter(app({ deadline_at: late, stage: "submitted" }), "overdue", TODAY)).toBe(false);
    expect(matchesDueFilter(app({ deadline_at: late, stage: "withdrawn" }), "overdue", TODAY)).toBe(false);
  });

  it("counts a deadline due today as due soon, not past deadline", () => {
    const dueToday = app({ deadline_at: at(TODAY) });
    expect(matchesDueFilter(dueToday, "overdue", TODAY)).toBe(false);
    expect(matchesDueFilter(dueToday, "soon", TODAY)).toBe(true);
  });

  it("includes the 30th day and stops after it", () => {
    expect(matchesDueFilter(app({ deadline_at: at("2026-12-30") }), "soon", TODAY)).toBe(true);
    expect(matchesDueFilter(app({ deadline_at: at("2026-12-31") }), "soon", TODAY)).toBe(false);
    expect(matchesDueFilter(app({ deadline_at: null }), "soon", TODAY)).toBe(false);
  });

  it("ignores missing or unknown filter values", () => {
    expect(matchesDueFilter(app({ stage: "submitted" }), null, TODAY)).toBe(true);
    expect(matchesDueFilter(app({ stage: "submitted" }), "someday", TODAY)).toBe(true);
  });
});

describe("seasonSummary", () => {
  it("counts the active season and leaves withdrawn applications out", () => {
    const apps = [
      app({ stage: "not_started", deadline_at: at("2027-01-01"), student_id: "a" }),
      app({ stage: "in_progress", deadline_at: at("2026-11-01"), student_id: "a" }),
      app({ stage: "in_progress", deadline_at: at("2026-12-02"), student_id: "b" }),
      app({ stage: "submitted", student_id: "b" }),
      app({ stage: "under_review", student_id: "c" }),
      app({ stage: "decision_received", decision_result: "accepted", student_id: "c" }),
      app({ stage: "withdrawn", deadline_at: at("2026-11-01"), student_id: "d" }),
    ];
    const summary = seasonSummary(apps, TODAY);
    expect(summary).toMatchObject({
      active: 6,
      students: 3,
      toSubmit: 3,
      awaiting: 2,
      decided: 1,
      withdrawn: 1,
    });
    expect(summary.pastDeadline.map((a) => a.id)).toEqual([apps[1].id]);
    expect(summary.dueSoon.map((a) => a.id)).toEqual([apps[2].id]);
  });
});

describe("timelineGroups", () => {
  it("orders open work by deadline, then waiting, then decisions", () => {
    const apps = [
      app({ deadline_at: at("2027-01-15") }),
      app({ deadline_at: at("2026-12-03") }),
      app({ deadline_at: at("2026-11-20") }),
      app({ deadline_at: at("2027-01-01") }),
      app({ deadline_at: at("2026-12-15") }),
      app({ deadline_at: null, stage: "not_started" }),
      app({ stage: "submitted", submitted_on: "2026-10-20" }),
      app({ stage: "under_review", submitted_on: "2026-11-02" }),
      app({ stage: "submitted", submitted_on: null }),
      app({ stage: "decision_received", decision_result: "accepted", decision_at: at("2026-10-30") }),
      app({ stage: "decision_received", decision_result: "deferred", decision_at: at("2026-11-24") }),
      app({ stage: "withdrawn", deadline_at: at("2026-12-01") }),
    ];
    const groups = timelineGroups(apps, TODAY);
    expect(groups.map((g) => [g.id, g.title])).toEqual([
      ["past", "Past deadline"],
      ["week", "Due this week"],
      ["month-2026-12", "Due in December"],
      ["month-2027-01", "Due in January 2027"],
      ["undated", "No deadline set"],
      ["waiting", "Waiting on colleges"],
      ["decided", "Decisions"],
    ]);
    const ids = (id: string) => groups.find((g) => g.id === id)!.apps.map((a) => a.id);
    expect(ids("past")).toEqual([apps[2].id]);
    expect(ids("week")).toEqual([apps[1].id]);
    expect(ids("month-2027-01")).toEqual([apps[3].id, apps[0].id]);
    expect(ids("waiting")).toEqual([apps[7].id, apps[6].id, apps[8].id]);
    expect(ids("decided")).toEqual([apps[10].id, apps[9].id]);
    expect(groups.find((g) => g.id === "week")!.description).toBe("Nov 30 – Dec 6");
    expect(groups.flatMap((g) => g.apps).some((a) => a.stage === "withdrawn")).toBe(false);
  });

  it("leaves out empty groups", () => {
    expect(timelineGroups([app({ stage: "submitted" })], TODAY).map((g) => g.id)).toEqual([
      "waiting",
    ]);
    expect(timelineGroups([], TODAY)).toEqual([]);
  });
});

describe("decisionGroups", () => {
  it("groups by result in enum order, newest first, keeping unrecorded rows", () => {
    const apps = [
      app({ stage: "decision_received", decision_result: "deferred", decision_at: at("2026-11-24") }),
      app({ stage: "decision_received", decision_result: "accepted", decision_at: at("2026-10-01") }),
      app({ stage: "decision_received", decision_result: "accepted", decision_at: at("2026-11-01") }),
      app({ stage: "decision_received", decision_result: null }),
      app({ stage: "submitted", decision_result: "accepted" }),
    ];
    const groups = decisionGroups(apps);
    expect(groups.map((g) => g.label)).toEqual(["Accepted", "Deferred", "Result not recorded"]);
    expect(groups[0].apps.map((a) => a.id)).toEqual([apps[2].id, apps[1].id]);
  });
});

describe("deadlineGroups", () => {
  it("gives each group a short lane label and a full timeline title", () => {
    const groups = deadlineGroups(
      [
        app({ deadline_at: at("2027-01-15") }),
        app({ deadline_at: at("2026-11-02") }),
        app({ deadline_at: at("2026-12-02") }),
        app({ deadline_at: at("2026-12-20") }),
        app({ deadline_at: null }),
      ],
      TODAY
    );
    expect(groups.map((g) => [g.label, g.title])).toEqual([
      ["Past deadline", "Past deadline"],
      ["This week", "Due this week"],
      ["December", "Due in December"],
      ["January 2027", "Due in January 2027"],
      ["No deadline", "No deadline set"],
    ]);
  });
});

describe("board lanes", () => {
  it("group open lanes by deadline, decisions by result, and waiting lanes as one list", () => {
    const notStarted = [
      app({ stage: "not_started", deadline_at: at("2027-01-01") }),
      app({ stage: "not_started", deadline_at: at("2026-11-01") }),
    ];
    expect(laneGroups("not_started", notStarted, TODAY).map((g) => [g.id, g.label])).toEqual([
      ["past", "Past deadline"],
      ["month-2027-01", "January 2027"],
    ]);

    const decided = [
      app({ stage: "decision_received", decision_result: "rejected" }),
      app({ stage: "decision_received", decision_result: "accepted" }),
    ];
    expect(laneGroups("decision_received", decided, TODAY).map((g) => g.label)).toEqual([
      "Accepted",
      "Denied",
    ]);

    const submitted = [app({ stage: "submitted" }), app({ stage: "submitted" })];
    expect(laneGroups("submitted", submitted, TODAY)).toEqual([
      { id: "submitted", label: null, apps: submitted },
    ]);
    expect(laneGroups("submitted", [], TODAY)).toEqual([]);
  });

  it("fill the card limit across groups in order and count what each holds back", () => {
    const groups = [
      { id: "a", label: "A", apps: [app({}), app({}), app({})] },
      { id: "b", label: "B", apps: [app({}), app({})] },
      { id: "c", label: "C", apps: [app({})] },
    ];
    const limited = limitGroups(groups, 4);
    expect(limited.map((g) => [g.id, g.shown.length, g.hidden])).toEqual([
      ["a", 3, 0],
      ["b", 1, 1],
      ["c", 0, 1],
    ]);
    expect(limitGroups(groups, 6).every((g) => g.hidden === 0)).toBe(true);
  });

  it("collapse a lane past its card limit", () => {
    expect(collapses(LANE_CARDS + 2, LANE_CARDS)).toBe(false);
    expect(collapses(LANE_CARDS + 3, LANE_CARDS)).toBe(true);
  });
});

describe("small helpers", () => {
  it("takes first and last initials", () => {
    expect(nameInitials("Maya Chen")).toBe("MC");
    expect(nameInitials("Mary Ann Smith")).toBe("MS");
    expect(nameInitials("Prince")).toBe("P");
    expect(nameInitials("  ")).toBe("?");
  });

  it("collapses long lists only when it hides more than two rows", () => {
    expect(collapses(COLLAPSED_ROWS + 2)).toBe(false);
    expect(collapses(COLLAPSED_ROWS + 3)).toBe(true);
  });

  it("defaults the view to the board", () => {
    expect(parseApplicationView("timeline")).toBe("timeline");
    expect(parseApplicationView("board")).toBe("board");
    expect(parseApplicationView(null)).toBe("board");
    expect(parseApplicationView("grid")).toBe("board");
  });
});
