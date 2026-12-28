import Link from "next/link";
import { AgreementView } from "@/components/agreements/agreement-view";
import type { SignAgreementAction } from "@/components/agreements/sign-agreement-form";
import { FirmTheme } from "@/components/brand/firm-theme";
import { PublicPageHeader, publicFirmBrand } from "@/components/brand/public-page-header";
import { Alert } from "@/components/ui/alert";
import { familyAgreementState, signingLinkDetail } from "@/lib/agreements/family-status";
import type { SigningLinkContext } from "@/lib/agreements/signing-link";
import { formatDate } from "@/lib/utils";

/**
 * The agreement as the emailed link shows it: the firm's branding around the
 * same agreement view the family portal uses, with the invoices to pay once
 * everyone has signed.
 */
export function SigningView({
  link,
  sign,
  payment,
  invoices,
}: {
  link: Pick<SigningLinkContext, "agreement" | "firm" | "recipient" | "householdName" | "invoices" | "onlinePaymentAvailable">;
  sign: SignAgreementAction;
  /** How the visitor came back from Checkout, if they did. */
  payment?: string;
  /** The invoice list, rendered by the page. */
  invoices: React.ReactNode;
}) {
  const { agreement, firm, recipient, householdName } = link;
  const brand = publicFirmBrand(firm);
  const state = familyAgreementState(agreement.status, agreement.signatures.map((s) => s.signer_role));
  const hasInvoices = link.invoices.length > 0;

  return (
    <FirmTheme primaryColor={brand.primaryColor}>
      <div className="h-1.5 bg-primary-900" />
      <main className="mx-auto max-w-6xl px-4 pb-10 sm:px-6 lg:px-8">
        <PublicPageHeader firmName={firm.name} logoUrl={brand.logoUrl} note="Private agreement" />

        <div className="py-6 sm:py-8">
          <p className="eyebrow">Service agreement</p>
          <h1 className="mt-1 text-2xl font-bold leading-tight text-ink-900 sm:text-3xl">{agreement.title}</h1>
          <p className="meta mt-1.5">
            For {householdName} · sent {formatDate(agreement.sent_at)}
          </p>
        </div>

        {payment === "submitted" && (
          <Alert variant="success" className="mb-6">
            Payment submitted. The invoice will show as paid once the payment is confirmed, usually within a few seconds.
          </Alert>
        )}
        {payment === "canceled" && (
          <Alert variant="info" className="mb-6">Payment canceled. The invoice is unchanged.</Alert>
        )}

        <AgreementView
          agreement={agreement}
          sign={sign}
          detail={signingLinkDetail(state, { email: recipient.email, hasInvoices })}
        >
          {hasInvoices && (
            <div className="space-y-3">
              {invoices}
              {state === "completed" && !link.onlinePaymentAvailable && (
                <p className="callout callout-info">
                  {firm.name} hasn&apos;t enabled online payment yet. They will let you know how to pay.
                </p>
              )}
            </div>
          )}
        </AgreementView>

        <footer className="mt-8 border-t border-gray-200 pt-6 text-center text-xs leading-relaxed text-gray-600">
          <p>
            This page is private to <span className="break-all">{recipient.email}</span>. Please don&apos;t forward the link.
          </p>
          <p className="mt-1">
            Already have a family portal account?{" "}
            <Link href="/sign-in" className="link">Sign in</Link>.
          </p>
        </footer>
      </main>
    </FirmTheme>
  );
}
