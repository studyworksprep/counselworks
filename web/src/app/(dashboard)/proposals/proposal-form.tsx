"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PageShell } from "@/components/layout/page-shell";
import { SectionCard } from "@/components/cards/section-card";
import { ArrowLink } from "@/components/ui/arrow-link";
import type { IconName } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Alert } from "@/components/ui/alert";
import { useUnsavedChangesWarning } from "@/lib/hooks/use-unsaved-changes-warning";
import { ProposalPaymentOptionEditor } from "./proposal-payment-option-editor";
import {
  formatCents,
  parseDollarsToCents,
  type InstallmentLine,
} from "@/lib/agreements/schedule";
import { paymentOptionLabel } from "@/lib/proposals/payment-options";
import { saveProposal } from "@/lib/actions/proposals";
import { validateProposalInput } from "@/lib/proposals/input";
import {
  applyDiscount,
  discountPercentFor,
  formatPercent,
  parsePercent,
} from "@/lib/proposals/pricing";
import {
  buildProposalSchedule,
} from "@/lib/proposals/schedule";
import { formatLongDate } from "@/lib/proposals/terms";
import {
  centsToInput,
  effectiveDiscountedCents,
  effectiveTerms,
  proposalInputFromForm,
  scheduleFieldsFromForm,
  paymentOptionFormValues,
  type ProposalFormValues,
} from "@/lib/proposals/form";

/** The live schedule: built, not buildable yet (why), or waiting on a price. */
type SchedulePreview =
  | { kind: "lines"; lines: InstallmentLine[] }
  | { kind: "problem"; text: string }
  | { kind: "hint"; text: string };

function FormSection({
  title,
  icon,
  hint,
  children,
}: {
  title: string;
  icon: IconName;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <SectionCard title={title} icon={icon}>
      {hint && <p className="-mt-1 mb-4 text-sm text-gray-600">{hint}</p>}
      <div className="space-y-4">{children}</div>
    </SectionCard>
  );
}

/**
 * The proposal builder, shared by New and Edit. All state is the strings a
 * counselor types (`ProposalFormValues`); the live summary and the save
 * payload are derived through the same pure builders the server re-runs,
 * so the schedule previewed here is the schedule that gets stored.
 */
