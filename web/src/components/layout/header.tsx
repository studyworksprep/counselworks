"use client";

import { UserButton } from "@clerk/nextjs";
import { usePathname } from "next/navigation";
import { NotificationBell } from "./notification-bell";
import { areaForPath } from "./nav-config";
import { areaTone, TONE_TEXT } from "@/components/ui/area-tones";
import { IconTile } from "@/components/ui/icon-tile";
import { cn } from "@/lib/utils";
import type { IconName } from "@/components/ui/icon";

interface HeaderProps {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  /**
   * The area icon beside the title. Defaults to the icon of the sidebar
   * area the page sits in (nav-config.ts), so the glyph a person clicked
   * titles the page they land on; pass a name to override, or false for
   * none.
   */
  icon?: IconName | false;
}

export function Header({ title, description, actions, icon }: HeaderProps) {
  const pathname = usePathname();
  const area = areaForPath(pathname);
  const areaIcon = icon === false ? null : (icon ?? area?.icon ?? null);
  // The eyebrow names the sidebar section the page sits in, in the area's
  // color, so a person always knows which part of the product they are in.
  const eyebrow = area ? (area.group ?? "Overview") : null;
  return (
    <header className="px-4 pt-5 sm:px-8 sm:pt-7">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 max-w-full items-center gap-4 [overflow-wrap:anywhere]">
          {areaIcon && <IconTile icon={areaIcon} size="lg" className="hidden sm:inline-flex" />}
          <div className="min-w-0">
            {eyebrow && (
              <p
                className={cn(
                  "text-[11px] font-bold uppercase tracking-[0.08em]",
                  TONE_TEXT[areaTone(areaIcon ?? area?.icon)]
                )}
              >
                {eyebrow}
              </p>
            )}
            <h1 className="text-[1.75rem] font-bold leading-tight text-ink-900 sm:text-[2rem]">
              {title}
            </h1>
            {description && (
              <p className="mt-0.5 text-sm text-gray-600">{description}</p>
            )}
          </div>
        </div>
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-3">
          {actions}
          <NotificationBell />
          <UserButton />
        </div>
      </div>
    </header>
  );
}
