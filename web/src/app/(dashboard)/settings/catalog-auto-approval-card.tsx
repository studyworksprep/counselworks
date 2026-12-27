"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { updateCatalogAutoApproval } from "@/lib/actions/college-discrepancies";
import { CATALOG_EFFECTS, CATALOG_FIELDS, CATALOG_TYPE_LABELS } from "@/lib/constants/catalog-review";

/**
 * Which Scorecard suggestions are applied without review. Shown only to the
 * firm that operates the shared college catalog.
 */
export function CatalogAutoApprovalCard({ types }: { types: string[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    const chosen = new FormData(e.currentTarget).getAll("types").map(String);
    startTransition(async () => {
      const result = await updateCatalogAutoApproval(chosen);
      if ("error" in result) setError(result.error);
      else {
        setSaved(true);
        router.refresh();
      }
    });
  }

  return (
    <div id="catalog-review" className="scroll-mt-6">
    <Card>
      <CardHeader icon="catalog">
        <h3>Catalog Auto-Approval</h3>
        <p className="mt-1 text-sm text-gray-500">
          Checked types are applied as soon as a Scorecard ingest finds them.
          Everything else, including possible duplicates, waits in{" "}
          <Link href="/colleges/discrepancies" className="font-medium text-primary-700 underline">
            Catalog review
          </Link>
          . Suggestions already waiting there are not affected.
        </p>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} onChange={() => setSaved(false)} className="space-y-4">
          {error && <Alert>{error}</Alert>}
          <table className="w-full table-fixed text-sm">
            <thead>
              <tr className="border-b border-gray-200 align-bottom">
                <th scope="col" className="py-2 pr-2 text-left text-sm font-semibold normal-case tracking-normal text-ink-900">Field</th>
                {CATALOG_EFFECTS.map((effect) => (
                  <th key={effect.value} scope="col" className="px-1 py-2 text-center text-sm font-semibold normal-case tracking-normal text-ink-900">
                    {effect.label}
                    <span className="mt-0.5 hidden text-xs font-normal text-gray-500 sm:block">{effect.hint}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {CATALOG_FIELDS.map((field) => (
                <tr key={field.value}>
                  <th scope="row" className="py-1 pr-2 text-left text-sm font-medium normal-case tracking-normal text-gray-700">{field.label}</th>
                  {CATALOG_EFFECTS.map((effect) => {
                    const type = `${field.value}:${effect.value}`;
                    return (
                      <td key={type} className="p-0 text-center">
                        <label className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg hover:bg-primary-50">
                          <input
                            type="checkbox"
                            name="types"
                            value={type}
                            defaultChecked={types.includes(type)}
                            aria-label={CATALOG_TYPE_LABELS[type]}
                            className="h-4 w-4"
                          />
                        </label>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex items-center gap-3">
            <Button type="submit" size="sm" loading={isPending}>
              Save
            </Button>
            {saved && <span role="status" className="text-sm text-success-700">Saved</span>}
          </div>
        </form>
      </CardContent>
    </Card>
    </div>
  );
}
