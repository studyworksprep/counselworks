import { cn } from "@/lib/utils";
import type { StatusTone } from "@/lib/constants/tones";
import { Icon, type IconName } from "@/components/ui/icon";
import { TONE_ICON, TONE_SURFACE } from "@/components/ui/tones";

/**
 * Where one record stands, at the top of its page: the state in large type,
 * one action, and the facts behind it. The whole panel takes the status tint,
 * or stays white with `tinted={false}` while there is nothing to report.
 */
export function SummaryPanel({
  headingId,
  icon,
  tone,
  tinted = true,
  label,
  title,
  detail,
  action,
  facts,
  children,
}: {
  headingId: string;
  icon: IconName;
  tone: StatusTone;
  tinted?: boolean;
  /** Names the figure, e.g. "Current outcome"; the panel's heading. */
  label: string;
  title: React.ReactNode;
  detail?: React.ReactNode;
  action?: React.ReactNode;
  facts: { label: string; value: React.ReactNode }[];
  children?: React.ReactNode;
}) {
  return (
    <section
      className={cn("surface space-y-5 p-5 sm:p-6", tinted && TONE_SURFACE[tone])}
      aria-labelledby={headingId}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <span
          aria-hidden="true"
          className={cn(
            "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset",
            TONE_ICON[tone]
          )}
        >
          <Icon name={icon} className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1 basis-48">
          <h2 id={headingId} className="eyebrow font-sans text-gray-600">
            {label}
          </h2>
          <p className="font-display text-2xl font-bold leading-tight text-ink-900">{title}</p>
          {detail && <p className="mt-0.5 text-sm text-gray-700">{detail}</p>}
        </div>
        {action}
      </div>
      <dl className="detail-grid grid-cols-2 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none [&>div]:bg-white [&>div]:ring-1 [&>div]:ring-inset [&>div]:ring-gray-200">
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt>{fact.label}</dt>
            <dd>{fact.value}</dd>
          </div>
        ))}
      </dl>
      {children}
    </section>
  );
}
