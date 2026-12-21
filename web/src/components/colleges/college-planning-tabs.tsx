"use client";

import { usePathname } from "next/navigation";
import { WorkspaceTabs } from "@/components/structure/workspace-tabs";

const TABS = [
  { key: "lists", label: "Student lists", href: "/college-planning", icon: "colleges" },
  { key: "discover", label: "Discover", href: "/college-planning/discover", icon: "search" },
  { key: "recommend", label: "Recommendations", href: "/college-planning/recommend", icon: "ai" },
  { key: "sources", label: "Sources", href: "/college-planning/sources", icon: "catalog" },
  { key: "sync", label: "Data sync", href: "/college-planning/sync", icon: "refresh" },
] as const;

/** Compare is reached from Discover, so it keeps Discover current. */
export function CollegePlanningTabs({ className }: { className?: string }) {
  const pathname = usePathname();
  const current = pathname.startsWith("/college-planning/compare")
    ? "discover"
    : TABS.find((tab) => tab.key !== "lists" && pathname.startsWith(tab.href))?.key ?? "lists";
  return (
    <WorkspaceTabs
      label="College planning views"
      tabs={[...TABS]}
      current={current}
      className={className ?? "mb-6"}
    />
  );
}
