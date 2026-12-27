import { formatCalendarDate } from "@/lib/utils";

/** A date as a calendar page. The date is also written out beside it. */
export function DateTile({ date, tone }: { date: string; tone?: "warning" | "danger" }) {
  return (
    <span className="date-tile" data-tone={tone} aria-hidden="true">
      <span>{formatCalendarDate(date, "MMM")}</span>
      <span>{formatCalendarDate(date, "d")}</span>
    </span>
  );
}
