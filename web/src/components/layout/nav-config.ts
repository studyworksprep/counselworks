import type { Permission } from "@/modules/permissions/types";
import type { IconName } from "@/components/ui/icon";

export interface NavItem {
  name: string;
  href: string;
  icon: IconName;
  permission?: Permission;
}

export interface NavGroup {
  label: string | null;
  items: NavItem[];
}

export type ShellVariant = "staff" | "student" | "family";

/**
 * One config-driven navigation per shell (fix plan 9.6). The staff nav is
 * grouped (Clients / Admissions / Operations / Admin) so 14 flat items
 * become scannable.
 *
 * Each item names its area icon (components/ui/icon.tsx). The page header
 * looks the current path up here (areaIconForPath), so the icon a person
 * clicked in the sidebar is the icon that titles the page they land on.
 * Every destination has its own glyph: no two items share one.
 */
export const NAV: Record<ShellVariant, NavGroup[]> = {
  staff: [
    {
      label: null,
      items: [{ name: "Dashboard", href: "/dashboard", icon: "dashboard" }],
    },
    {
      label: "Clients",
      items: [
        { name: "Students", href: "/students", icon: "students", permission: "view_student" },
        { name: "Families", href: "/families", icon: "families", permission: "view_family" },
        // Prospects: offers sent before a family record exists. Same gate as
        // the pages themselves (proposalAccessAllowed → manage_clients).
        { name: "Proposals", href: "/proposals", icon: "proposals", permission: "manage_clients" },
      ],
    },
    {
      label: "Admissions",
      items: [
        { name: "Counselor caseload", href: "/caseload", icon: "caseload", permission: "view_student" },
        { name: "College Planning", href: "/college-planning", icon: "colleges" },
        { name: "Applications", href: "/applications", icon: "applications" },
        { name: "Essays", href: "/essays", icon: "essays" },
        { name: "Workflows", href: "/workflows", icon: "workflows", permission: "view_student" },
      ],
    },
    {
      label: "Operations",
      items: [
        { name: "Tasks", href: "/tasks", icon: "tasks", permission: "view_task" },
        { name: "Messages", href: "/messages", icon: "messages", permission: "view_message" },
        { name: "Documents", href: "/documents", icon: "documents", permission: "view_document" },
        { name: "Calendar", href: "/calendar", icon: "calendar" },
        { name: "My settings", href: "/settings#personal-settings", icon: "settings" },
        { name: "Reports", href: "/reports", icon: "reports", permission: "view_reports" },
      ],
    },
    {
      label: "Admin",
      items: [
        { name: "Catalog review", href: "/colleges/discrepancies", icon: "catalog", permission: "manage_firm" },
        { name: "Firm settings", href: "/settings#firm-settings", icon: "firm", permission: "manage_firm" },
      ],
    },
  ],
  // Grouped like the family nav (theme refresh): twelve flat "My …" items
  // become five short sections, and the last three (Planning, Your
  // counselor, Account) carry the same names in both portals.
  student: [
    {
      label: null,
      items: [{ name: "Dashboard", href: "/student-dashboard", icon: "dashboard" }],
    },
    {
      label: "My story",
      items: [
        { name: "Profile", href: "/student-profile", icon: "profile" },
        { name: "Interview & Stories", href: "/student-interview", icon: "interview" },
        { name: "Essays", href: "/student-essays", icon: "essays" },
      ],
    },
    {
      label: "Colleges",
      items: [
        { name: "College List", href: "/student-colleges", icon: "colleges" },
        { name: "Explore colleges", href: "/student-explore", icon: "search" },
        { name: "Applications", href: "/student-applications", icon: "applications" },
        { name: "Application readiness", href: "/student-readiness", icon: "readiness" },
      ],
    },
    {
      label: "Planning",
      items: [
        { name: "Tasks", href: "/student-tasks", icon: "tasks" },
        { name: "Workflows", href: "/student-workflows", icon: "workflows" },
      ],
    },
    {
      label: "Your counselor",
      items: [
        { name: "Messages", href: "/student-messages", icon: "messages" },
        { name: "Documents", href: "/student-documents", icon: "documents" },
      ],
    },
    {
      label: "Account",
      items: [{ name: "My settings", href: "/student-settings", icon: "settings" }],
    },
  ],
  // Grouped like the staff nav (parent portal rework): thirteen flat items
  // become four short sections a parent can scan on a phone drawer.
  family: [
    {
      label: null,
      items: [{ name: "Family Dashboard", href: "/family-dashboard", icon: "dashboard" }],
    },
    {
      label: "Your student",
      items: [
        { name: "College Lists", href: "/family-colleges", icon: "colleges" },
        { name: "Applications", href: "/family-applications", icon: "applications" },
        { name: "Application readiness", href: "/family-readiness", icon: "readiness" },
        { name: "Essay planning", href: "/family-essay-planning", icon: "essayPlanning" },
      ],
    },
    {
      label: "Planning",
      items: [
        { name: "Tasks", href: "/family-tasks", icon: "tasks" },
        { name: "Workflows", href: "/family-workflows", icon: "workflows" },
        { name: "Parent Interview", href: "/family-interview", icon: "interview" },
        { name: "Book a Meeting", href: "/family-booking", icon: "schedule" },
      ],
    },
    {
      label: "Your counselor",
      items: [
        { name: "Messages", href: "/family-messages", icon: "messages" },
        { name: "Documents", href: "/family-documents", icon: "documents" },
      ],
    },
    {
      label: "Account",
      items: [
        { name: "Billing & agreements", href: "/family-billing", icon: "billing" },
        { name: "My settings", href: "/family-settings", icon: "settings" },
      ],
    },
  ],
};

