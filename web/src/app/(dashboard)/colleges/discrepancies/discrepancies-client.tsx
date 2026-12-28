"use client";

import { useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { format, parseISO } from "date-fns";
import { PageShell } from "@/components/layout/page-shell";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { SectionCard } from "@/components/cards/section-card";
import { StatCard } from "@/components/cards/stat-card";
import { Alert } from "@/components/ui/alert";
import { ArrowLink } from "@/components/ui/arrow-link";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { StatusChip } from "@/components/ui/status-chip";
import {
  DISCREPANCY_FLAG_STATUSES,
  DISCREPANCY_FLAG_STATUS_LABELS,
  DISCREPANCY_FLAG_STATUS_TONES,
} from "@/lib/constants/colleges";
import {
  approveDiscrepancyFlag,
  rejectDiscrepancyFlag,
  triggerScorecardIngest,
} from "@/lib/actions/college-discrepancies";

import { CATALOG_FIELD_LABELS, CATALOG_TYPE_LABELS, type CatalogReviewConfig } from "@/lib/constants/catalog-review";
import { BulkApproval } from "./bulk-approval";

interface Flag {
  id: string;
  college_id: string;
  college_name: string;
  college_scorecard_id: number | null;
  kind: "field_diff" | "potential_duplicate";
  field_name: string | null;
  current_value: string | null;
  proposed_value: string | null;
  proposed_scorecard_id: number | null;
  claude_classification: "meaningful" | "cosmetic" | null;
  claude_assessment: string | null;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  applied_at: string | null;
  auto_approved: boolean;
  /** What the catalog holds in this field right now. */
  live_value: string | null;
}

interface Props {
  flags: Flag[];
  pendingCount: number;
  meaningfulCount: number;
  activeStatus: string;
  activeClassification: string;
  activeKind: string;
  activeType: string | null;
  /** Null unless this firm operates the shared catalog. */
  review: CatalogReviewConfig | null;
  reviewError: boolean;
}

export function DiscrepanciesClient({
  flags,
  pendingCount,
  meaningfulCount,
  activeStatus,
  activeClassification,
  activeKind,
  activeType,
  review,
  reviewError,
}: Props) {
  const confirmDialog = useConfirm();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();
  const [triggerError, setTriggerError] = useState<string | null>(null);
  const [triggerSuccess, setTriggerSuccess] = useState(false);

  function setFilter(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value === "all") params.delete(key);
    else params.set(key, value);
    router.push(`/colleges/discrepancies?${params.toString()}`);
  }

  async function triggerIngest() {
    setTriggerError(null);
    setTriggerSuccess(false);
    if (
      !(await confirmDialog({
        title: "Queue the full Scorecard ingest?",
        body: review?.autoApproveTypes.length
          ? "This adds new colleges and suggests changes to existing ones. Types you auto-approve in Settings are applied right away."
          : "This adds new colleges and suggests changes to existing ones. Existing colleges are not modified.",
        confirmLabel: "Queue ingest",
      }))
    ) {
      return;
    }
    startTransition(async () => {
      const result = await triggerScorecardIngest();
      if ("error" in result) setTriggerError(result.error);
      else setTriggerSuccess(true);
    });
  }

  // Group flags by college for readability
  const grouped: Array<{ collegeName: string; collegeId: string; rows: Flag[] }> = [];
  const collegeIndex = new Map<string, number>();
  for (const flag of flags) {
    const idx = collegeIndex.get(flag.college_id);
    if (idx === undefined) {
      collegeIndex.set(flag.college_id, grouped.length);
      grouped.push({
        collegeName: flag.college_name,
        collegeId: flag.college_id,
        rows: [flag],
      });
    } else {
      grouped[idx].rows.push(flag);
    }
  }

  return (
    <PageShell
      title="College catalog discrepancies"
      description="Review proposed catalog changes from the Scorecard ingest. Changes wait here until they are approved, except types set to auto-approve in Settings."
      actions={
        <Button icon="refresh" onClick={triggerIngest} disabled={isPending} size="sm">
          {isPending ? "Queueing..." : "Run Scorecard ingest"}
        </Button>
      }
    >
      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:max-w-xl">
        <StatCard title="Waiting for review" value={pendingCount.toLocaleString()} icon="due" tone={pendingCount ? "amber" : "slate"} />
        <StatCard title="Meaningful changes" value={meaningfulCount.toLocaleString()} subtitle="Among those waiting" icon="warning" tone={meaningfulCount ? "rose" : "slate"} />
      </div>
      {triggerError && <Alert className="mb-6">{triggerError}</Alert>}
      {triggerSuccess && (
        <Alert variant="success" className="mb-6">
          Ingest queued. New suggestions appear here as it runs.
        </Alert>
      )}
      {reviewError && (
        <Alert className="mb-6">
          Bulk approval couldn’t load. You can still review suggestions one at a time.
        </Alert>
      )}
      {review && <BulkApproval config={review} />}

      <Card className="mb-6">
        <CardContent>
          {activeType && (
            <p className="mb-3 flex flex-wrap items-center gap-2 text-sm text-gray-700">
              Showing only <strong>{CATALOG_TYPE_LABELS[activeType]}</strong>
              <Button type="button" variant="outline" size="sm" onClick={() => setFilter("type", "all")}>
                Show all types
              </Button>
            </p>
          )}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm">
            <FilterGroup
              label="Status"
              value={activeStatus}
              onChange={(v) => setFilter("status", v)}
              options={[
                ...DISCREPANCY_FLAG_STATUSES.map((s) => ({
                  value: s.value as string,
                  label: s.label as string,
                })),
                { value: "all", label: "All" },
              ]}
            />
            <FilterGroup
              label="Claude classification"
              value={activeClassification}
              onChange={(v) => setFilter("classification", v)}
              options={[
                { value: "all", label: "Any" },
                { value: "meaningful", label: "Meaningful only" },
                { value: "cosmetic", label: "Cosmetic only" },
              ]}
            />
            <FilterGroup
              label="Kind"
              value={activeKind}
              onChange={(v) => setFilter("kind", v)}
              options={[
                { value: "all", label: "All kinds" },
                { value: "field_diff", label: "Field diffs" },
                { value: "potential_duplicate", label: "Potential duplicates" },
              ]}
            />
          </div>
        </CardContent>
      </Card>

      {grouped.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Icon name="approve" className="h-6 w-6" />}
            title={activeStatus === "pending" && !activeType && activeClassification === "all" && activeKind === "all" ? "Nothing to review" : "No suggestions match"}
            description={activeStatus === "pending" && !activeType && activeClassification === "all" && activeKind === "all" ? "New suggestions appear here after a Scorecard ingest." : "Try a different filter."}
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {grouped.map((group) => (
            <CollegeGroup key={group.collegeId} group={group} />
          ))}
        </div>
      )}
    </PageShell>
  );
}

