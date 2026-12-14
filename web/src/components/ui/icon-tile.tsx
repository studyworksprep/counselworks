import { cn } from "@/lib/utils";
import { Icon, type IconName } from "./icon";
import { areaTone, TONE_TILE, type AreaTone } from "./area-tones";

const SIZES = {
  sm: { box: "h-7 w-7 rounded-lg", icon: "h-4 w-4" },
  md: { box: "h-9 w-9 rounded-[10px]", icon: "h-5 w-5" },
  lg: { box: "h-12 w-12 rounded-xl", icon: "h-6 w-6" },
} as const;

/**
 * An icon in a tinted rounded square (theme refresh). The color defaults to
 * the icon's area color (area-tones.ts), so a tile for Essays is rose
 * wherever it appears; pass `tone` for status tiles.
 */
export function IconTile({
  icon,
  tone,
  size = "md",
  className,
}: {
  icon: IconName;
  tone?: AreaTone;
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const s = SIZES[size];
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center ring-1 ring-inset",
        s.box,
        TONE_TILE[tone ?? areaTone(icon)],
        className
      )}
    >
      <Icon name={icon} className={s.icon} />
    </span>
  );
}
