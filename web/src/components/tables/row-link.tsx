"use client";

import Link from "next/link";

/**
 * The name in a clickable table row, as a real link: it can be reached by
 * keyboard and opened in a new tab. A plain click goes through the list's own
 * `navigate`, which cancels a search that is still waiting.
 */
export function RowLink({
  href,
  onNavigate,
  children,
}: {
  href: string;
  onNavigate: (href: string) => void;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className="font-semibold text-gray-900 hover:text-primary-700 hover:underline [overflow-wrap:anywhere]"
      onClick={(e) => {
        e.stopPropagation();
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        onNavigate(href);
      }}
    >
      {children}
    </Link>
  );
}
