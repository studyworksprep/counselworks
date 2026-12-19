import { cn } from "@/lib/utils";

/**
 * Word count against its limit: the shared `meter` bar, primary while
 * within the limit and red past it. Decorative; callers print the count
 * beside it. Used by the staff essay list, the student's essay list and
 * the family's shared-essay page.
 */
export function WordMeter({
  count,
  limit,
  className,
}: {
  count: number;
  limit: number;
  className?: string;
}) {
  const over = count > limit;
  const done = !over && count >= limit * 0.9;
  return (
    <span aria-hidden="true" className={cn("meter", className)}>
      <span
        className={over ? "bg-danger-500" : done ? "bg-success-600" : "bg-primary-600"}
        style={{ width: `${Math.min(100, Math.round((count / limit) * 100))}%` }}
      />
    </span>
  );
}