export function ProposalForm({
  mode,
  proposalId,
  initialValues,
  todayIso,
  graduationYears,
  alreadySent = false,
}: {
  mode: "create" | "edit";
  /** Edit mode: the proposal being changed. */
  proposalId?: string;
  initialValues: ProposalFormValues;
  /** Firm-local calendar date (validation and defaults agree with the server). */
  todayIso: string;
  graduationYears: number[];
  /** Edit mode: the client already has the link and will see the changes. */
  alreadySent?: boolean;
}) {
  const router = useRouter();
  const [values, setValues] = useState<ProposalFormValues>(() => ({ ...initialValues, paymentOptions: paymentOptionFormValues(initialValues) }));
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  useUnsavedChangesWarning(dirty);

  function patch(update: Partial<ProposalFormValues>) {
    setValues((current) => ({ ...current, ...update }));
    setDirty(true);
  }

  // --- Pricing: type the percent OR the discounted cost; the other follows.
  function handleTotalChange(totalCost: string) {
    const total = parseDollarsToCents(totalCost.trim());
    const percent = parsePercent(values.discountPercent);
    patch({
      totalCost,
      discountedCost:
        total !== null && total > 0 && percent !== null
          ? centsToInput(applyDiscount(total, percent))
          : values.discountedCost,
    });
  }
  function handlePercentChange(discountPercent: string) {
    const total = parseDollarsToCents(values.totalCost.trim());
    const percent = parsePercent(discountPercent);
    patch({
      discountPercent,
      discountedCost:
        total !== null && total > 0 && percent !== null
          ? centsToInput(applyDiscount(total, percent))
          : values.discountedCost,
    });
  }
  function handleDiscountedChange(discountedCost: string) {
    const total = parseDollarsToCents(values.totalCost.trim());
    const discounted = parseDollarsToCents(discountedCost.trim());
    const derivable =
      total !== null && total > 0 && discounted !== null && discounted > 0 && discounted <= total;
    patch({
      discountedCost,
      discountPercent: derivable
        ? discounted === total
          ? ""
          : String(discountPercentFor(total, discounted))
        : values.discountPercent,
    });
  }

  const totalCents = parseDollarsToCents(values.totalCost.trim());
  const discountedCents = effectiveDiscountedCents(values);
  const termsText = effectiveTerms(values);

  // The schedule exactly as it would be saved, or why it can't be built yet.
  const schedules = useMemo(() => paymentOptionFormValues(values).filter((option) => option.enabled).map((option) => {
    let preview: SchedulePreview;
    if (discountedCents === null || discountedCents <= 0) preview = { kind: "hint", text: "Enter the cost to see the payment schedule." };
    else {
      const fields = scheduleFieldsFromForm({ ...values, ...option }, todayIso);
      if (!fields.ok) preview = { kind: "problem", text: fields.error };
      else {
        const built = buildProposalSchedule({ structure: option.paymentStructure, totalCents: discountedCents, ...fields.fields });
        preview = built.ok ? { kind: "lines", lines: built.lines } : { kind: "problem", text: built.error };
      }
    }
    return { structure: option.paymentStructure, preview };
  }), [values, todayIso, discountedCents]);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const converted = proposalInputFromForm(values, todayIso);
    if (!converted.ok) return setError(converted.error);
    // Same validation the server runs — caught here first so the counselor
    // gets the answer without a round trip.
    const validated = validateProposalInput(converted.input, todayIso);
    if (!validated.ok) return setError(validated.error);

    startTransition(async () => {
      const result = await saveProposal(converted.input, proposalId);
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setDirty(false);
      router.push(`/proposals/${result.id}`);
    });
  }

  const cancelHref = proposalId ? `/proposals/${proposalId}` : "/proposals";

  return (
    <PageShell
      title={mode === "create" ? "New proposal" : "Edit proposal"}
      description={
        mode === "create"
          ? "Write an offer for a prospective family. You'll preview it before anything is sent."
          : "Changes are saved to this proposal."
      }
    >
      <ArrowLink back href={cancelHref} className="mb-5">
        {mode === "create" ? "All proposals" : "Back to proposal"}
      </ArrowLink>
      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-6 lg:grid-cols-3"
      >
        <div className="space-y-6 lg:col-span-2">
          {alreadySent && (
            <Alert variant="warning">
              This proposal is already with the client. They will see your
              changes the next time they open their link — and can only
              approve the version on their screen.
            </Alert>
          )}

          <FormSection
            title="Client"
            icon="families"
            hint="Who the proposal is for. No family record is needed yet."
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                id="parent_first_name"
                name="parent_first_name"
                label="Parent first name"
                required
                maxLength={80}
                value={values.parentFirstName}
                onChange={(e) => patch({ parentFirstName: e.target.value })}
              />
              <Input
                id="parent_last_name"
                name="parent_last_name"
                label="Parent last name"
                required
                maxLength={80}
                value={values.parentLastName}
                onChange={(e) => patch({ parentLastName: e.target.value })}
              />
            </div>
            <Input
              id="parent_email"
              name="parent_email"
              type="email"
              label="Parent email"
              required
              placeholder="The proposal is emailed here"
              value={values.parentEmail}
              onChange={(e) => patch({ parentEmail: e.target.value })}
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                id="student_first_name"
                name="student_first_name"
                label="Student first name"
                required
                maxLength={80}
                value={values.studentFirstName}
                onChange={(e) => patch({ studentFirstName: e.target.value })}
              />
              <Input
                id="student_last_name"
                name="student_last_name"
                label="Student last name"
                required
                maxLength={80}
                value={values.studentLastName}
                onChange={(e) => patch({ studentLastName: e.target.value })}
              />
              <Select
                id="graduation_year"
                name="graduation_year"
                label="Graduation year"
                required
                placeholder="Select year"
                value={values.graduationYear}
                onChange={(e) => patch({ graduationYear: e.target.value })}
                options={graduationYears.map((year) => ({
                  value: String(year),
                  label: `Class of ${year}`,
                }))}
              />
            </div>
          </FormSection>

          <FormSection title="Proposal" icon="proposals">
            <Input
              id="title"
              name="title"
              label="Title"
              required
              maxLength={120}
              value={values.title}
              onChange={(e) => patch({ title: e.target.value })}
            />
            <div>
              <Textarea
                id="intro_message"
                name="intro_message"
                label="Personal note (optional)"
                rows={3}
                maxLength={2000}
                placeholder="A short note to the family — shown at the top of the proposal and in the email."
                value={values.introMessage}
                onChange={(e) => patch({ introMessage: e.target.value })}
              />
            </div>
            <div>
              <Textarea
                id="services_summary"
                name="services_summary"
                label="Services included"
                required
                rows={8}
                maxLength={6000}
                value={values.servicesSummary}
                onChange={(e) => patch({ servicesSummary: e.target.value })}
              />
              <p className="meta mt-1">
                One item per line starting with a dash makes a bulleted list.
                **Double asterisks** make text bold.
              </p>
            </div>
          </FormSection>

          <FormSection
            title="Pricing"
            icon="billing"
            hint="Enter the discount as a percent or type the discounted cost — the other follows."
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                id="total_cost"
                name="total_cost"
                label="Total cost (USD)"
                required
                inputMode="decimal"
                placeholder="e.g. 12,000"
                value={values.totalCost}
                onChange={(e) => handleTotalChange(e.target.value)}
              />
              <Input
                id="discount_percent"
                name="discount_percent"
                label="Discount (%)"
                inputMode="decimal"
                placeholder="0"
                value={values.discountPercent}
                onChange={(e) => handlePercentChange(e.target.value)}
              />
              <Input
                id="discounted_cost"
                name="discounted_cost"
                label="Discounted cost (USD)"
                inputMode="decimal"
                placeholder="Same as total"
                value={values.discountedCost}
                onChange={(e) => handleDiscountedChange(e.target.value)}
              />
            </div>
          </FormSection>

          <FormSection title="Payment options" icon="schedule" hint="Enable every option you'd like to offer. The client chooses one when approving; the total program fee is the same for each option.">
            {paymentOptionFormValues(values).map((option) => <ProposalPaymentOptionEditor
              key={option.paymentStructure} values={option} graduationYear={values.graduationYear} todayIso={todayIso}
              onChange={(update) => patch({ paymentOptions: paymentOptionFormValues(values).map((current) => current.paymentStructure === option.paymentStructure ? { ...current, ...update } : current) })}
            />)}
          </FormSection>

          <FormSection
            title="Test preparation"
            icon="readiness"
            hint="Optionally include a pack of lessons at no extra charge, and the price of sessions beyond it."
          >
            <label className="check-row">
              <input
                type="checkbox"
                name="include_test_prep"
                checked={values.includeTestPrep}
                onChange={(e) => patch({ includeTestPrep: e.target.checked })}
              />
              Include test preparation lessons
            </label>
            {values.includeTestPrep && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Input
                  id="test_prep_lessons"
                  name="test_prep_lessons"
                  type="number"
                  min={1}
                  max={500}
                  label="Lessons included"
                  required
                  value={values.testPrepLessons}
                  onChange={(e) => patch({ testPrepLessons: e.target.value })}
                />
                <div>
                  <Input
                    id="additional_session_rate"
                    name="additional_session_rate"
                    label="Each additional session (USD)"
                    inputMode="decimal"
                    placeholder="Optional"
                    value={values.additionalSessionRate}
                    onChange={(e) => patch({ additionalSessionRate: e.target.value })}
                  />
                  <p className="meta mt-1">
                    What a session costs once the included lessons are used.
                  </p>
                </div>
              </div>
            )}
          </FormSection>

          <FormSection title="Program details (optional)" icon="documents">
            <div>
              <Textarea
                id="terms_and_conditions"
                name="terms_and_conditions"
                label="Program notes and policies"
                rows={14}
                maxLength={12000}
                value={termsText}
                onChange={(e) =>
                  patch({ termsAndConditions: e.target.value, termsCustomized: true })
                }
              />
              <p className="meta mt-1">
                {values.termsCustomized
                  ? "Your program notes. "
                  : "Starter notes — edit them to match your firm's policies and service agreement. "}
                Shown under expandable &ldquo;Program details to review&rdquo; on the proposal. Approval only requests a separate service agreement; it does not sign a contract. Leave blank to omit these notes.
                {values.termsCustomized && mode === "create" && (
                  <>
                    {" "}
                    <button
                      type="button"
                      onClick={() =>
                        patch({ termsAndConditions: "", termsCustomized: false })
                      }
                      className="link"
                    >
                      Restore the starter notes
                    </button>
                  </>
                )}
              </p>
            </div>
            <div className="max-w-xs">
              <Input
                id="valid_until"
                name="valid_until"
                type="date"
                label="Valid through"
                required
                min={todayIso}
                value={values.validUntil}
                onChange={(e) => patch({ validUntil: e.target.value })}
              />
              <p className="meta mt-1">
                The last day the client can approve from their link.
              </p>
            </div>
          </FormSection>
        </div>

        <aside className="lg:col-span-1">
          <div className="space-y-4 lg:sticky lg:top-6">
            <SectionCard title="Summary" icon="proposals" headingId="proposal-summary">
              <div className="space-y-4 text-sm">
                <dl className="space-y-1">
                  {totalCents !== null &&
                    discountedCents !== null &&
                    discountedCents < totalCents && (
                      <>
                        <div className="flex justify-between gap-3 text-gray-600">
                          <dt>Program fee</dt>
                          <dd>{formatCents(totalCents)}</dd>
                        </div>
                        <div className="flex justify-between gap-3 text-success-700">
                          <dt>
                            Discount (
                            {formatPercent(parsePercent(values.discountPercent) ?? 0)})
                          </dt>
                          <dd>−{formatCents(totalCents - discountedCents)}</dd>
                        </div>
                      </>
                    )}
                  <div className="flex justify-between gap-3 font-semibold text-gray-900">
                    <dt>Client pays</dt>
                    <dd data-testid="summary-total">
                      {discountedCents !== null && discountedCents > 0
                        ? formatCents(discountedCents)
                        : "—"}
                    </dd>
                  </div>
                </dl>

                {schedules.length === 0 && <p className="text-warning-800">Enable at least one payment option.</p>}
                {schedules.map(({ structure, preview: schedule }) => (
                  <section key={structure} aria-label={`${paymentOptionLabel(structure)} preview`}>
                    <h3 className="mb-2 text-xs font-semibold text-gray-700">{paymentOptionLabel(structure)}</h3>
                  {schedule.kind === "lines" ? (
                    <ol className="space-y-1.5" data-testid="schedule-preview">
                      {schedule.lines.map((line) => (
                        <li
                          key={line.installmentNumber}
                          className="flex justify-between gap-3 text-gray-700"
                        >
                          <span>
                            {line.label}
                            {line.dueOn && (
                              <span className="block meta">
                                Due {formatLongDate(line.dueOn)}
                              </span>
                            )}
                          </span>
                          <span className="shrink-0 font-medium text-gray-900">
                            {formatCents(line.amountCents)}
                          </span>
                        </li>
                      ))}
                    </ol>
                  ) : schedule.kind === "problem" ? (
                    <p className="text-warning-800" data-testid="schedule-problem">
                      {schedule.text}
                    </p>
                  ) : (
                    <p className="text-gray-500">{schedule.text}</p>
                  )}
                  </section>
                ))}

                {values.includeTestPrep && values.testPrepLessons && (
                  <p className="text-gray-700">
                    {values.testPrepLessons} test prep lesson
                    {values.testPrepLessons === "1" ? "" : "s"} included
                  </p>
                )}

                {error && <Alert>{error}</Alert>}

                <div className="flex flex-wrap gap-3 pt-1">
                  <Button type="submit" loading={isPending}>
                    {mode === "create" ? "Save draft and preview" : "Save changes"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => router.push(cancelHref)}
                  >
                    Cancel
                  </Button>
                </div>
                {mode === "create" && (
                  <p className="meta">
                    Nothing is sent yet — you&apos;ll see the proposal exactly
                    as the client will, then choose to email it.
                  </p>
                )}
              </div>
            </SectionCard>
          </div>
        </aside>
      </form>
    </PageShell>
  );
}
