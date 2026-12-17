"use client";

import { createContext, Suspense, useContext, useState, useSyncExternalStore, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import { LinkButton } from "@/components/ui/link-button";
import { cn } from "@/lib/utils";

type PickedCollege = { id: string; name: string };
type Comparison = { picks: PickedCollege[]; change: (next: PickedCollege[]) => void };

const Selection = createContext<Comparison | null>(null);
const LIMIT = 4;
const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

function restore(key: string): PickedCollege[] {
  if (typeof window === "undefined") return [];
  try {
    const saved: unknown = JSON.parse(window.sessionStorage.getItem(key) ?? "[]");
    if (!Array.isArray(saved) || saved.length > LIMIT) return [];
    const picks: PickedCollege[] = [];
    for (const row of saved) {
      if (typeof row?.id !== "string" || !UUID.test(row.id) ||
          typeof row.name !== "string" || !row.name.trim() ||
          picks.some((pick) => pick.id === row.id)) continue;
      picks.push({ id: row.id, name: row.name });
    }
    return picks;
  } catch {
    return [];
  }
}

// Hydrate the server's empty selection first, then show this tab's picks.
// The provider owns all changes within a tab, including when storage is blocked.
const subscribe = () => () => {};
const inBrowser = () => true;
const onServer = () => false;

type ProviderProps = { owner: string; children: ReactNode };

export function ComparisonProvider({ owner, children }: ProviderProps) {
  return <OwnerSelection key={owner} owner={owner}>{children}</OwnerSelection>;
}

function OwnerSelection({ owner, children }: ProviderProps) {
  const key = `counselworks:compare:v1:${owner}`;
  const [stored, setStored] = useState(() => restore(key));
  const ready = useSyncExternalStore(subscribe, inBrowser, onServer);
  const picks = ready ? stored : [];

  function change(next: PickedCollege[]) {
    if (next.length > LIMIT) return;
    setStored(next);
    try {
      if (next.length) window.sessionStorage.setItem(key, JSON.stringify(next));
      else window.sessionStorage.removeItem(key);
    } catch {
      // Keep the in-memory selection across client navigations.
    }
  }

  return (
    <Selection.Provider value={{ picks, change }}>
      {children}
      {picks.length > 0 && (
        <Suspense fallback={null}>
          <ComparisonTray picks={picks} change={change} />
        </Suspense>
      )}
    </Selection.Provider>
  );
}

export function CompareToggle({ collegeId, collegeName }: { collegeId: string; collegeName: string }) {
  const selection = useContext(Selection);
  if (!selection) return null;
  const { picks, change } = selection;
  const checked = picks.some(({ id }) => id === collegeId);
  const full = !checked && picks.length >= LIMIT;

  return (
    <label
      className={cn(
        "inline-flex min-h-9 items-center gap-2 rounded-lg px-2 text-sm font-medium",
        full ? "cursor-not-allowed text-gray-600" : "cursor-pointer text-ink-800 hover:bg-gray-100",
        checked && "bg-primary-50"
      )}
      title={full ? "Remove a college to compare another one." : undefined}
    >
      <input
        type="checkbox"
        aria-label={`Compare ${collegeName}`}
        disabled={full}
        checked={checked}
        onChange={() => change(checked
          ? picks.filter(({ id }) => id !== collegeId)
          : [...picks, { id: collegeId, name: collegeName }])}
      />
      Compare
    </label>
  );
}

function ComparisonTray({ picks, change }: Comparison) {
  const path = usePathname() ?? "";
  const search = useSearchParams()?.toString();
  if (!/^\/student-(colleges|explore)(\/|$)/.test(path) || path === "/student-explore/compare") return null;
  const from = search ? `${path}?${search}` : path;
  const ids = picks.map(({ id }) => id).join(",");
  const href = `/student-explore/compare?ids=${ids}&from=${encodeURIComponent(from)}`;

  return (
    <section
      aria-label="College comparison"
      className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t border-gray-200 bg-white px-3 py-2 shadow-[0_-4px_18px_rgb(20_23_58/0.08)] sm:px-6 lg:bottom-0"
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-1 lg:flex-row lg:items-center lg:gap-3">
        <ul className="flex min-w-0 gap-2 overflow-x-auto p-1 lg:flex-1">
          {picks.map(({ id, name }) => (
            <li key={id} className="max-w-52 shrink-0 lg:min-w-0 lg:shrink">
              <button
                type="button"
                aria-label={`Remove ${name} from comparison`}
                title={`Remove ${name} from comparison`}
                className="flex min-h-8 w-full items-center gap-2 rounded-full bg-gray-100 px-3 text-sm font-medium text-ink-800 hover:bg-gray-200"
                onClick={() => change(picks.filter((pick) => pick.id !== id))}
              >
                <span className="truncate">{name}</span>
                <span aria-hidden="true" className="text-base">×</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="flex shrink-0 flex-wrap items-center gap-1">
          <p className="mr-auto text-xs font-semibold text-ink-800" role="status">
            {picks.length} of {LIMIT}{picks.length === 1 ? " · Pick one more" : picks.length === LIMIT ? " · Limit reached" : " selected"}
          </p>
          <Button type="button" variant="ghost" size="sm" onClick={() => change([])}>Clear</Button>
          {picks.length < 2
            ? <Button type="button" size="sm" disabled>Compare</Button>
            : <LinkButton size="sm" prefetch={false} href={href}>Compare</LinkButton>}
        </div>
      </div>
    </section>
  );
}
