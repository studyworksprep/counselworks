import { cn } from "@/lib/utils";
import type { IconName } from "@/components/ui/icon";
import { IconTile } from "@/components/ui/icon-tile";
import { LinkButton } from "@/components/ui/link-button";
import { areaTone, TONE_PANEL, type AreaTone } from "@/components/ui/area-tones";

/**
 * A tinted call-to-action strip (theme refresh): icon tile, a title, one
 * line of why, and a single button. Used where a dashboard points at a
 * workspace the person should open next.
 */
export function FeatureBanner({
  icon,
  tone,
  title,
  description,
  href,
  action,
  className,
}: {
  icon: IconName;
  tone?: AreaTone;
  title: string;
  description: string;
  href: string;
  /** The button label. */
  action: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl border border-t-[3px] px-5 py-4 shadow-card",
        TONE_PANEL[tone ?? areaTone(icon)],
        className
      )}
    >
      <IconTile icon={icon} tone={tone} size="lg" className="bg-white/70" />
      <div className="min-w-0 flex-1 basis-56">
        <p className="font-display text-lg font-bold text-ink-900">{title}</p>
        <p className="text-sm text-gray-700">{description}</p>
      </div>
      <LinkButton href={href} variant="outline" icon={icon} trailingIcon="next">
        {action}
      </LinkButton>
    </div>
  );
}
