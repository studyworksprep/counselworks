import Link from "next/link";
import { cn } from "@/lib/utils";
import { Icon, type IconName } from "@/components/ui/icon";

/**
 * Workspace tabs (design refresh, phase 2): sibling views as real links
 * with the current one marked, plus optional secondary links on the right.
 * Replaces rows of underlined links at the top of workspace pages. Tabs wrap
 * rather than scroll, so narrow screens never overflow.
 */
export function WorkspaceTabs({
  label,
  tabs,
  current,
  extra,
  className,
}: {
  label: string;
  tabs: { key: string; label: string; href: string; icon?: IconName }[];
  current: string;
  extra?: React.ReactNode;
  className?: string;
}) {
  return (
    <nav
      aria-label={label}
      className={cn(
        "tab-bar flex flex-wrap items-end justify-between gap-x-6 gap-y-2",
        className
      )}
    >
      <ul className="flex flex-wrap gap-x-1">
        {tabs.map((tab) => {
          const active = tab.key === current;
          return (
            <li key={tab.key}>
              <Link
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className="tab"
              >
                {tab.icon && (
                  <Icon
                    name={tab.icon} className="h-4 w-4" />
                )}
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
      {extra && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 pb-2.5">{extra}</div>
      )}
    </nav>
  );
}
