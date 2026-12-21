import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { IconTile } from "@/components/ui/icon-tile";
import {
  ESSAY_PATH,
  ESSAY_STATUS_AREA_TONES,
  ESSAY_STATUS_BADGES,
  ESSAY_STATUS_LABELS,
  ESSAY_STATUS_PORTAL_LABELS,
} from "@/lib/constants/essays";

/**
 * Where an essay is on its way from draft to final: one segment per step,
 * filled through the current one. A requested revision sits on the review
 * step in the warning color, because the essay has come back from review.
 */
export function EssayStageTrack({
  status,
  portal = false,
  className,
}: {
  status: string;
  /** Students and parents read the portal wording of each step. */
  portal?: boolean;
  className?: string;
}) {
  const revising = status === "revision_requested";
  const index = ESSAY_PATH.findIndex(
    (s) => s.value === (revising ? "in_review" : status)
  );
  const labels = portal ? ESSAY_STATUS_PORTAL_LABELS : ESSAY_STATUS_LABELS;
  const label = labels[status] ?? status;
  const done = status === "approved" || status === "final";
  return (
    <div className={cn("min-w-0", className)}>
      <div
        role="img"
        aria-label={
          index >= 0
            ? `Step ${index + 1} of ${ESSAY_PATH.length}: ${label}`
            : label
        }
        className="grid grid-cols-4 gap-1"
      >
        {ESSAY_PATH.map((step, i) => (
          <span
            key={step.value}
            className={cn(
              "h-1.5 rounded-full",
              i > index
                ? "bg-gray-200"
                : done
                  ? "bg-success-600"
                  : revising && i === index
                    ? "bg-warning-500"
                    : "bg-primary-600"
            )}
          />
        ))}
      </div>
      <div
        aria-hidden="true"
        className="mt-1.5 hidden grid-cols-4 gap-1 text-[11px] leading-4 text-gray-600 sm:grid"
      >
        {ESSAY_PATH.map((step, i) => (
          <span
            key={step.value}
            className={cn("truncate", i === index && "font-semibold text-ink-900")}
          >
            {step.value === "in_review" ? "Review" : step.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * The top of an essay's writing card, the same for the student, the
 * counselor and a parent: the essay tile in the status color, the status,
 * the limits, and the stage track.
 */
export function EssayStatusHeader({
  status,
  portal = false,
  meta,
  children,
}: {
  status: string;
  portal?: boolean;
  /** Limits, version and the like, beside the status. */
  meta?: React.ReactNode;
  /** The prompt and its source, under the status row. */
  children?: React.ReactNode;
}) {
  const labels = portal ? ESSAY_STATUS_PORTAL_LABELS : ESSAY_STATUS_LABELS;
  return (
    <div className="border-b border-gray-200 px-5 py-4 sm:px-6">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-3">
        <IconTile icon="essays" tone={ESSAY_STATUS_AREA_TONES[status]} />
        <div className="flex min-w-0 flex-1 basis-40 flex-wrap items-center gap-x-3 gap-y-1">
          <Badge variant={ESSAY_STATUS_BADGES[status] ?? "default"}>
            {labels[status] ?? status}
          </Badge>
          {meta && <span className="text-xs text-gray-600">{meta}</span>}
        </div>
        <EssayStageTrack
          status={status}
          portal={portal}
          className="w-full sm:w-60"
        />
      </div>
      {children}
    </div>
  );
}
