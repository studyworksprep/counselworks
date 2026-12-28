import Link from "next/link";
import { cn } from "@/lib/utils";
import { Icon, type IconName } from "@/components/ui/icon";
import { IconTile } from "@/components/ui/icon-tile";
import { areaTone, TONE_PANEL, TONE_TEXT, type AreaTone } from "@/components/ui/area-tones";

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  trend?: { value: number; label: string };
  /**
   * The area icon of where the number comes from (components/ui/icon.tsx).
   * It also picks the card's color unless `tone` is given.
   */
  icon?: IconName;
  /** Card color; defaults to the icon's area color, or plain white with no icon. */
  tone?: AreaTone;
  className?: string;
  /** Deep-link the whole card to a pre-filtered view (fix plan 8.2). */
  href?: string;
}

/**
 * A number with its label (theme refresh): a tinted card with a colored top
 * edge, led by an icon tile. A card with an `href` is one big button and
 * shows an arrow so it reads as one.
 */
export function StatCard({
  title,
  value,
  subtitle,
  trend,
  icon,
  tone,
  className,
  href,
}: StatCardProps) {
  const resolved = tone ?? (icon ? areaTone(icon) : null);
  const card = (
    <div
      className={cn(
        "flex h-full min-w-0 flex-col rounded-xl border border-t-[3px] px-3.5 pb-3.5 pt-3.5 shadow-card sm:px-5 sm:pb-4 sm:pt-4 [overflow-wrap:anywhere]",
        resolved ? TONE_PANEL[resolved] : "border-gray-200 border-t-gray-300 bg-white",
        href && "transition-shadow group-hover:shadow-lift",
        className
      )}
    >
      <div className="flex items-center gap-2 sm:gap-2.5">
        {icon && <IconTile icon={icon} tone={resolved ?? undefined} size="sm" className="bg-white/70" />}
        <p className="min-w-0 flex-1 text-sm font-semibold text-gray-700">{title}</p>
        {href && (
          <Icon
            name="next"
            className={cn(
              "hidden h-4 w-4 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:opacity-100 sm:block",
              resolved ? TONE_TEXT[resolved] : "text-gray-500"
            )}
          />
        )}
      </div>
      <p
        className={cn(
          "mt-2 font-bold leading-none tracking-tight",
          // A date or an amount of money would break mid-figure on a phone.
          String(value).length > 7 ? "text-2xl leading-none sm:text-[2rem] sm:leading-none" : "text-[2rem]",
          resolved ? TONE_TEXT[resolved] : "text-ink-900"
        )}
      >
        {value}
      </p>
      {subtitle && <p className="mt-2 text-sm text-gray-600">{subtitle}</p>}
      {trend && (
        <p
          className={cn(
            "mt-1 text-sm font-medium",
            trend.value >= 0 ? "text-success-700" : "text-danger-700"
          )}
        >
          {trend.value >= 0 ? "+" : ""}
          {trend.value} {trend.label}
        </p>
      )}
    </div>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="group block h-full min-w-0 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-500"
      >
        {card}
      </Link>
    );
  }
  return card;
}
