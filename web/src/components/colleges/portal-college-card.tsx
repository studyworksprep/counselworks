import Link from "next/link";
import { cn } from "@/lib/utils";
import { Icon } from "@/components/ui/icon";
import { TONE_BAR, TONE_TILE } from "@/components/ui/area-tones";
import { COLLEGE_BALANCE_CATEGORIES, COLLEGE_LIST_CATEGORY_LABELS } from "@/lib/constants/colleges";
import { categoryTone } from "./category-tones";

/**
 * Shared pieces of the student and parent college-list pages (theme
 * refresh, Dec 2026). Both portals draw the same card so a family sees one
 * design; each page still decides which fields it passes in, so nothing
 * counselor-private can reach a portal through this file.
 */

export function pct(v: number | null | undefined): string {
  if (v == null) return "—";
  return `${(v * 100).toFixed(1)}%`;
}

export function usd(v: number | null | undefined): string {
  if (v == null) return "—";
  return `$${v.toLocaleString("en-US")}`;
}

/** How a list splits across categories: one colored chip per category in use. */
export function CollegeBalance({
  counts,
  className,
  children,
}: {
  counts: Record<string, number>;
  className?: string;
  /** A note under the legend, e.g. the counselor's top-heavy warning. */
  children?: React.ReactNode;
}) {
  const used = COLLEGE_BALANCE_CATEGORIES.filter((c) => counts[c.value] > 0);
  const total = used.reduce((sum, c) => sum + counts[c.value], 0);
  if (total === 0) return null;
  return (
    <div className={cn("surface p-4 sm:p-5", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="eyebrow">List balance</p>
        <p className="meta">
          {total} college{total === 1 ? "" : "s"}
        </p>
      </div>
      <div
        className="mt-3 flex h-2.5 overflow-hidden rounded-full bg-gray-100"
        role="img"
        aria-label={used.map((c) => `${counts[c.value]} ${c.label}`).join(", ")}
      >
        {used.map((c) => (
          <span
            key={c.value}
            className={cn("h-full", TONE_BAR[categoryTone(c.value)])}
            style={{ width: `${(counts[c.value] / total) * 100}%` }}
          />
        ))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
        {used.map((c) => (
          <li key={c.value} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={cn("h-2.5 w-2.5 rounded-full", TONE_BAR[categoryTone(c.value)])}
            />
            <span className="font-semibold text-ink-900">{counts[c.value]}</span>
            <span className="text-gray-600">{c.label}</span>
          </li>
        ))}
      </ul>
      {children}
    </div>
  );
}

/** The heading over one category's cards: colored dot, label, count. */
export function CollegeCategoryHeading({
  category,
  count,
  as: Tag = "h2",
}: {
  category: string;
  count: number;
  as?: "h2" | "h3";
}) {
  const tone = categoryTone(category);
  return (
    <div className="mb-3 flex items-center gap-2.5">
      <span aria-hidden="true" className={cn("h-3 w-3 rounded-full", TONE_BAR[tone])} />
      <Tag className={Tag === "h2" ? "section-title" : "subsection-title"}>
        {COLLEGE_LIST_CATEGORY_LABELS[category] ?? category}
      </Tag>
      <span
        className={cn(
          "rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset",
          TONE_TILE[tone]
        )}
      >
        {count}
      </span>
    </div>
  );
}

export interface CollegeCardStats {
  acceptance_rate: number | null;
  sat_avg: number | null;
  tuition_in_state?: number | null;
  tuition_out_state: number | null;
  net_price_avg?: number | null;
  graduation_rate: number | null;
}

/**
 * One college on a portal list. The name is the link to the college's
 * page; the colored top edge is its category.
 */
export function PortalCollegeCard({
  href,
  name,
  category,
  badges,
  subtitle,
  stats,
  rank,
  headingLevel = "h3",
  children,
}: {
  href: string;
  name: string;
  category: string | null;
  /** Round and status badges, right of the name. */
  badges?: React.ReactNode;
  /** Intended major or round, under the name. */
  subtitle?: React.ReactNode;
  stats: CollegeCardStats;
  /** e.g. "#12 National". */
  rank?: string | null;
  headingLevel?: "h2" | "h3" | "h4";
  /** Engagement notes and the admission-history disclosure. */
  children?: React.ReactNode;
}) {
  const Heading = headingLevel;
  return (
    <article className="surface relative flex min-w-0 flex-col overflow-hidden">
      <span
        aria-hidden="true"
        className={cn("absolute inset-x-0 top-0 h-1", TONE_BAR[categoryTone(category)])}
      />
      <div className="flex flex-1 flex-col p-5 pt-6">
        <div className="flex items-start justify-between gap-3">
          <Heading className="subsection-title min-w-0 [overflow-wrap:anywhere]">
            <Link
              prefetch={false}
              href={href}
              className="group inline-flex items-start gap-1.5 hover:text-primary-700"
            >
              <span>{name}</span>
              <Icon name="next" className="row-arrow mt-1" />
            </Link>
          </Heading>
          {badges && <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">{badges}</div>}
        </div>
        {subtitle && <p className="mt-1 text-sm text-gray-600">{subtitle}</p>}

        <dl className="stat-strip mt-4">
          <div>
            <dt>Acceptance</dt>
            <dd>{pct(stats.acceptance_rate)}</dd>
          </div>
          <div>
            <dt>Avg SAT</dt>
            <dd>{stats.sat_avg ?? "—"}</dd>
          </div>
          <div>
            <dt>Avg. net price</dt>
            <dd>{usd(stats.net_price_avg)}</dd>
          </div>
          <div>
            <dt>Grad rate</dt>
            <dd>{pct(stats.graduation_rate)}</dd>
          </div>
        </dl>

        <p className="meta mt-3">
          Tuition · {stats.tuition_in_state !== undefined && <>In-state {usd(stats.tuition_in_state)} · </>}
          Out-of-state {usd(stats.tuition_out_state)}
        </p>
        {rank && (
          <p className="meta mt-3">
            US News rank: <span className="font-semibold text-gray-800">{rank}</span>
          </p>
        )}
        {children}
      </div>
    </article>
  );
}
