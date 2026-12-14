import Link from "next/link";
import { cn } from "@/lib/utils";
import { Icon, type IconName } from "@/components/ui/icon";
import { IconTile } from "@/components/ui/icon-tile";
import { areaTone, TONE_PANEL, TONE_TEXT } from "@/components/ui/area-tones";

export interface Shortcut {
  href: string;
  label: string;
  /** The destination's area icon; it also picks the tile's color. */
  icon: IconName;
  /** A count shown large on the tile, e.g. open tasks. */
  count?: number;
}

/**
 * Shortcut tiles (theme refresh): a row of big, colored buttons to a
 * dashboard's most used destinations. Replaces rows of small outlined
 * links, so the main jumps are thumb-sized on a phone.
 */
export function ShortcutTiles({
  label,
  shortcuts,
  className,
}: {
  label: string;
  shortcuts: Shortcut[];
  className?: string;
}) {
  return (
    <nav aria-label={label} className={className}>
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {shortcuts.map((s) => {
          const tone = areaTone(s.icon);
          return (
            <li key={s.href + s.label}>
              <Link
                href={s.href}
                className={cn(
                  "group flex h-full items-center gap-3 rounded-2xl border border-t-[3px] px-4 py-3 shadow-card transition-shadow hover:shadow-lift",
                  TONE_PANEL[tone]
                )}
              >
                <IconTile icon={s.icon} className="bg-white/70" />
                <span className="min-w-0 flex-1 text-sm font-semibold text-ink-900">
                  {s.label}
                </span>
                {s.count != null && (
                  <span className={cn("text-xl font-bold leading-none", TONE_TEXT[tone])}>
                    {s.count}
                  </span>
                )}
                <Icon
                  name="next"
                  className={cn(
                    "hidden h-4 w-4 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:opacity-100 sm:block",
                    TONE_TEXT[tone]
                  )}
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
