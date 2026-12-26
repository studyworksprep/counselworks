import Link from "next/link";
import { InvoicesCard } from "@/components/billing/invoices-card";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { SummaryPanel } from "@/components/cards/summary-panel";
import { DownloadButton } from "@/components/documents/download-button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { LinkButton } from "@/components/ui/link-button";
import { StatusChip } from "@/components/ui/status-chip";
import { FAMILY_AGREEMENT_STATES, familyAgreementState } from "@/lib/agreements/family-status";
import { formatCents } from "@/lib/agreements/schedule";
import { summarizeReceivables } from "@/lib/billing/aging";
import type { AgreementSummary, InvoiceSummary } from "@/lib/db/queries";
import { formatDate } from "@/lib/utils";

const agreementHref = (id: string) => `/family-agreements/${id}`;

function AgreementFacts({ agreement }: { agreement: AgreementSummary }) {
  return (
    <p className="meta mt-0.5">
      Sent {formatDate(agreement.sent_at)}
      {agreement.total_fee_cents !== null && ` · ${formatCents(agreement.total_fee_cents)}`}
    </p>
  );
}

/** The household's money and paperwork: what to sign, what is owed, the record. */
export function BillingView({
  invoices,
  agreements,
  todayIso,
}: {
  invoices: InvoiceSummary[];
  agreements: AgreementSummary[];
  todayIso: string;
}) {
  const balance = summarizeReceivables(invoices, todayIso);
  const next = invoices
    .filter((inv) => inv.status === "open" && inv.balance_cents > 0 && inv.due_on >= todayIso)
    .sort((a, b) => a.due_on.localeCompare(b.due_on))[0];
  const stateOf = (a: AgreementSummary) => familyAgreementState(a.status, a.signed_roles);
  const toSign = agreements.filter((a) => stateOf(a) === "needs_signature");
  const others = agreements.filter((a) => stateOf(a) !== "needs_signature");

  return (
    <div className="space-y-6">
      {toSign.length > 0 && (
        <SectionCard title="Waiting for your signature" icon="sign" tone="amber" headingId="agreements-to-sign">
          <ul className="row-list">
            {toSign.map((agreement) => (
              <li key={agreement.id} className="list-row border-warning-200 bg-warning-50/50 py-3">
                <div className="min-w-0 flex-1 basis-48">
                  <p className="text-sm font-semibold text-gray-900 [overflow-wrap:anywhere]">{agreement.title}</p>
                  <AgreementFacts agreement={agreement} />
                </div>
                <LinkButton href={agreementHref(agreement.id)} icon="sign" size="sm">
                  Review &amp; sign
                </LinkButton>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      {invoices.length > 0 && (
        <SummaryPanel
          headingId="balance-due"
          icon="billing"
          tone={balance.overdue_cents > 0 ? "problem" : balance.open_cents > 0 ? "active" : "done"}
          label="Balance due"
          title={<span className="font-sans tabular-nums" data-testid="invoices-balance">{formatCents(balance.open_cents)}</span>}
          detail={
            balance.open_count === 0
              ? "You're all paid up."
              : `Across ${balance.open_count} unpaid invoice${balance.open_count === 1 ? "" : "s"}`
          }
          facts={[
            ...(balance.overdue_cents > 0
              ? [{
                  label: "Overdue",
                  value: <span className="text-danger-700">{formatCents(balance.overdue_cents)}</span>,
                }]
              : []),
            {
              label: "Next payment",
              value: next ? `${formatCents(next.balance_cents)} on ${formatDate(next.due_on)}` : "None scheduled",
            },
            { label: "Paid so far", value: formatCents(balance.paid_cents) },
            ...(balance.credited_cents > 0
              ? [{ label: "Credits", value: formatCents(balance.credited_cents) }]
              : []),
          ]}
        />
      )}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          {invoices.length > 0 ? (
            <InvoicesCard invoices={invoices} canPay todayIso={todayIso} showBalance={false} />
          ) : (
            <SectionCard title="Invoices" icon="billing" headingId="invoices">
              <EmptyState
                icon={<Icon name="billing" className="h-6 w-6" />}
                title="No invoices yet"
                description="Invoices appear here once a service agreement with a fee is fully signed."
              />
            </SectionCard>
          )}
        </div>

        <SectionCard title="Service agreements" icon="documents" headingId="service-agreements" className="min-w-0">
          {others.length > 0 ? (
            <ul className="row-list">
              {others.map((agreement) => {
                const state = FAMILY_AGREEMENT_STATES[stateOf(agreement)];
                return (
                  <li key={agreement.id} className="list-row py-3">
                    <div className="min-w-0 flex-1 basis-40">
                      <Link
                        href={agreementHref(agreement.id)}
                        className="text-sm font-semibold text-gray-900 [overflow-wrap:anywhere] hover:text-primary-700 hover:underline"
                      >
                        {agreement.title}
                      </Link>
                      <AgreementFacts agreement={agreement} />
                    </div>
                    <StatusChip tone={state.tone}>{state.label}</StatusChip>
                    <div className="flex basis-full flex-wrap gap-2">
                      <LinkButton href={agreementHref(agreement.id)} size="sm" variant="outline" icon="preview">
                        View
                      </LinkButton>
                      {agreement.signed_document_id && (
                        <DownloadButton documentId={agreement.signed_document_id} title={`${agreement.title} (signed)`} />
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <SectionEmpty>
              {toSign.length > 0 ? "Agreements you have signed will be listed here." : "No agreements yet."}
            </SectionEmpty>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
