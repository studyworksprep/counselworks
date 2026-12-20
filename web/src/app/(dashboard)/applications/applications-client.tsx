"use client";

import { usePathname, useRouter } from "next/navigation";
import { useRef, useTransition } from "react";
import { cn, humanizeToken } from "@/lib/utils";
import {
  APPLICATION_ROUNDS,
  APPLICATION_STAGES,
  STAGE_LABELS,
} from "@/lib/constants/applications";
import {
  APPLICATION_VIEWS,
  DUE_FILTERS,
  matchesDueFilter,
  parseApplicationView,
  seasonSummary,
  type ApplicationView,
  type SeasonApplication,
} from "@/lib/applications/season";
import { useDebouncedFilter } from "@/lib/hooks/use-debounced-filter";
import { updateApplicationStage } from "@/lib/actions/applications";
import { PageShell } from "@/components/layout/page-shell";
import { EmbeddedShell } from "@/components/layout/embedded-shell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { useToast } from "@/components/ui/toast";
import { SeasonOverview } from "@/components/applications/season-overview";
import { SeasonBoard, StageGrid, WithdrawnStrip } from "@/components/applications/season-board";
import { SeasonTimeline } from "@/components/applications/season-timeline";

/** Filters the server applies; the rest (stage, due, view) apply here. */
const SERVER_FILTERS = ["search", "student_id", "round"] as const;
const CLIENT_FILTERS = ["stage", "due"] as const;

/** The student workspace adds the readiness list in front of the two season views. */
type ClientView = ApplicationView | "list";
const LIST_VIEW = { value: "list", label: "List" } as const;

