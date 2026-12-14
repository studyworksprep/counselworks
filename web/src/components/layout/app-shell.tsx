"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { ROLE_PERMISSIONS } from "@/modules/permissions/service";
import { SIDEBAR_COOKIE, persistCollapsed } from "@/lib/ui/layout-prefs";
import type { FirmBranding } from "@/lib/db/queries";
import { Wordmark } from "@/components/brand/wordmark";
import { QuickFind } from "./quick-find";
import { Icon } from "@/components/ui/icon";
import { IconTile } from "@/components/ui/icon-tile";
import { areaTone, TONE_ACTIVE, TONE_BAR, TONE_TEXT } from "@/components/ui/area-tones";
import { NAV, TABS, pathInArea, type TabItem } from "./nav-config";

const HOME: Record<keyof typeof NAV, string> = {
  staff: "/dashboard",
  student: "/student-dashboard",
  family: "/family-dashboard",
};

/**
 * Responsive shell (fix plan 9.5): fixed sidebar on lg+, off-canvas drawer
 * with a hamburger top bar below that — parents open portal invites on
 * phones. Shared by all three route groups.
 */
export function AppShell({
  variant,
  role,
  unreadCount = 0,
  branding,
  sidebarCollapsed = false,
  children,
}: {
  variant: "staff" | "student" | "family";
  role?: string;
  unreadCount?: number;
  branding?: FirmBranding;
  /**
   * Desktop sidebar collapsed to an icon rail (fix plan 13.0): saves
   * width and keeps the navigation labels off a shared screen. The
   * initial value comes from a cookie so the first paint already matches.
   */
  sidebarCollapsed?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(sidebarCollapsed);
  const pathname = usePathname();

  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    persistCollapsed(SIDEBAR_COOKIE, next);
  }

  const perms = role ? (ROLE_PERMISSIONS[role] ?? []) : null;
  const groups = NAV[variant]
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          !item.permission || !perms || perms.includes(item.permission)
      ),
    }))
    .filter((group) => group.items.length > 0);
  // A phone tab is offered only when its sidebar item survived the
  // permission filter above.
  const allowedHrefs = new Set(groups.flatMap((g) => g.items.map((i) => i.href)));
  const tabs = TABS[variant].filter((tab) => allowedHrefs.has(tab.href));

  const logo = branding?.logoUrl ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={branding.logoUrl}
      alt={branding.firmName ?? "Firm logo"}
      className="max-h-9 max-w-[13rem] rounded"
    />
  ) : (
    <Wordmark />
  );

  return (
    <div className="min-h-screen">
      {/* Mobile top bar */}
      <header className="fixed inset-x-0 top-0 z-40 flex h-14 items-center gap-3 border-b border-gray-200 bg-white px-4 lg:hidden">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open navigation"
          className="rounded-lg p-1.5 text-ink-800 hover:bg-gray-100"
        >
          <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
          </svg>
        </button>
        <Link href={HOME[variant]}>{logo}</Link>
      </header>

      {/* Overlay (mobile drawer open) */}
      {open && (
        <div
          className="fixed inset-0 z-40 bg-ink-900/40 lg:hidden"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={cn(
          // A flex column with a bounded height: the nav below gets
          // flex-1 + min-h-0 so it scrolls instead of growing past the
          // viewport. Without this, the staff sidebar's last group (Admin:
          // Catalog review, Settings) rendered below the fold on laptop
          // screens with no scrollbar — present in the DOM, unreachable.
          "fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-gray-200 bg-white transition-[transform,width] lg:translate-x-0",
          collapsed && "lg:w-[4.5rem]",
          open ? "translate-x-0" : "-translate-x-full"
        )}
        aria-label="Main navigation"
        data-collapsed={collapsed ? "true" : undefined}
      >
        <div
          className={cn(
            "flex h-16 shrink-0 items-center justify-between px-5",
            collapsed && "lg:justify-center lg:px-0"
          )}
        >
          <Link href={HOME[variant]} className={cn(collapsed && "lg:hidden")}>
            {logo}
          </Link>
          {/* Icon rail: the mark alone stands in for the logo. */}
          <Link
            href={HOME[variant]}
            aria-label="Home"
            className={cn("hidden", collapsed && "lg:block")}
          >
            <Wordmark markOnly />
          </Link>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close navigation"
            className="rounded-lg p-1 text-gray-600 hover:bg-gray-100 lg:hidden"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Collapse toggle: a round tab on the sidebar's edge, where it
            reads as "this panel opens and closes". Filled on the icon rail,
            where it is the way back to labels. */}
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
          aria-expanded={!collapsed}
          title={collapsed ? "Expand navigation" : "Collapse navigation"}
          className={cn(
            "absolute right-0 z-10 hidden h-7 w-7 translate-x-1/2 items-center justify-center rounded-full border shadow-sm transition-colors lg:flex",
            collapsed
              ? "top-[3.25rem] border-primary-600 bg-primary-600 text-white hover:bg-primary-700"
              : "top-[18px] border-gray-300 bg-white text-ink-800 hover:bg-gray-100"
          )}
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            {collapsed ? (
              <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
            ) : (
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
            )}
          </svg>
        </button>

        {variant === "staff" && !collapsed && <QuickFind />}

        <nav className={cn("mt-1 min-h-0 flex-1 space-y-4 overflow-y-auto px-3 pb-6", collapsed && "lg:mt-5")}>
          {groups.map((group, gi) => (
            <div key={group.label ?? gi}>
              {/*
                Group heading contrast: 11px uppercase gray-500 on white is
                4.8:1, above the WCAG AA 4.5:1 floor that
                tests/e2e/a11y.spec.ts enforces. Keep any restyle above it.
                On the icon rail a hairline stands in for the label.
              */}
              {group.label && (
                <>
                  <p
                    className={cn(
                      "px-2.5 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-gray-500",
                      collapsed && "lg:sr-only"
                    )}
                  >
                    {group.label}
                  </p>
                  {collapsed && (
                    <div aria-hidden="true" className="mx-3 mb-2 hidden h-px bg-gray-200 lg:block" />
                  )}
                </>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const isActive =
                    pathname === item.href ||
                    pathname.startsWith(item.href + "/");
                  const tone = areaTone(item.icon);
                  return (
                    <Link
                      key={item.name}
                      href={item.href}
                      onClick={() => setOpen(false)}
                      title={collapsed ? item.name : undefined}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "relative flex items-center gap-3 rounded-xl px-2.5 py-1.5 text-sm transition-colors",
                        collapsed && "lg:justify-center lg:px-0",
                        isActive
                          ? cn("font-semibold", TONE_ACTIVE[tone])
                          : "font-medium text-gray-700 hover:bg-gray-100 hover:text-gray-900"
                      )}
                    >
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className={cn(
                            "absolute -left-3 top-1.5 bottom-1.5 w-1 rounded-r-full",
                            TONE_BAR[tone]
                          )}
                        />
                      )}
                      <IconTile icon={item.icon} size="sm" />
                      <span className={cn("flex-1", collapsed && "lg:sr-only")}>
                        {item.name}
                      </span>
                      {item.name.includes("Messages") && unreadCount > 0 && (
                        <span
                          className={cn(
                            "ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-danger-600 px-1.5 py-0.5 text-[10px] font-semibold text-white",
                            collapsed && "lg:absolute lg:ml-0 lg:translate-x-3 lg:-translate-y-2"
                          )}
                          aria-label={`${unreadCount} unread messages`}
                        >
                          {unreadCount > 99 ? "99+" : unreadCount}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </aside>

      <div
        className={cn(
          "pt-14 lg:pt-0",
          // Room for the phone tab bar so the last card is never under it.
          tabs.length > 0 && "pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0",
          collapsed ? "lg:ml-[4.5rem]" : "lg:ml-64"
        )}
      >
        {children}
      </div>

      {tabs.length > 0 && (
        <PhoneTabBar
          tabs={tabs}
          pathname={pathname}
          unreadCount={unreadCount}
          drawerOpen={open}
          onMore={() => setOpen(true)}
        />
      )}
    </div>
  );
}

/**
 * Bottom tab bar below `lg`, for every shell (TABS in nav-config). Up to
 * four destinations plus "More", which opens the same grouped
 * drawer as the hamburger. "More" reads as current when the page lives in
 * the drawer rather than on a tab.
 */
function PhoneTabBar({
  tabs,
  pathname,
  unreadCount,
  drawerOpen,
  onMore,
}: {
  tabs: TabItem[];
  pathname: string;
  unreadCount: number;
  drawerOpen: boolean;
  onMore: () => void;
}) {
  const activeHref = tabs.find((tab) =>
    [tab.href, ...(tab.also ?? [])].some((href) => pathInArea(pathname, href))
  )?.href;
  const tabClass = (active: boolean) =>
    cn(
      "flex h-16 w-full flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors",
      active ? "text-ink-900" : "text-gray-600 hover:text-gray-900"
    );
  // The current tab's icon sits on a pill in its area color.
  const pillClass = (active: boolean, tone: ReturnType<typeof areaTone>) =>
    cn(
      "relative flex h-7 w-14 items-center justify-center rounded-full transition-colors",
      active && cn(TONE_ACTIVE[tone], TONE_TEXT[tone])
    );

  return (
    <nav
      aria-label="Portal tabs"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul
        className="grid"
        style={{ gridTemplateColumns: `repeat(${tabs.length + 1}, minmax(0, 1fr))` }}
      >
        {tabs.map((tab) => {
          const active = tab.href === activeHref;
          const unread = tab.href.endsWith("-messages") && unreadCount > 0;
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={tabClass(active)}
              >
                <span className={pillClass(active, areaTone(tab.icon))}>
                  <Icon name={tab.icon} className="h-5 w-5" />
                  {unread && (
                    <span
                      aria-hidden="true"
                      className="absolute right-1 -top-1.5 inline-flex min-w-4 items-center justify-center rounded-full bg-danger-600 px-1 text-[10px] font-semibold leading-4 text-white"
                    >
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  )}
                </span>
                {tab.name}
                {unread && <span className="sr-only">, {unreadCount} unread</span>}
              </Link>
            </li>
          );
        })}
        <li>
          <button
            type="button"
            onClick={onMore}
            aria-expanded={drawerOpen}
            className={tabClass(!activeHref)}
          >
            <span className={pillClass(!activeHref, "slate")}>
              <Icon name="more" className="h-5 w-5" />
            </span>
            More
          </button>
        </li>
      </ul>
    </nav>
  );
}
