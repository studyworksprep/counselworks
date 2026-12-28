"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { Icon, type IconName } from "./icon";

export interface RowAction {
  label: string;
  icon: IconName;
  onSelect: () => void;
  disabled?: boolean;
  destructive?: boolean;
}

/**
 * The "more" button at the end of a table row, with its list of actions.
 * Drawn on the page body so a scrolling table never clips it. Escape or a
 * click elsewhere closes it.
 */
export function RowActions({ label = "Row actions", actions }: { label?: string; actions: RowAction[] }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const close = useCallback((restoreFocus: boolean) => {
    setOpen(false);
    setPosition(null);
    if (restoreFocus) buttonRef.current?.focus();
  }, []);

  const place = useCallback(() => {
    if (!buttonRef.current || !listRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const { offsetWidth: width, offsetHeight: height } = listRef.current;
    const fitsBelow = rect.bottom + 4 + height <= window.innerHeight - 8;
    setPosition({
      top: fitsBelow ? rect.bottom + 4 : Math.max(8, rect.top - 4 - height),
      left: Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8)),
    });
  }, []);

  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  const placed = position !== null;
  useEffect(() => {
    if (placed) listRef.current?.querySelector<HTMLElement>("button:not(:disabled)")?.focus({ preventScroll: true });
  }, [placed]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (!listRef.current?.contains(target) && !buttonRef.current?.contains(target)) close(false);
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

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        onClick={() => (open ? close(false) : setOpen(true))}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 transition-colors hover:bg-gray-50 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
      >
        <Icon name="more" className="h-4 w-4" />
      </button>
      {open &&
        createPortal(
          <div
            ref={listRef}
            role="group"
            aria-label={label}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.stopPropagation();
                close(true);
              }
            }}
            onBlur={(event) => {
              const next = event.relatedTarget as Node | null;
              if (next && !event.currentTarget.contains(next) && next !== buttonRef.current) close(false);
            }}
            style={{ top: position?.top ?? 0, left: position?.left ?? 0, visibility: position ? "visible" : "hidden" }}
            className="surface fixed z-50 w-56 p-1 shadow-lg"
          >
            {actions.map((action) => (
              <button
                key={action.label}
                type="button"
                disabled={action.disabled}
                onClick={() => {
                  close(true);
                  action.onSelect();
                }}
                className={cn(
                  "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm outline-none disabled:opacity-60",
                  action.destructive
                    ? "text-danger-700 hover:bg-danger-50 focus-visible:bg-danger-50"
                    : "text-gray-700 hover:bg-gray-50 focus-visible:bg-gray-100"
                )}
              >
                <Icon name={action.icon} className="h-4 w-4 shrink-0" />
                {action.label}
              </button>
            ))}
          </div>,
          document.body
        )}
    </>
  );
}
