"use client";

import { useMemo, useState, useTransition } from "react";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { LinkButton } from "@/components/ui/link-button";
import { StatusChip } from "@/components/ui/status-chip";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/modals/modal";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useWriteRefresh } from "@/lib/hooks/use-write-refresh";
import { formatDate } from "@/lib/utils";
import {
  sendAgreement,
  signAgreement,
  voidAgreement,
  generateMissingInvoices,
  resendSigningLink,
} from "@/lib/actions/agreements";
import { signingLinkUrl } from "@/lib/agreements/links";
import { useToast } from "@/components/ui/toast";
import {
  buildInstallmentSchedule,
  formatCents,
  parseDollarsToCents,
} from "@/lib/agreements/schedule";
import {
  AGREEMENT_STATUS_LABELS,
  AGREEMENT_STATUS_TONES,
  INSTALLMENT_FREQUENCIES,
  type InstallmentFrequency,
} from "@/lib/constants/billing";
import type { AgreementSummary } from "@/lib/db/queries";

/** Staff-facing one-line fee summary, e.g. "$12,000.00 · $3,000.00 retainer · 2 installments". */
function feeSummary(a: AgreementSummary): string | null {
  if (a.total_fee_cents === null) return null;
  const parts = [formatCents(a.total_fee_cents)];
  if (a.retainer_cents) parts.push(`${formatCents(a.retainer_cents)} retainer`);
  const installments = a.installments.filter((i) => !i.is_retainer).length;
  if (installments > 0) {
    parts.push(`${installments} installment${installments === 1 ? "" : "s"}`);
  }
  return parts.join(" · ");
}

/**
 * Staff-side service agreement panel (fix plan 10.1 + 12.2): send from a
 * template with engagement fee terms, countersign for the firm, void, and
 * track execution state and the payment schedule.
 */
