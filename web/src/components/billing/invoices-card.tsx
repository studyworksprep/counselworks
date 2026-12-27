import { SectionCard } from "@/components/cards/section-card";
import { DateTile } from "@/components/ui/date-tile";
import { Icon } from "@/components/ui/icon";
import { StatusChip } from "@/components/ui/status-chip";
import { TONE_TILE } from "@/components/ui/area-tones";
import { cn, formatDate } from "@/lib/utils";
import { formatCents } from "@/lib/agreements/schedule";
import { invoiceDisplayStatus } from "@/lib/billing/invoices";
import { summarizeReceivables } from "@/lib/billing/aging";
import {
  INVOICE_DISPLAY_LABELS,
  INVOICE_DISPLAY_TONES,
  PAYMENT_METHOD_LABELS,
} from "@/lib/constants/billing";
import type { InvoiceSummary } from "@/lib/db/queries";
import { getBillingTodayIso } from "@/lib/db/queries";
import { InvoiceDownloadButton } from "./invoice-download-button";
import { PayInvoiceButton, type PayInvoiceAction } from "./pay-invoice-button";
import { InvoiceAdjustmentActions } from "./invoice-adjustment-actions";

/**
 * Invoice list (fix plan 12.3/12.5 + post-plan adjustments), shared by the
 * staff family page, the family portal, and the secure signing link.
 * Render only when invoices exist — a family without fee terms has no
 * billing surface, not an empty one. Each row is a small ledger: face
 * value, what has been paid or credited, the remaining balance, and a
 * history of every payment and credit. Unpaid invoices lead, by due date;
 * settled and void ones follow. The status chip is derived
 * (`invoiceDisplayStatus`): "Partially paid" and "Overdue" are never
 * stored. `canPay` is set only on the parent-facing surfaces; `canAdjust`
 * only on the staff Billing page for owners/admins (`manage_billing`).
 * The header (unless `showBalance` is off) carries the household's balance from the same aging helper
 * the staff AR report uses, so both parties read one number.
 */
