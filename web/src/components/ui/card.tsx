import { cn } from "@/lib/utils";
import type { IconName } from "@/components/ui/icon";
import { IconTile } from "@/components/ui/icon-tile";
import type { AreaTone } from "@/components/ui/area-tones";

interface CardProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * The white card. Its corner class is also how
 * tests/e2e/student-interview.spec.ts finds a card (`div.rounded-xl`), so
 * change the radius and that selector together.
 */
export function Card({ children, className }: CardProps) {
  return (
    <div
      className={cn(
        "rounded-xl border border-gray-200 bg-white shadow-card",
        className
      )}
    >
      {children}
    </div>
  );
}

interface CardHeaderProps extends CardProps {
  /**
   * Leads the header with the area's icon tile, in the area's color (see
   * area-tones.ts). The header's own content (a title, or a title with
   * actions) fills the rest of the row.
   */
  icon?: IconName;
  /** Overrides the color the icon would get from its area. */
  tone?: AreaTone;
}

export function CardHeader({ children, className, icon, tone }: CardHeaderProps) {
  if (icon) {
    return (
      <div className={cn("card-head", className)}>
        <IconTile icon={icon} tone={tone} size="sm" />
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    );
  }
  return (
    <div className={cn("px-6 pb-1 pt-5 text-ink-900", className)}>
      {children}
    </div>
  );
}

export function CardContent({ children, className }: CardProps) {
  return <div className={cn("px-6 py-4", className)}>{children}</div>;
}

export function CardFooter({ children, className }: CardProps) {
  return (
    <div
      className={cn("border-t border-gray-200 px-6 py-4", className)}
    >
      {children}
    </div>
  );
}
