"use client";

import { usePathname } from "next/navigation";
import { WorkspaceTabs } from "@/components/structure/workspace-tabs";

const TABS = [
  { key: "lists", label: "Student lists", href: "/college-planning", icon: "colleges" },
  { key: "discover", label: "Discover", href: "/college-planning/discover", icon: "search" },
  { key: "recommend", label: "Recommendations", href: "/college-planning/recommend", icon: "ai" },
  { key: "sync", label: "Data sync", href: "/college-planning/sync", icon: "refresh" },
] as const;

/**
 * The one sub-navigation for College Planning (theme refresh, Dec 2026).
 * The four views used to reach each other through header buttons and
 * "Back to Planning" links; they are now sibling tabs with the current one
 * marked. Compare is reached from Discover, so it keeps Discover current.
 */
export function CollegePlanningTabs({ className }: { className?: string }) {
  const pathname = usePathname();
  const current = pathname.startsWith("/college-planning/discover") ||
    pathname.startsWith("/college-planning/compare")
    ? "discover"
    : pathname.startsWith("/college-planning/recommend")
      ? "recommend"
      : pathname.startsWith("/college-planning/sync")
        ? "sync"
        : "lists";
  return (
    <WorkspaceTabs
      label="College planning views"
      tabs={[...TABS]}
      current={current}
      className={className ?? "mb-6"}
    />
  );
}