export function ServiceAgreementCard({
  familyId,
  agreements,
  templates,
  canSend,
  invoiceGenerationNeeded = [],
}: {
  familyId: string;
  agreements: AgreementSummary[];
  templates: { id: string; name: string }[];
  canSend: boolean;
  /**
   * Agreement ids whose inline invoice generation at completion partially
   * failed (fewer invoices/PDFs than installments) — shows the staff
   * remediation button for exactly those rows (12.3).
   */
  invoiceGenerationNeeded?: string[];
}) {
  const commitWrite = useWriteRefresh();
  const confirmDialog = useConfirm();
  const toast = useToast();
  const [showSend, setShowSend] = useState(false);
  const [signingId, setSigningId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Fee-terms fields are controlled so the modal can preview the exact
  // schedule the server will store (both sides use buildInstallmentSchedule).
  const [totalFee, setTotalFee] = useState("");
  const [retainer, setRetainer] = useState("");
  const [installmentCount, setInstallmentCount] = useState("2");
  const [firstDueOn, setFirstDueOn] = useState("");
  const [frequency, setFrequency] = useState<InstallmentFrequency>("monthly");

  const preview = useMemo(() => {
    if (!totalFee.trim()) {
      // Mirrors the server's no-silent-discard rule: a retainer without a
      // total is a half-entered fee.
      return retainer.trim()
        ? { error: "Enter the total engagement fee, or clear the retainer" }
        : null;
    }
    const totalFeeCents = parseDollarsToCents(totalFee.trim());
    if (totalFeeCents === null) {
      return { error: "Enter a valid total fee amount" };
    }
    const retainerCents = retainer.trim()
      ? parseDollarsToCents(retainer.trim())
      : 0;
    if (retainerCents === null) {
      return { error: "Enter a valid retainer amount" };
    }
    const result = buildInstallmentSchedule({
      totalFeeCents,
      retainerCents,
      installmentCount: installmentCount.trim()
        ? parseInt(installmentCount, 10)
        : 0,
      firstDueOn: firstDueOn || null,
      frequency,
    });
    return result.ok ? { lines: result.lines } : { error: result.error };
  }, [totalFee, retainer, installmentCount, firstDueOn, frequency]);

  function handleSend(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await sendAgreement(familyId, formData);
      if ("error" in result && result.error) setError(result.error);
      else commitWrite(() => setShowSend(false));
    });
  }

  function handleFirmSign(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!signingId) return;
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await signAgreement(signingId, formData);
      if ("error" in result && result.error) setError(result.error);
      else commitWrite(() => setSigningId(null));
    });
  }

  function handleGenerateInvoices(id: string) {
    setError(null);
    startTransition(async () => {
      const result = await generateMissingInvoices(id);
      if ("error" in result && result.error) setError(result.error);
      else commitWrite();
    });
  }

  async function handleCopyLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      toast("Signing link copied");
    } catch {
      toast("Couldn't copy — select the link and copy it manually", "error");
    }
  }

  function handleResend(id: string) {
    setError(null);
    startTransition(async () => {
      const result = await resendSigningLink(id);
      if ("error" in result && result.error) setError(result.error);
      else commitWrite(() => toast("Signing link re-sent — the old link no longer works"));
    });
  }

  async function handleVoid(id: string) {
    if (
      !(await confirmDialog({
        title: "Void this agreement?",
        body: "The family will no longer be able to sign it.",
        destructive: true,
        confirmLabel: "Void",
      }))
    ) {
      return;
    }
    startTransition(async () => {
      const result = await voidAgreement(id);
      if ("error" in result && result.error) setError(result.error);
      else commitWrite();
    });
  }

  return (
    <SectionCard
      title="Service agreement"
      icon="sign"
      headingId="service-agreement"
      action={
        canSend &&
        templates.length > 0 && (
          <Button
            icon="send"
            size="sm"
            variant={agreements.length === 0 ? "primary" : "outline"}
            onClick={() => {
              setError(null);
              setShowSend(true);
            }}
          >
            Send agreement
          </Button>
        )
      }
    >
      {error && !showSend && !signingId && <Alert className="mb-3">{error}</Alert>}
      {agreements.length === 0 ? (
        <SectionEmpty>
          {templates.length === 0
            ? "No agreement sent yet. An agreement template comes first, in Settings."
            : "No agreement sent yet."}
        </SectionEmpty>
      ) : (
        <ul className="row-list">
          {agreements.map((a) => {
            const open = a.status !== "completed" && a.status !== "voided";
            const needsInvoices = invoiceGenerationNeeded.includes(a.id);
            const canSign = open && !a.signed_roles.includes("firm");
            return (
              <li key={a.id} className="list-row block space-y-3 py-3">
                <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
                  <div className="min-w-0 flex-1 basis-56">
                    <p className="font-semibold text-gray-900">{a.title}</p>
                    <p className="meta">
                      Sent {formatDate(a.sent_at)}
                      {a.completed_at && ` · executed ${formatDate(a.completed_at)}`}
                    </p>
                    {feeSummary(a) && <p className="mt-1 text-sm text-gray-700">{feeSummary(a)}</p>}
                  </div>
                  <StatusChip tone={AGREEMENT_STATUS_TONES[a.status] ?? "neutral"}>
                    {AGREEMENT_STATUS_LABELS[a.status] ?? "Unknown status"}
                  </StatusChip>
                </div>
                {a.signing_token && (
                  // 12.7: the household's secure sign & pay link — no portal
                  // account needed. Resend rotates it.
                  <div className="inset">
                    <label htmlFor={`signing-link-${a.id}`} className="field-label">
                      Signing link
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        id={`signing-link-${a.id}`}
                        readOnly
                        value={signingLinkUrl(a.signing_token)}
                        onFocus={(e) => e.currentTarget.select()}
                        className="control min-w-0 flex-1 basis-48 font-mono text-xs"
                      />
                      <Button size="sm" variant="outline" icon="copy" type="button" onClick={() => handleCopyLink(signingLinkUrl(a.signing_token!))}>
                        Copy link
                      </Button>
                      <Button size="sm" variant="ghost" icon="send" type="button" onClick={() => handleResend(a.id)} disabled={isPending}>
                        Resend
                      </Button>
                    </div>
                  </div>
                )}
                {a.installments.length > 0 && (
                  <details>
                    <summary className="cursor-pointer text-sm font-medium text-gray-700">
                      Payment schedule
                    </summary>
                    <ScheduleLines
                      lines={a.installments.map((i) => ({
                        key: i.installment_number,
                        label: i.label,
                        dueOn: i.due_on,
                        cents: i.amount_cents,
                      }))}
                    />
                  </details>
                )}
                {(open || needsInvoices) && (
                  <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3">
                    {canSign && (
                      <Button
                        icon="sign"
                        size="sm"
                        onClick={() => {
                          setError(null);
                          setSigningId(a.id);
                        }}
                      >
                        Sign for firm
                      </Button>
                    )}
                    {needsInvoices && (
                      <Button icon="billing" size="sm" variant="outline" disabled={isPending} onClick={() => handleGenerateInvoices(a.id)}>
                        Generate invoices
                      </Button>
                    )}
                    {open && (
                      <Button icon="reject" size="sm" variant="ghost" disabled={isPending} onClick={() => handleVoid(a.id)}>
                        Void
                      </Button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {templates.length === 0 && canSend && (
        <LinkButton href="/settings" size="sm" variant="outline" icon="settings" className="mt-3">
          Open settings
        </LinkButton>
      )}

      <Modal
        open={showSend}
        onClose={() => !isPending && setShowSend(false)}
        title="Send service agreement"
        description="The family's primary contact receives a secure signing link by email — no portal account needed. They can pay each invoice from the same link once the agreement is executed."
      >
        <form onSubmit={handleSend} className="space-y-4">
          {error && <Alert>{error}</Alert>}
          <Select
            id="agreement-template_id"
            name="template_id"
            label="Agreement template"
            required
            placeholder="Choose a template"
            options={templates.map((t) => ({ value: t.id, label: t.name }))}
          />

          <fieldset className="panel space-y-3 p-4">
            <legend className="px-1 text-sm font-semibold text-gray-900">
              Fee terms
            </legend>
            <p className="meta">
              The fee and payment schedule are written into the agreement text
              the family signs. Leave the total blank to send without fee
              terms.
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input
                id="agreement-total_fee"
                name="total_fee"
                label="Total engagement fee (USD)"
                placeholder="e.g. 12,000"
                value={totalFee}
                onChange={(e) => setTotalFee(e.target.value)}
              />
              <Input
                id="agreement-retainer"
                name="retainer"
                label="Retainer due at signing (USD)"
                placeholder="0"
                value={retainer}
                onChange={(e) => setRetainer(e.target.value)}
              />
            </div>
            {totalFee.trim() !== "" && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Input
                  id="agreement-installment_count"
                  name="installment_count"
                  label="Installments"
                  type="number"
                  min={0}
                  max={36}
                  value={installmentCount}
                  onChange={(e) => setInstallmentCount(e.target.value)}
                />
                <Input
                  id="agreement-first_due_on"
                  name="first_due_on"
                  label="First due"
                  type="date"
                  value={firstDueOn}
                  onChange={(e) => setFirstDueOn(e.target.value)}
                />
                <Select
                  id="agreement-frequency"
                  name="frequency"
                  label="Frequency"
                  value={frequency}
                  onChange={(e) =>
                    setFrequency(e.target.value as InstallmentFrequency)
                  }
                  options={INSTALLMENT_FREQUENCIES.map((f) => ({
                    value: f.value,
                    label: f.label,
                  }))}
                />
              </div>
            )}
            {preview &&
              ("error" in preview ? (
                <p className="text-xs text-warning-700">{preview.error}</p>
              ) : (
                <div className="inset">
                  <ScheduleLines
                    lines={preview.lines.map((l) => ({
                      key: l.installmentNumber,
                      label: l.label,
                      dueOn: l.dueOn,
                      cents: l.amountCents,
                    }))}
                  />
                </div>
              ))}
          </fieldset>

          <div className="form-actions">
            <Button icon="send"
              type="submit"
              loading={isPending}
              disabled={!!(preview && "error" in preview)}
            >
              Send for signature
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowSend(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={!!signingId}
        onClose={() => !isPending && setSigningId(null)}
        title="Sign for the firm"
        description="Typing your full legal name is your electronic signature."
      >
        <form onSubmit={handleFirmSign} className="space-y-4">
          {error && <Alert>{error}</Alert>}
          <Input
            id="agreement-signed_name"
            name="signed_name"
            label="Full legal name"
            required
            placeholder="e.g. Jordan Ellis"
          />
          <label className="flex items-start gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              name="consent"
              required
              className="mt-0.5"
            />
            I consent to signing this agreement electronically on behalf of
            the firm, and intend this to be my legal signature.
          </label>
          <div className="form-actions">
            <Button icon="sign" type="submit" loading={isPending}>
              Sign agreement
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setSigningId(null)}
            >
              Cancel
            </Button>
          </div>
        </form>
      </Modal>
    </SectionCard>
  );
}

function ScheduleLines({
  lines,
}: {
  lines: { key: number; label: string; dueOn: string | null; cents: number }[];
}) {
  return (
    <ul className="mt-2 divide-y divide-gray-100 text-sm text-gray-700">
      {lines.map((line) => (
        <li key={line.key} className="flex justify-between gap-3 py-1.5">
          <span>
            {line.label}
            {line.dueOn && ` — due ${formatDate(line.dueOn)}`}
          </span>
          <span className="font-semibold tabular-nums text-gray-900">{formatCents(line.cents)}</span>
        </li>
      ))}
    </ul>
  );
}
