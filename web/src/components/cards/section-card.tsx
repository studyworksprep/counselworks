import { cn } from "@/lib/utils";
import type { IconName } from "@/components/ui/icon";
import { IconTile } from "@/components/ui/icon-tile";
import type { AreaTone } from "@/components/ui/area-tones";

/**
 * A titled white card (theme refresh): icon tile, serif title, an optional
 * count and one action on the right. The dashboards are built from these so
 * every section opens the same way.
 */
export function SectionCard({
  title,
  icon,
  tone,
  count,
  action,
  headingId,
  className,
  children,
}: {
  title: string;
  icon: IconName;
  tone?: AreaTone;
  /** Shown beside the title, e.g. how many rows are listed. */
  count?: React.ReactNode;
  action?: React.ReactNode;
  headingId?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={headingId}
      className={cn("surface p-5 sm:p-6", className)}
    >
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
        <IconTile icon={icon} tone={tone} />
        <h2 id={headingId} className="min-w-0 flex-1 basis-32 text-lg font-bold leading-snug text-ink-900">
          {title}
          {count != null && (
            <span className="ml-2 align-middle font-sans text-sm font-semibold text-gray-500">
              {count}
            </span>
          )}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/**
 * The heading row of a side panel: a small icon tile, the title and one
 * action. The compact counterpart of SectionCard's header, for the narrow
 * panels beside an essay.
 */
export function PanelHeading({
  title,
  icon,
  tone,
  id,
  action,
}: {
  title: string;
  icon: IconName;
  tone?: AreaTone;
  id?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2">
      <IconTile icon={icon} tone={tone} size="sm" />
      <h2 id={id} className="subsection-title min-w-0 flex-1 basis-28">
        {title}
      </h2>
      {action}
    </div>
  );
}

/** The one-line "nothing here" message inside a SectionCard. */
export function SectionEmpty({ children }: { children: React.ReactNode }) {
  return (
    <p className="inset text-sm text-gray-600">{children}</p>
  );
}
