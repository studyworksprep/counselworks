"use client";

import Link from "next/link";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { cn, formatCalendarDate, humanizeToken } from "@/lib/utils";
import {
  AWAITING_DECISION_STAGE_VALUES,
  DECISION_LABELS,
  DECISION_TONES,
  KANBAN_SETTABLE_STAGES,
  OPEN_STAGE_VALUES,
  ROUND_SHORT_LABELS,
  STAGE_LABELS,
} from "@/lib/constants/applications";
import {
  deadlineStatus,
  describeDeadline,
  nameInitials,
  type SeasonApplication,
} from "@/lib/applications/season";
import { TONE_FILL } from "@/components/ui/tones";
import { Icon, type IconName } from "@/components/ui/icon";
import { StatusChip } from "@/components/ui/status-chip";
import { ArrowLink } from "@/components/ui/arrow-link";
import { stageIcon } from "@/components/applications/stage-icons";

/**
 * Pieces shared by the Applications board and timeline (design refresh,
 * season board): the student line, the stage-aware status line, the
 * requirements meter, and the actions menu that replaced the per-card
 * stage dropdown.
 */

export type MoveHandler = (app: SeasonApplication, stage: string) => void;

export function InitialsDisc({ name, size = "sm" }: { name: string; size?: "sm" | "md" }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full bg-primary-100 font-semibold text-primary-700",
        size === "sm" ? "h-[1.125rem] w-[1.125rem] text-[9px]" : "h-6 w-6 text-[10px]"
      )}
    >
      {nameInitials(name)}
    </span>
  );
}

export function roundShortLabel(round: string) {
  return ROUND_SHORT_LABELS[round] ?? humanizeToken(round);
}

/** Student and round, under the college name on a card. */
export function StudentLine({
  name,
  round,
  className,
}: {
  name: string;
  round: string;
  className?: string;
}) {
  return (
    <p className={cn("flex min-w-0 items-center gap-1.5 text-xs leading-4 text-gray-600", className)}>
      <InitialsDisc name={name} />
      <span className="truncate">{name}</span>
      <span aria-hidden="true" className="text-gray-500">
        ·
      </span>
      <span className="shrink-0 font-medium text-gray-700">{roundShortLabel(round)}</span>
    </p>
  );
}

function IconText({ icon, children }: { icon: IconName; children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-1.5 text-xs leading-[18px] text-gray-600">
      <Icon name={icon} className="h-3.5 w-3.5 text-gray-500" />
      <span>{children}</span>
    </p>
  );
}

/**
 * The one date that matters at the application's stage: the deadline while
 * it is open (red once past, amber within a week), the submission date
 * while the college reads it, the decision once it is in.
 */
export function StatusLine({ app, today }: { app: SeasonApplication; today: string }) {
  if (OPEN_STAGE_VALUES.has(app.stage)) {
    const status = deadlineStatus(app.deadline_at, today);
    if (!status) return <IconText icon="due">No deadline set</IconText>;
    if (status.kind === "past") {
      return (
        <StatusChip tone="problem" icon="alert" className="whitespace-normal">
          {describeDeadline(status)}
        </StatusChip>
      );
    }
    if (status.kind !== "later") {
      return (
        <StatusChip tone="attention" icon="clock" className="whitespace-normal">
          {describeDeadline(status)}
        </StatusChip>
      );
    }
    return <IconText icon="due">{describeDeadline(status)}</IconText>;
  }
  if (AWAITING_DECISION_STAGE_VALUES.has(app.stage)) {
    return app.submitted_on ? (
      <IconText icon="stageSubmitted">
        Submitted {formatCalendarDate(app.submitted_on, "MMM d")}
      </IconText>
    ) : (
      <IconText icon="stageSubmitted">Submission date not recorded</IconText>
    );
  }
  if (app.stage === "decision_received") return <DecisionLine app={app} />;
  return (
    <StatusChip tone="muted">{STAGE_LABELS[app.stage] ?? humanizeToken(app.stage)}</StatusChip>
  );
}

