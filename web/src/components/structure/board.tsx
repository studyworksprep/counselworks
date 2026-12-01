import { cn } from "@/lib/utils";
import type { StatusTone } from "@/lib/constants/tones";
import { TONE_ICON } from "@/components/ui/tones";
import { Icon, type IconName } from "@/components/ui/icon";
import { ChevronRightIcon } from "@/components/icons";

/**
 * Board (design refresh): a process laid out as lanes, one per step. Each
 * lane's header reads as a step in a stepper (icon disc, name, count,
 * position) with a rule running on to a chevron on the next lane's edge,
 * and its cards sit in a tinted tray beneath, so the lanes read as one
 * process rather than a row of loosely aligned columns. A full-height rule
 * separates neighbouring lanes, however unevenly their cards fill them.
 *
 * Wide screens fit every lane; narrower ones scroll the board sideways
 * (snapping lane by lane on phones) instead of wrapping lanes into rows,
 * which broke the left-to-right order of the steps.
 */
export function Board({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        // Lanes stretch to the tallest so the rules between them run the
        // board's full height; the lanes' own padding spaces them. The
        // scroll padding keeps the page gutter when a lane snaps into place.
        "-mx-4 flex items-stretch snap-x snap-mandatory scroll-px-4 overflow-x-auto px-4 pb-3 sm:mx-0 sm:scroll-px-0 sm:px-0 lg:snap-none",
        className
      )}
    >
      {children}
    </div>
  );
}

export function BoardLane({
  id,
  title,
  icon,
  tone,
  count,
  position,
  connector = false,
  emptyLabel = "Nothing here",
  noun = ["item", "items"],
  children,
}: {
  id: string;
  title: string;
  icon: IconName;
  tone: StatusTone;
  count: number;
  /** "Step 2 of 5". */
  position?: string;
  /** Run a rule from this lane's header to a chevron on the next lane's edge. */
  connector?: boolean;
  emptyLabel?: string;
  /** Singular and plural for the count's accessible name. */
  noun?: [string, string];
  children?: React.ReactNode;
}) {
  const headingId = `lane-${id}`;
  return (
    <section
      aria-labelledby={headingId}
      className="flex w-[min(82vw,19rem)] shrink-0 snap-start flex-col gap-2.5 border-l border-gray-200 px-3 first:border-l-0 first:pl-0 last:pr-0 lg:w-auto lg:min-w-[11rem] lg:flex-1 lg:basis-0"
    >
      <header className="relative flex items-center gap-2.5 px-0.5">
        <span
          aria-hidden="true"
          className={cn(
            "flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-1 ring-inset",
            TONE_ICON[tone]
          )}
        >
          <Icon name={icon} className="h-[1.0625rem] w-[1.0625rem]" />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <h2 id={headingId} className="truncate text-sm font-semibold leading-5 text-gray-900">
              {title}
            </h2>
            <span
              className={cn(
                "rounded-full px-[7px] text-xs font-semibold leading-[18px] tabular-nums ring-1 ring-inset",
                count > 0 ? "bg-white text-gray-800 ring-gray-300" : "text-gray-500 ring-gray-200"
              )}
              aria-label={`${count} ${count === 1 ? noun[0] : noun[1]}`}
            >
              {count}
            </span>
          </div>
          {position && <p className="text-[11px] leading-4 text-gray-500">{position}</p>}
        </div>
        {connector && (
          <>
            {/* The rule crosses the lane's padding to the separator, where
                the chevron sits astride it, pointing into the next lane. */}
            <span aria-hidden="true" className="-mr-3 h-px min-w-5 flex-1 bg-gray-300" />
            <span
              aria-hidden="true"
              className="absolute -right-3 top-1/2 flex h-5 w-5 -translate-y-1/2 translate-x-1/2 items-center justify-center rounded-full bg-white text-gray-500 ring-1 ring-inset ring-gray-300"
            >
              <ChevronRightIcon className="h-3 w-3" />
            </span>
          </>
        )}
      </header>
      <div className="flex min-h-[7.5rem] flex-col gap-2 rounded-2xl bg-gray-100 p-2">
        {count === 0 ? (
          <p className="rounded-xl border border-dashed border-gray-300 px-3 py-5 text-center text-xs text-gray-500">
            {emptyLabel}
          </p>
        ) : (
          children
        )}
      </div>
    </section>
  );
}