export async function InvoicesCard({
  invoices,
  canPay = false,
  pay,
  showDownloads = true,
  canAdjust = false,
  todayIso,
  showBalance = true,
}: {
  invoices: InvoiceSummary[];
  canPay?: boolean;
  /** Token-bound pay action for the secure signing link (12.7). */
  pay?: PayInvoiceAction;
  /**
   * PDF downloads need a signed-in document reader; the account-less
   * signing link hides them (the receipt email is the household's record).
   */
  showDownloads?: boolean;
  /** Staff owner/admin: record payments, credit, void. */
  canAdjust?: boolean;
  /** The private signing link supplies its own firm's date without a session. */
  todayIso?: string;
  /** Off where the page already leads with the balance. */
  showBalance?: boolean;
}) {
  if (invoices.length === 0) return null;
  const today = todayIso ?? await getBillingTodayIso();
  const balance = summarizeReceivables(invoices, today);
  const unpaid = invoices
    .filter((inv) => inv.status === "open")
    .sort((a, b) => a.due_on.localeCompare(b.due_on));
  const settled = invoices.filter((inv) => inv.status !== "open");
  const groups = [
    { label: "Unpaid", rows: unpaid },
    { label: "Settled", rows: settled },
  ].filter((group) => group.rows.length > 0);

  const row = (inv: InvoiceSummary) => {
    const display = invoiceDisplayStatus(inv, today);
    const isVoid = display === "void";
    const overdue = display === "overdue";
    const applied = inv.paid_cents > 0 || inv.credited_cents > 0;
    const historyCount = inv.payments.length + inv.credits.length;
    const hasActions =
      (showDownloads && inv.document_id) || (inv.status === "open" && (canPay || canAdjust));
    return (
      <li
        key={inv.id}
        data-testid="invoice-row"
        data-invoice-number={inv.invoice_number}
        className={cn("list-row justify-start py-3", overdue && "border-danger-200 bg-danger-50/50")}
      >
        {inv.status === "open" ? (
          <DateTile date={inv.due_on} tone={overdue ? "danger" : undefined} />
        ) : (
          <span
            aria-hidden="true"
            className={cn(
              "flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] ring-1 ring-inset",
              TONE_TILE[isVoid ? "slate" : "emerald"]
            )}
          >
            <Icon name={isVoid ? "close" : "check"} />
          </span>
        )}
        <div className="min-w-0 flex-1 basis-48">
          <p className="text-sm font-semibold text-gray-900 [overflow-wrap:anywhere]">
            {inv.invoice_number} · {inv.label}
          </p>
          <p className="meta mt-0.5">
            Due {formatDate(inv.due_on)} · issued {formatDate(inv.issued_at)}
            {inv.status === "paid" && inv.paid_at && ` · paid ${formatDate(inv.paid_at)}`}
            {isVoid && inv.voided_at && ` · voided ${formatDate(inv.voided_at)}`}
          </p>
          {isVoid && inv.void_reason && <p className="meta">Void: {inv.void_reason}</p>}
          {!isVoid && applied && (
            <p className="meta" data-testid="invoice-ledger">
              {inv.paid_cents > 0 && `${formatCents(inv.paid_cents)} paid`}
              {inv.paid_cents > 0 && inv.credited_cents > 0 && " · "}
              {inv.credited_cents > 0 && `${formatCents(inv.credited_cents)} credited`}
              {inv.status === "open" && (
                <>
                  {" · "}
                  <span className="font-semibold text-gray-900">
                    {formatCents(inv.balance_cents)} balance
                  </span>
                </>
              )}
            </p>
          )}
        </div>
        <div className="ml-15 flex items-center gap-2.5 sm:ml-0 sm:flex-col sm:items-end sm:gap-1">
          <span
            className={cn(
              "text-base font-bold tabular-nums",
              isVoid ? "text-gray-500 line-through" : "text-ink-900"
            )}
          >
            {formatCents(inv.amount_cents)}
          </span>
          <StatusChip tone={INVOICE_DISPLAY_TONES[display]}>{INVOICE_DISPLAY_LABELS[display]}</StatusChip>
        </div>
        {hasActions && (
          <div className="ml-15 flex basis-full flex-wrap items-center gap-2">
            {canPay && inv.status === "open" && (
              <PayInvoiceButton
                invoiceId={inv.id}
                balanceCents={inv.balance_cents}
                amountCents={inv.amount_cents}
                pay={pay}
              />
            )}
            {canAdjust && inv.status === "open" && (
              <InvoiceAdjustmentActions
                invoiceId={inv.id}
                invoiceNumber={inv.invoice_number}
                balanceCents={inv.balance_cents}
                paidCents={inv.paid_cents}
                todayIso={today}
              />
            )}
            {showDownloads && inv.document_id && (
              <InvoiceDownloadButton documentId={inv.document_id} />
            )}
          </div>
        )}
        {historyCount > 0 && (
          <details className="ml-15 basis-full text-xs text-gray-600">
            <summary className="cursor-pointer">History ({historyCount})</summary>
            <ul className="mt-1.5 space-y-1">
              {inv.payments.map((p) => (
                <li key={p.id}>
                  {formatDate(p.paid_at)} · {formatCents(p.amount_cents)} paid ·{" "}
                  {PAYMENT_METHOD_LABELS[p.method] ?? p.method}
                  {p.reference && ` · ${p.reference}`}
                  {p.paid_by_name && ` · by ${p.paid_by_name}`}
                  {p.recorded_by_name && ` · recorded by ${p.recorded_by_name}`}
                </li>
              ))}
              {inv.credits.map((c) => (
                <li key={c.id}>
                  {formatDate(c.created_at)} · {formatCents(c.amount_cents)} credited · {c.reason}
                  {c.created_by_name && ` · by ${c.created_by_name}`}
                </li>
              ))}
            </ul>
          </details>
        )}
      </li>
    );
  };

  return (
    <SectionCard
      title="Invoices"
      icon="billing"
      headingId="invoices"
      action={
        showBalance && (
          <p className="text-sm text-gray-600">
            Balance due{" "}
            <span className="font-semibold text-gray-900" data-testid="invoices-balance">
              {formatCents(balance.open_cents)}
            </span>
            {balance.overdue_cents > 0 && (
              <span className="ml-2 font-medium text-danger-700">
                {formatCents(balance.overdue_cents)} overdue
              </span>
            )}
            {balance.credited_cents > 0 && (
              <span className="ml-2">{formatCents(balance.credited_cents)} credited</span>
            )}
          </p>
        )
      }
    >
      <div className="space-y-5">
        {groups.map(({ label, rows }) => (
          <div key={label}>
            <h3 className="eyebrow mb-2">
              {label} <span className="tabular-nums">({rows.length})</span>
            </h3>
            <ul className="row-list">{rows.map(row)}</ul>
          </div>
        ))}
      </div>
    </SectionCard>
  );
}
