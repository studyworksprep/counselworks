import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { InvoicesCard } from "@/components/billing/invoices-card";
import { loadSigningLink } from "@/lib/agreements/signing-link";
import { payInvoiceByToken, signAgreementByToken } from "@/lib/actions/public-agreement";
import { SigningView } from "./signing-view";

interface Props {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ payment?: string }>;
}

export const metadata: Metadata = {
  title: "Your agreement | Review & sign",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/**
 * Secure signing link (fix plan 12.7): the household reviews, signs, and
 * pays with no portal account. Authenticated by the token alone; an
 * unknown, voided, or rotated token is a plain 404. Everything rendered
 * here is the recipient's own agreement — the same text, fee schedule,
 * signatures, and invoices the family portal shows.
 */
export default async function PublicSigningPage({ params, searchParams }: Props) {
  const [{ token }, { payment }] = await Promise.all([params, searchParams]);
  const link = await loadSigningLink(token);
  if (!link) return notFound();

  // Bound server actions: the client never sees the token as a prop it
  // could swap — the token travels inside the action closure.
  return (
    <SigningView
      link={link}
      sign={signAgreementByToken.bind(null, token)}
      payment={payment}
      invoices={
        <InvoicesCard
          todayIso={link.todayIso}
          invoices={link.invoices}
          canPay={link.agreement.status === "completed" && link.onlinePaymentAvailable}
          pay={payInvoiceByToken.bind(null, token)}
          showDownloads={false}
        />
      }
    />
  );
}
