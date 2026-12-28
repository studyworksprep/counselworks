"use client";

import { ArrowLink } from "@/components/ui/arrow-link";
import { LinkButton } from "@/components/ui/link-button";
import { useMemo, useState, useTransition } from "react";
import { PageShell } from "@/components/layout/page-shell";
import { SectionCard } from "@/components/cards/section-card";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { StatusChip } from "@/components/ui/status-chip";
import type { StatusTone } from "@/lib/constants/tones";
import {
  previewClientImport,
  runClientImport,
  type ImportPlan,
  type ImportResult,
  type RowPlan,
} from "@/lib/actions/import";
import { IMPORT_COLUMNS, IMPORT_MAX_ROWS } from "@/lib/import/csv";

const ACTION_LABEL: Record<string, { text: string; tone: StatusTone }> = {
  create: { text: "Create", tone: "done" },
  existing: { text: "Existing", tone: "muted" },
  skip_existing: { text: "Already exists", tone: "muted" },
  link_existing: { text: "Link", tone: "done" },
  skip_member: { text: "Already a member", tone: "muted" },
  assign: { text: "Assign", tone: "done" },
  skip_assigned: { text: "Already assigned", tone: "muted" },
  unknown: { text: "Unknown staff", tone: "problem" },
};

function ActionBadge({ action }: { action: string | null }) {
  if (!action) return <span className="text-gray-500">—</span>;
  const a = ACTION_LABEL[action] ?? { text: action, tone: "neutral" as const };
  return <StatusChip tone={a.tone} className="mt-1">{a.text}</StatusChip>;
}

/**
 * Two-step import: preview (dry run, nothing written) → import. The same
 * file is submitted both times; the server re-plans it, so the preview is
 * informative, never authoritative.
 */