export interface TabItem {
  name: string;
  href: string;
  icon: IconName;
  /** Other path prefixes that light this tab (pages in the same area). */
  also?: string[];
}

/**
 * Phone tab bar (fix plan 9.5, parent portal rework; all shells since the
 * theme refresh): below `lg` every shell pins its four most used
 * destinations to the bottom of the screen, and "More" opens the full
 * grouped drawer. Each tab reuses its sidebar item's href and area icon; a
 * tab whose sidebar item the role may not see is left out (AppShell).
 */
export const TABS: Record<ShellVariant, TabItem[]> = {
  staff: [
    { name: "Home", href: "/dashboard", icon: "dashboard" },
    { name: "Students", href: "/students", icon: "students" },
    { name: "Tasks", href: "/tasks", icon: "tasks" },
    { name: "Messages", href: "/messages", icon: "messages" },
  ],
  student: [
    { name: "Home", href: "/student-dashboard", icon: "dashboard" },
    { name: "Tasks", href: "/student-tasks", icon: "tasks" },
    { name: "Essays", href: "/student-essays", icon: "essays" },
    { name: "Messages", href: "/student-messages", icon: "messages" },
  ],
  family: [
    { name: "Home", href: "/family-dashboard", icon: "dashboard" },
    { name: "Tasks", href: "/family-tasks", icon: "tasks" },
    { name: "Messages", href: "/family-messages", icon: "messages" },
    { name: "Billing", href: "/family-billing", icon: "billing", also: ["/family-agreements"] },
  ],
};

/** True when `pathname` is `href` or a page beneath it. */
export function pathInArea(pathname: string | null, href: string): boolean {
  if (!pathname) return false;
  const base = href.split("#")[0];
  return pathname === base || pathname.startsWith(base + "/");
}

/**
 * Pages that sit under an area without being a sidebar item themselves.
 * More specific prefixes win over sidebar hrefs (longest match).
 */
const EXTRA_AREAS: { href: string; icon: IconName }[] = [
  { href: "/colleges", icon: "colleges" },
  { href: "/student-essays/planning", icon: "essayPlanning" },
  { href: "/family-essays", icon: "essays" },
  { href: "/family-agreements", icon: "billing" },
];

const AREA_PREFIXES: { href: string; icon: IconName; group: string | null }[] = [
  ...Object.values(NAV).flatMap((groups) =>
    groups.flatMap((g) =>
      g.items.map((i) => ({ href: i.href.split("#")[0], icon: i.icon, group: g.label }))
    )
  ),
  ...EXTRA_AREAS.map((a) => ({ ...a, group: null })),
]
  // Longest prefix first, so /colleges/discrepancies beats /colleges.
  .sort((a, b) => b.href.length - a.href.length);

/** The area a path sits in: its icon and sidebar section, or null outside every area. */
export function areaForPath(
  pathname: string | null
): { icon: IconName; group: string | null } | null {
  if (!pathname) return null;
  const hit = AREA_PREFIXES.find(
    (a) => pathname === a.href || pathname.startsWith(a.href + "/")
  );
  return hit ? { icon: hit.icon, group: hit.group } : null;
}

/** The area icon for a path, or null outside every area. */
export function areaIconForPath(pathname: string | null): IconName | null {
  return areaForPath(pathname)?.icon ?? null;
}