function FilterGroup({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div>
      <p className="eyebrow mb-1">{label}</p>
      <div className="pill-tabs" role="group" aria-label={label}>
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
            className="pill-tab"
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function CollegeGroup({
  group,
}: {
  group: { collegeName: string; collegeId: string; rows: Flag[] };
}) {
  return (
    <SectionCard
      title={group.collegeName}
      icon="colleges"
      headingId={`college-${group.collegeId}`}
      count={group.rows.length}
      action={<ArrowLink href={`/college-planning/${group.collegeId}`}>View college</ArrowLink>}
    >
      <ul className="divide-y divide-gray-200">
        {group.rows.map((flag) => (
          <FlagRow key={flag.id} flag={flag} />
        ))}
      </ul>
    </SectionCard>
  );
}

function FlagRow({ flag }: { flag: Flag }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function approve() {
    setError(null);
    startTransition(async () => {
      const result = await approveDiscrepancyFlag(flag.id);
      if ("error" in result) setError(result.error);
      else router.refresh();
    });
  }

  function reject() {
    setError(null);
    startTransition(async () => {
      const result = await rejectDiscrepancyFlag(flag.id);
      if ("error" in result) setError(result.error);
      else router.refresh();
    });
  }

  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-semibold text-gray-900">
          {flag.kind === "potential_duplicate"
            ? "Potential duplicate"
            : flag.field_name
              ? CATALOG_FIELD_LABELS[flag.field_name] ?? flag.field_name
              : "Field"}
        </h3>
        <StatusChip tone={DISCREPANCY_FLAG_STATUS_TONES[flag.status] ?? "neutral"}>
          {DISCREPANCY_FLAG_STATUS_LABELS[flag.status] ?? flag.status}
        </StatusChip>
        <span className="meta ml-auto">
          {[
            flag.claude_classification && (flag.claude_classification === "meaningful" ? "Meaningful" : "Cosmetic"),
            flag.auto_approved && "Auto-approved",
            format(parseISO(flag.created_at), "MMM d, yyyy"),
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </div>

      {flag.kind === "field_diff" && flag.status === "pending" &&
        (flag.live_value ?? "") !== (flag.current_value ?? "") && (
        <p className="callout callout-warning mt-2">
          {flag.live_value === flag.proposed_value
            ? "The catalog already has this value. Approving just clears the suggestion."
            : `Edited since this was suggested. The catalog now has “${flag.live_value ?? "nothing"}”.`}
        </p>
      )}

      {flag.kind === "field_diff" ? (
        <div className="mt-2 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <ValueBlock label={flag.status === "pending" ? "Catalog value when suggested" : "Previous value"} value={flag.current_value} muted />
          <ValueBlock
            label="Proposed (Scorecard)"
            value={flag.proposed_value}
          />
        </div>
      ) : (
        <p className="mt-2 text-sm text-gray-700">
          Scorecard institution{" "}
          <code className="rounded bg-gray-100 px-1 py-0.5 text-xs">
            {flag.proposed_scorecard_id}
          </code>{" "}
          has the same name as this college, which has no IPEDS ID set.
          Approving links the IPEDS ID to this row (no other field changes).
        </p>
      )}

      {flag.claude_assessment && (
        <div className="mt-2 callout callout-info">
          <span className="font-medium">Claude:</span> {flag.claude_assessment}
        </div>
      )}

      {flag.status === "pending" && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button icon="approve" size="sm" onClick={approve} disabled={isPending}>
            Approve
          </Button>
          <Button icon="reject"
            size="sm"
            variant="outline"
            onClick={reject}
            disabled={isPending}
          >
            Reject
          </Button>
          {error && <Alert className="w-full">{error}</Alert>}
        </div>
      )}

      {flag.status === "approved" && !flag.applied_at && (
        <p className="meta mt-2">The catalog already had this value.</p>
      )}
      {flag.status !== "pending" && flag.applied_at && (
        <p className="meta mt-2">
          Applied {format(parseISO(flag.applied_at), "MMM d, yyyy 'at' h:mm a")}
        </p>
      )}
    </li>
  );
}

function ValueBlock({
  label,
  value,
  muted,
}: {
  label: string;
  value: string | null;
  muted?: boolean;
}) {
  return (
    <div className={muted ? "inset" : "tile-box px-4 py-3"}>
      <p className="meta font-medium">{label}</p>
      <p className="mt-1 text-sm text-gray-900 [overflow-wrap:anywhere]">
        {value ?? <span className="italic text-gray-500">empty</span>}
      </p>
    </div>
  );
}
