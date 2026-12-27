import { AgreementBody } from "@/components/agreements/agreement-body";
import { SectionCard } from "@/components/cards/section-card";
import { SummaryPanel } from "@/components/cards/summary-panel";
import { Icon } from "@/components/ui/icon";
import { LinkButton } from "@/components/ui/link-button";
import { FAMILY_AGREEMENT_STATES, familyAgreementState } from "@/lib/agreements/family-status";
import { formatCents } from "@/lib/agreements/schedule";
import type { PortalAgreementDetail } from "@/lib/db/queries";
import { cn, formatDate } from "@/lib/utils";
import { PortalSignForm } from "./portal-sign-form";

const SIGNERS = [
  { role: "family", label: "Family" },
  { role: "firm", label: "Firm" },
] as const;

/**
 * The agreement beside what to do about it. On a phone the full text comes
 * before the signature form, and the panel at the top links down to it.
 */
export function AgreementView({ agreement }: { agreement: PortalAgreementDetail }) {
  const signatures = agreement.agreement_signatures ?? [];
  const installments = [...(agreement.agreement_installments ?? [])].sort(
    (a, b) => a.installment_number - b.installment_number
  );
  const state = familyAgreementState(agreement.status, signatures.map((s) => s.signer_role));
  const { label, detail, tone } = FAMILY_AGREEMENT_STATES[state];
  const signedOn = (role: string) => {
    const signature = signatures.find((s) => s.signer_role === role);
    return signature ? `Signed ${formatDate(signature.signed_at)}` : "Not signed";
  };

  return (
    <div className="space-y-6">
      <SummaryPanel
        headingId="agreement-status"
        icon="sign"
        tone={tone}
        tinted={state !== "voided"}
        label="Status"
        title={label}
        detail={detail}
        action={
          state === "needs_signature" ? (
            <LinkButton href="#sign-agreement" icon="sign" className="xl:hidden">Go to signature</LinkButton>
          ) : state === "completed" ? (
            <LinkButton href="/family-documents" icon="documents" variant="outline">Open Documents</LinkButton>
          ) : undefined
        }
        facts={[
          { label: "Sent", value: formatDate(agreement.sent_at) },
          ...(agreement.total_fee_cents !== null
            ? [{ label: "Total fee", value: formatCents(agreement.total_fee_cents) }]
            : []),
          ...SIGNERS.map((signer) => ({ label: `${signer.label} signature`, value: signedOn(signer.role) })),
        ]}
      />

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <SectionCard title="Agreement" icon="documents" headingId="agreement-text" className="min-w-0">
          <div className="max-w-prose">
            <AgreementBody source={agreement.body_snapshot} />
          </div>
          <p className="mt-6 border-t border-gray-200 pt-3 text-[11px] text-gray-500 [overflow-wrap:anywhere]">
            Document integrity hash (SHA-256): {agreement.document_hash}
          </p>
        </SectionCard>

        <div className="min-w-0 space-y-6">
          {agreement.total_fee_cents !== null && (
            <SectionCard title="Fee and payments" icon="billing" headingId="agreement-fee">
              <p className="flex items-baseline justify-between gap-3 text-sm text-gray-700">
                Total engagement fee
                <span className="text-lg font-bold tabular-nums text-ink-900">
                  {formatCents(agreement.total_fee_cents)}
                </span>
              </p>
              {installments.length > 0 && (
                <ul className="mt-3 divide-y divide-gray-100 border-t border-gray-200">
                  {installments.map((line) => (
                    <li key={line.installment_number} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                      <span className="min-w-0">
                        <span className="block font-medium text-gray-900">{line.label}</span>
                        {line.due_on && <span className="meta block">Due {formatDate(line.due_on)}</span>}
                      </span>
                      <span className="font-semibold tabular-nums text-gray-900">{formatCents(line.amount_cents)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          )}

          {signatures.length > 0 && (
            <SectionCard title="Signatures" icon="approve" tone="emerald" headingId="agreement-signatures">
              <ul className="row-list">
                {SIGNERS.map(({ role, label: party }) => {
                  const signature = signatures.find((s) => s.signer_role === role);
                  return (
                    <li key={role} className="list-row flex-nowrap justify-start gap-x-3" data-done={!!signature}>
                      <Icon name={signature ? "check" : "due"} className={cn("h-4 w-4", signature ? "text-success-700" : "text-gray-500")} />
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-gray-900 [overflow-wrap:anywhere]">
                          {signature?.signed_name ?? "Not signed yet"}
                        </span>
                        <span className="meta block">
                          {party}{signature && ` · ${formatDate(signature.signed_at)}`}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </SectionCard>
          )}

          {state === "needs_signature" && (
            <div className="xl:sticky xl:top-6">
              <PortalSignForm agreementId={agreement.id} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