export function DecisionLine({ app, showDate = true }: { app: SeasonApplication; showDate?: boolean }) {
  const result = app.decision_result;
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <StatusChip tone={(result && DECISION_TONES[result]) || "neutral"}>
        {(result && DECISION_LABELS[result]) || "Result not recorded"}
      </StatusChip>
      {showDate && app.decision_at && (
        <span className="text-xs text-gray-600">{formatCalendarDate(app.decision_at, "MMM d")}</span>
      )}
    </div>
  );
}

export function ManageDecisionLink({ app, className }: { app: SeasonApplication; className?: string }) {
  return (
    <ArrowLink
      href={`/applications/${app.id}/decisions`}
      icon="stageDecision"
      className={cn("text-xs", className)}
      aria-label={`Manage decision for ${app.student_name} — ${app.college_name}`}
    >
      Manage decision
    </ArrowLink>
  );
}

/** One segment per requirement, or a single bar for very long checklists. */
function RequirementSegments({ done, total }: { done: number; total: number }) {
  const fill = done >= total ? TONE_FILL.done : TONE_FILL.active;
  const label = `${done} of ${total} requirements done`;
  if (total > 12) {
    return (
      <div role="img" aria-label={label} className="h-1 flex-1 overflow-hidden rounded-full bg-gray-200">
        <div className={cn("h-full rounded-full", fill)} style={{ width: `${(done / total) * 100}%` }} />
      </div>
    );
  }
  return (
    <div role="img" aria-label={label} className="flex flex-1 gap-0.5">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={cn("h-1 flex-1 rounded-full", i < done ? fill : "bg-gray-200")} />
      ))}
    </div>
  );
}

/** Requirements checklist progress and the next unchecked item. */
export function RequirementMeter({ app }: { app: SeasonApplication }) {
  const { checklist_done: done, checklist_total: total, checklist_next: next } = app;
  if (total === 0) {
    // Checklists are seeded when the application is first opened.
    return <p className="text-xs text-gray-500">Checklist not started</p>;
  }
  if (done >= total) {
    return (
      <p className="flex items-center gap-1.5 text-xs font-medium text-success-700">
        <Icon name="check" className="h-3.5 w-3.5" />
        All {total} requirements done
      </p>
    );
  }
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-2">
        <RequirementSegments done={done} total={total} />
        <span className="text-[11px] font-semibold tabular-nums text-gray-700">
          {done}/{total}
        </span>
      </div>
      {next && (
        <p className="mt-1.5 truncate text-xs text-gray-600" title={next}>
          Next: <span className="font-medium text-gray-800">{next}</span>
        </p>
      )}
    </div>
  );
}

const MENU_ITEM =
  "flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm text-gray-700 outline-none hover:bg-gray-50 focus-visible:bg-gray-100 focus:bg-gray-100 aria-disabled:cursor-not-allowed aria-disabled:opacity-60";

/**
 * The card's ⋯ menu: move to any stage the board may write, open the
 * decision workspace once the college has the application, or open it.
 * "Decision received" is never a move target — only Record Decision writes
 * that stage (fix plan 7.6). The menu is portalled and fixed-positioned so
 * the board's sideways scroll never clips it.
 */