function ViewToggle({
  view,
  options,
  onChange,
}: {
  view: ClientView;
  options: readonly { value: ClientView; label: string }[];
  onChange: (view: ClientView) => void;
}) {
  return (
    <div
      role="group"
      aria-label="View"
      className="inline-flex shrink-0 rounded-xl bg-gray-100 p-[3px] ring-1 ring-inset ring-gray-200"
    >
      {options.map((option) => {
        const active = option.value === view;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] leading-[18px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500",
              active
                ? "bg-white font-semibold text-gray-900 shadow-sm"
                : "font-medium text-gray-600 hover:text-gray-900"
            )}
          >
            <Icon
              name={option.value === "board" ? "viewBoard" : option.value === "list" ? "tasks" : "viewTimeline"}
              className="h-4 w-4"
            />
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function ApplicationsClient({
  applications,
  students,
  today,
  embed,
  readiness,
}: {
  /** Every application matching the server filters; stage and deadline apply here. */
  applications: SeasonApplication[];
  students: { id: string; name: string }[];
  /** The firm's calendar date (YYYY-MM-DD) that deadlines compare against. */
  today: string;
  /**
   * Inside the student workspace (fix plan 13.0): filters push to the
   * student's own route, the student filter is fixed and hidden, and the
   * workspace layout provides the header.
   */
  embed?: { studentId: string; basePath: string };
  /**
   * The student's applications as one list with checklist, writing and
   * tasks per college (what the Readiness tab used to show), rendered by
   * the server page. When given it is the default view; Board and Timeline
   * stay one click away.
   */
  readiness?: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();
  const searchRef = useRef<HTMLInputElement>(null);
  const { searchParams, setParam, setSearchParamDebounced, setParams } =
    useDebouncedFilter(embed?.basePath ?? "/applications");
  const Shell = embed ? EmbeddedShell : PageShell;
  const [isPending, startTransition] = useTransition();

  const viewParam = searchParams.get("view");
  const view: ClientView = readiness && viewParam !== "board" && viewParam !== "timeline"
    ? "list" : parseApplicationView(viewParam);
  const viewOptions = readiness ? [LIST_VIEW, ...APPLICATION_VIEWS] : APPLICATION_VIEWS;
  const defaultView: ClientView = readiness ? "list" : "board";
  const toggle = (
    <ViewToggle view={view} options={viewOptions}
      onChange={(next) => setLocalParam("view", next === defaultView ? "" : next)} />
  );
  const stageFilter = searchParams.get("stage") || null;
  const due = searchParams.get("due") || null;
  const visible = applications.filter(
    (a) => (!stageFilter || a.stage === stageFilter) && matchesDueFilter(a, due, today)
  );
  const inSeason = visible.filter((a) => a.stage !== "withdrawn");
  const withdrawn = visible.filter((a) => a.stage === "withdrawn");
  const summary = seasonSummary(applications, today);
  const serverFiltered = SERVER_FILTERS.some((key) => searchParams.get(key));
  const filtered = serverFiltered || CLIENT_FILTERS.some((key) => searchParams.get(key));
  const newApplicationHref = embed
    ? `/applications/new?student_id=${embed.studentId}`
    : "/applications/new";

  /**
   * View, stage, and deadline work on the rows already loaded, so they only
   * update the URL (history.pushState keeps useSearchParams in sync) — no
   * server round trip, and the choice survives reloads and shared links.
   */
  function setLocalParam(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) params.set(key, value);
    else params.delete(key);
    const query = params.toString();
    window.history.pushState(null, "", query ? `${pathname}?${query}` : pathname);
  }

  function clearFilters() {
    if (searchRef.current) searchRef.current.value = "";
    setParams({ search: "", student_id: "", round: "", stage: "", due: "", page: "" });
  }

  function handleMove(app: SeasonApplication, stage: string) {
    startTransition(async () => {
      const result = await updateApplicationStage(app.id, stage);
      if ("error" in result && result.error) {
        toast(result.error, "error");
        return;
      }
      toast(`${app.college_name} moved to ${STAGE_LABELS[stage] ?? humanizeToken(stage)}`);
      router.refresh();
    });
  }

  const viewProps = { today, pending: isPending, onMove: handleMove };

  return (
    <Shell
      title="Applications"
      description="Track application progress across all students"
      actions={
        <Button icon="add" onClick={() => router.push(newApplicationHref)}>
          Add Application
        </Button>
      }
    >
      {applications.length === 0 && !serverFiltered ? (
        <Card>
          <EmptyState
            icon={<Icon name="applications" className="h-6 w-6" />}
            title="No applications yet"
            description="Applications will appear here once you add them for students."
            actionLabel="Add Application"
            onAction={() => router.push(newApplicationHref)}
          />
        </Card>
      ) : view === "list" ? (
        <div className="space-y-5">
          <div className="flex justify-end">{toggle}</div>
          {readiness}
        </div>
      ) : (
        <div className="space-y-5">
          <SeasonOverview
            summary={summary}
            today={today}
            showStudents={!embed}
            due={due}
            onDueChange={(value) => setLocalParam("due", value)}
          />

          <div className="flex flex-wrap items-center gap-3">
            <Input
              ref={searchRef}
              type="search"
              placeholder="Search by student or college..."
              aria-label="Search by student or college"
              defaultValue={searchParams.get("search") ?? ""}
              onChange={(e) => setSearchParamDebounced("search", e.target.value)}
              className="sm:max-w-xs"
            />
            {!embed && (
              <Select
                aria-label="Filter by student"
                placeholder="All students"
                value={searchParams.get("student_id") ?? ""}
                onChange={(e) => setParam("student_id", e.target.value)}
                options={students.map((s) => ({ value: s.id, label: s.name }))}
                className="w-full sm:w-44"
              />
            )}
            <Select
              aria-label="Filter by stage"
              placeholder="All stages"
              value={stageFilter ?? ""}
              onChange={(e) => setLocalParam("stage", e.target.value)}
              options={APPLICATION_STAGES.map((s) => ({ value: s.value, label: s.label }))}
              className="w-full sm:w-40"
            />
            <Select
              aria-label="Filter by application round"
              placeholder="All rounds"
              value={searchParams.get("round") ?? ""}
              onChange={(e) => setParam("round", e.target.value)}
              options={APPLICATION_ROUNDS.map((r) => ({ value: r.value, label: r.label }))}
              className="w-full sm:w-44"
            />
            <Select
              aria-label="Filter by deadline"
              placeholder="Any deadline"
              value={due ?? ""}
              onChange={(e) => setLocalParam("due", e.target.value)}
              options={DUE_FILTERS.map((d) => ({ value: d.value, label: d.label }))}
              className="w-full sm:w-48"
            />
            <span className="flex items-center gap-1 text-sm text-gray-600" role="status">
              {visible.length} application{visible.length !== 1 && "s"}
              {filtered && (
                <Button
                  size="sm"
                  variant="ghost"
                  icon="close"
                  className="px-2 py-1"
                  type="button"
                  onClick={clearFilters}
                >
                  Clear filters
                </Button>
              )}
            </span>
            <div className="w-full sm:ml-auto sm:w-auto">
              {toggle}
            </div>
          </div>

          {visible.length === 0 ? (
            <p className="inset py-6 text-center text-sm text-gray-700">
              No applications match these filters.
            </p>
          ) : view === "timeline" ? (
            <>
              <SeasonTimeline apps={inSeason} {...viewProps} />
              <WithdrawnStrip apps={withdrawn} {...viewProps} />
            </>
          ) : stageFilter ? (
            <StageGrid stage={stageFilter} apps={visible} {...viewProps} />
          ) : (
            <>
              <SeasonBoard apps={inSeason} {...viewProps} />
              <WithdrawnStrip apps={withdrawn} {...viewProps} />
            </>
          )}
        </div>
      )}
    </Shell>
  );
}