export function ImportClient({ template }: { template: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const templateHref = useMemo(
    () => `data:text/csv;charset=utf-8,${encodeURIComponent(template)}`,
    [template]
  );

  function submit(kind: "preview" | "run") {
    if (!file) {
      setError("Choose a CSV file");
      return;
    }
    setError(null);
    const formData = new FormData();
    formData.append("file", file);
    startTransition(async () => {
      if (kind === "preview") {
        setResult(null);
        const r = await previewClientImport(formData);
        if ("error" in r) setError(r.error);
        else setPlan(r.plan);
      } else {
        const r = await runClientImport(formData);
        if ("error" in r) setError(r.error);
        else {
          setResult(r.result);
          setPlan(null);
        }
      }
    });
  }

  const totalToCreate = plan
    ? plan.toCreate.families + plan.toCreate.students + plan.toCreate.parents + plan.toCreate.assignments
    : 0;
  const canImport = !!plan && plan.headerErrors.length === 0 && plan.invalidRows === 0 && totalToCreate > 0;

  return (
    <PageShell
      title="Import Clients"
      description="Add households, students, parents, and counselor assignments from a spreadsheet"
    >
      <ArrowLink back href="/students" className="mb-5">All students</ArrowLink>
      <div className="max-w-5xl space-y-6">
        <SectionCard title="1. Prepare the file" icon="upload" tone="teal" headingId="import-prepare">
          <div className="space-y-3 text-sm text-gray-600">
            <p>
              Use one row per student. Matching rows are reused, so importing
              the same file twice creates nothing new.
            </p>
            <dl className="detail-grid">
              <div>
                <dt>Required</dt>
                <dd>Household name, student first and last name, graduation year</dd>
              </div>
              <div>
                <dt>Optional</dt>
                <dd>School, address, one parent (name, email, relationship) and the assigned staff member&apos;s email</dd>
              </div>
            </dl>
            <details>
              <summary className="cursor-pointer">Column names and matching rules</summary>
              <p className="mt-2 font-mono text-xs text-gray-600 [overflow-wrap:anywhere]">{IMPORT_COLUMNS.join(", ")}</p>
              <p className="mt-2">
                Households match by name, students by household, name and class
                year, and parents by email.
              </p>
            </details>
            <LinkButton size="sm" variant="outline" icon="download" href={templateHref} download="counselworks-import-template.csv">
              Download the template
            </LinkButton>
            <p className="field-hint">Up to {IMPORT_MAX_ROWS} rows per file.</p>
          </div>
        </SectionCard>

        <SectionCard title="2. Preview" icon="preview" tone="teal" headingId="import-preview">
          <div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submit("preview");
              }}
              className="flex flex-wrap items-center gap-3"
            >
              <input
                type="file"
                name="file"
                accept=".csv,text/csv"
                aria-label="CSV file"
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null);
                  setPlan(null);
                  setResult(null);
                  setError(null);
                }}
                className="field max-w-md"
              />
              <Button icon="preview" type="submit" variant="outline" loading={isPending} disabled={!file}>
                Preview
              </Button>
            </form>
            {error && (
              <div className="mt-3">
                <Alert>{error}</Alert>
              </div>
            )}

            {plan && (
              <div className="mt-4 space-y-3">
                {plan.headerErrors.map((h) => (
                  <Alert key={h}>{h}</Alert>
                ))}
                {plan.unknownHeaders.length > 0 && (
                  <p className="callout callout-warning">
                    Ignored columns: {plan.unknownHeaders.join(", ")}
                  </p>
                )}
                {plan.rows.length > 0 && (
                  <>
                    <p className="inset text-sm font-medium text-gray-900" data-testid="import-summary">
                      {plan.toCreate.families} household{plan.toCreate.families === 1 ? "" : "s"},{" "}
                      {plan.toCreate.students} student{plan.toCreate.students === 1 ? "" : "s"},{" "}
                      {plan.toCreate.parents} parent{plan.toCreate.parents === 1 ? "" : "s"}, and{" "}
                      {plan.toCreate.assignments} assignment{plan.toCreate.assignments === 1 ? "" : "s"}{" "}
                      to create
                      {plan.invalidRows > 0 && (
                        <span className="font-semibold text-danger-700">
                          {" "}· {plan.invalidRows} row{plan.invalidRows === 1 ? " needs" : "s need"} fixing
                        </span>
                      )}
                    </p>
                    <div className="relative overflow-x-auto">
                      <table className="data-table min-w-[44rem]">
                        <thead>
                          <tr>
                            <th className="py-2.5 pr-4">Line</th>
                            <th className="py-2.5 pr-4">Household</th>
                            <th className="py-2.5 pr-4">Student</th>
                            <th className="py-2.5 pr-4">Parent</th>
                            <th className="py-2.5 pr-4">Counselor</th>
                          </tr>
                        </thead>
                        <tbody>
                          {plan.rows.map((r: RowPlan) => (
                            <tr key={r.line} className="align-top">
                              <td className="py-2.5 pr-4 tabular-nums text-gray-500">{r.line}</td>
                              <td className="py-2.5 pr-4">
                                <div className="font-medium text-gray-900">{r.household || "—"}</div>
                                <ActionBadge action={r.familyAction} />
                              </td>
                              <td className="py-2.5 pr-4">
                                <div className="font-medium text-gray-900">{r.student}</div>
                                <ActionBadge action={r.studentAction} />
                                {r.errors.length > 0 && (
                                  <ul className="mt-1 list-disc pl-4 text-xs text-danger-700">
                                    {r.errors.map((e) => (
                                      <li key={e}>{e}</li>
                                    ))}
                                  </ul>
                                )}
                              </td>
                              <td className="py-2.5 pr-4">
                                {r.parent && <div className="font-medium text-gray-900">{r.parent}</div>}
                                <ActionBadge action={r.parentAction} />
                              </td>
                              <td className="py-2.5 pr-4">
                                {r.counselor && <div className="font-medium text-gray-900">{r.counselor}</div>}
                                <ActionBadge action={r.counselorAction} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </SectionCard>

        <SectionCard title="3. Import" icon="check" tone="teal" headingId="import-import">
          <div className="space-y-3">
            {result ? (
              <div className="space-y-2 text-sm text-gray-700">
                <p className="callout callout-success" data-testid="import-result">
                  Imported: {result.families} household{result.families === 1 ? "" : "s"},{" "}
                  {result.students} student{result.students === 1 ? "" : "s"},{" "}
                  {result.parents} parent{result.parents === 1 ? "" : "s"},{" "}
                  {result.assignments} assignment{result.assignments === 1 ? "" : "s"}
                  {result.skippedStudents > 0 &&
                    ` · ${result.skippedStudents} student${result.skippedStudents === 1 ? "" : "s"} already existed`}
                </p>
                <div className="flex flex-wrap gap-3">
                  <ArrowLink icon="students" href="/students">
                    Open the student roster
                  </ArrowLink>
                  <ArrowLink icon="families" href="/families">
                    Open families
                  </ArrowLink>
                </div>
              </div>
            ) : (
              <>
                <p className="text-sm text-gray-600">
                  {plan
                    ? canImport
                      ? "Everything in the preview will be created. Imported parents are placeholders until you invite them to the portal."
                      : plan.invalidRows > 0
                        ? "Fix the flagged rows in your file and preview again."
                        : "Nothing new to import — every row already exists."
                    : "Preview the file first."}
                </p>
                <Button icon="upload" type="button" onClick={() => submit("run")} loading={isPending} disabled={!canImport}>
                  Import
                </Button>
              </>
            )}
          </div>
        </SectionCard>
      </div>
    </PageShell>
  );
}
