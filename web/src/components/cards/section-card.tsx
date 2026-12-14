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
      className={cn("rounded-2xl border border-gray-200 bg-white p-5 shadow-card sm:p-6", className)}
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

/** The one-line "nothing here" message inside a SectionCard. */
export function SectionEmpty({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-xl bg-canvas px-4 py-3 text-sm text-gray-600">{children}</p>
  );
}
