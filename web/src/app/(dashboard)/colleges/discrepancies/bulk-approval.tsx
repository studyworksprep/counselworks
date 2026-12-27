"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import { approveDiscrepancyTypes } from "@/lib/actions/college-discrepancies";
import { CATALOG_TYPES, CATALOG_TYPE_LABELS, type CatalogReviewConfig } from "@/lib/constants/catalog-review";

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** Approve every waiting suggestion of the chosen types at once. */
export function BulkApproval({ config }: { config: CatalogReviewConfig }) {
  const confirm = useConfirm();
  const router = useRouter();
  const toast = useToast();
  const [selection, setChosen] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const rows = [...config.pending].sort((a, b) => CATALOG_TYPES.indexOf(a.type) - CATALOG_TYPES.indexOf(b.type));
  if (rows.length === 0) return null;
  const selectable = rows.filter((r) => r.ready + r.current > 0).map((r) => r.type);
  // Survives "See them" and row-by-row approvals; drops types that emptied.
  const chosen = selection.filter((t) => selectable.includes(t));
  const picked = rows.filter((r) => chosen.includes(r.type));
  const writes = sum(picked.map((r) => r.ready));
  const clears = sum(picked.map((r) => r.current));
  const allChosen = selectable.length > 0 && chosen.length === selectable.length;

  async function approve() {
    setError(null);
    const effects = [
      writes ? `${plural(writes, "change")} will be written to the college catalog.` : "",
      clears ? `${plural(clears, "suggestion")} will just be cleared, because the catalog already has the value.` : "",
    ];
    if (!(await confirm({
      title: `Approve ${plural(writes + clears, "suggestion")}?`,
      body: [...effects, "This can’t be undone in bulk."].filter(Boolean).join(" "),
      confirmLabel: "Approve all",
    }))) return;
    startTransition(async () => {
      const result = await approveDiscrepancyTypes({ types: chosen, asOf: config.asOf });
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setChosen([]);
      toast(
        `${plural(result.applied, "change")} applied, ${plural(result.current, "suggestion")} cleared` +
          (result.changed ? `, ${result.changed} left for you to review` : ""),
      );
      router.refresh();
    });
  }

  return (
    <Card className="mb-6">
      <CardHeader icon="approve">
        <h3>Approve by type</h3>
        <p className="mt-1 text-sm text-gray-500">
          Choose the kinds of change you trust and approve them together. To skip this step in future,{" "}
          <Link href="/settings#catalog-review" className="font-medium text-primary-700 underline">
            set up auto-approval
          </Link>
          .
        </p>
      </CardHeader>
      <CardContent>
        {error && <Alert className="mb-3">{error}</Alert>}
        <ul className="divide-y divide-gray-100">
          {rows.map((row) => {
            const enabled = selectable.includes(row.type);
            const notes = [
              row.ready ? `${row.ready} to apply` : "",
              row.current ? `${row.current} already in the catalog` : "",
              row.changed ? `${row.changed} edited since, review individually` : "",
            ].filter(Boolean);
            return (
              <li key={row.type} className="flex items-center gap-3 py-1">
                <label className={`flex min-h-11 min-w-0 flex-1 items-center gap-3 ${enabled ? "cursor-pointer" : ""}`}>
                  <input
                    type="checkbox"
                    className="h-4 w-4 shrink-0"
                    checked={chosen.includes(row.type)}
                    disabled={!enabled || isPending}
                    onChange={(e) =>
                      setChosen(e.target.checked ? [...chosen, row.type] : chosen.filter((t) => t !== row.type))
                    }
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-ink-900">{CATALOG_TYPE_LABELS[row.type] ?? row.type}</span>
                    <span className="meta block">{notes.join(" · ")}</span>
                  </span>
                </label>
                <Link
                  href={`/colleges/discrepancies?type=${row.type}`}
                  scroll={false}
                  aria-label={`See suggestions: ${CATALOG_TYPE_LABELS[row.type] ?? row.type}`}
                  className="shrink-0 text-sm font-medium text-primary-700 hover:underline"
                >
                  See them
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button icon="approve" size="sm" onClick={approve} disabled={writes + clears === 0} loading={isPending}>
            {writes + clears ? `Approve ${(writes + clears).toLocaleString()} selected` : "Approve selected"}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isPending || selectable.length === 0}
            onClick={() => setChosen(allChosen ? [] : selectable)}
          >
            {allChosen ? "Clear selection" : "Select all types"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