export function ApplicationActionsMenu({
  app,
  disabled = false,
  onMove,
}: {
  app: SeasonApplication;
  disabled?: boolean;
  onMove: MoveHandler;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const groupId = useId();
  const label = `Actions for ${app.college_name}, ${app.student_name}`;

  const close = useCallback((restoreFocus: boolean) => {
    setOpen(false);
    setPosition(null);
    if (restoreFocus) buttonRef.current?.focus();
  }, []);

  // Place under the button — or above it when there is no room below —
  // inside the viewport. Re-placed on scroll and resize so the menu stays
  // with its button (closing on scroll lost clicks that scrolled the card
  // into view first).
  const place = useCallback(() => {
    const button = buttonRef.current;
    const menu = menuRef.current;
    if (!button || !menu) return;
    const rect = button.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = menu;
    const fitsBelow = rect.bottom + 4 + height <= window.innerHeight - 8;
    setPosition({
      top: fitsBelow ? rect.bottom + 4 : Math.max(8, rect.top - 4 - height),
      left: Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8)),
    });
  }, []);

  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  // Focus the current stage (or the first item) once the menu is visible.
  const placed = position !== null;
  useEffect(() => {
    if (!placed) return;
    const menu = menuRef.current;
    const target =
      menu?.querySelector<HTMLElement>('[aria-checked="true"]') ??
      menu?.querySelector<HTMLElement>('[role^="menuitem"]');
    target?.focus({ preventScroll: true });
  }, [placed]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      close(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, close, place]);

  function onMenuKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? []
    );
    const index = items.indexOf(document.activeElement as HTMLElement);
    const focusAt = (i: number) =>
      items[(i + items.length) % items.length]?.focus({ preventScroll: true });
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        focusAt(index + 1);
        break;
      case "ArrowUp":
        event.preventDefault();
        focusAt(index - 1);
        break;
      case "Home":
        event.preventDefault();
        focusAt(0);
        break;
      case "End":
        event.preventDefault();
        focusAt(items.length - 1);
        break;
      case "Escape":
        event.preventDefault();
        close(true);
        break;
      case "Tab":
        close(false);
        break;
    }
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => (open ? close(false) : setOpen(true))}
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border bg-white text-gray-600 transition-colors hover:bg-gray-50 hover:text-gray-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500",
          open ? "border-gray-300 bg-gray-50 text-gray-900" : "border-gray-200"
        )}
      >
        <Icon name="more" className="h-4 w-4" />
      </button>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            aria-label={label}
            onKeyDown={onMenuKeyDown}
            style={{
              top: position?.top ?? 0,
              left: position?.left ?? 0,
              visibility: position ? "visible" : "hidden",
            }}
            className="fixed z-50 w-56 rounded-xl border border-gray-200 bg-white p-1 shadow-lg"
          >
            <div role="group" aria-labelledby={groupId}>
              <p
                id={groupId}
                className="px-2.5 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wider text-gray-500"
              >
                Move to stage
              </p>
              {KANBAN_SETTABLE_STAGES.map((stage) => {
                const current = stage.value === app.stage;
                return (
                  <button
                    key={stage.value}
                    type="button"
                    role="menuitemradio"
                    aria-checked={current}
                    aria-disabled={disabled || undefined}
                    tabIndex={-1}
                    onClick={() => {
                      if (disabled) return;
                      close(true);
                      if (!current) onMove(app, stage.value);
                    }}
                    className={MENU_ITEM}
                  >
                    <Icon name={stageIcon(stage.value)} className="h-4 w-4 text-gray-500" />
                    <span className={cn("flex-1", current && "font-semibold text-gray-900")}>
                      {stage.label}
                    </span>
                    {current && <Icon name="check" className="h-4 w-4 text-primary-600" />}
                  </button>
                );
              })}
            </div>
            <div role="separator" className="my-1 border-t border-gray-100" />
            {AWAITING_DECISION_STAGE_VALUES.has(app.stage) && (
              <Link
                href={`/applications/${app.id}/decisions`}
                role="menuitem"
                tabIndex={-1}
                onClick={() => close(false)}
                className={MENU_ITEM}
              >
                <Icon name="stageDecision" className="h-4 w-4 text-gray-500" />
                Record decision
              </Link>
            )}
            <Link
              href={`/applications/${app.id}`}
              role="menuitem"
              tabIndex={-1}
              onClick={() => close(false)}
              className={MENU_ITEM}
            >
              <Icon name="applications" className="h-4 w-4 text-gray-500" />
              Open application
            </Link>
          </div>,
          document.body
        )}
    </>
  );
}
