import { PageShell } from "@/components/layout/page-shell";
import { getBillingTodayIso, getPortalAgreements, getPortalInvoices } from "@/lib/db/queries";
import { BillingView } from "./billing-view";

export default async function FamilyBillingPage() {
  const [invoices, agreements, todayIso] = await Promise.all([
    getPortalInvoices(), getPortalAgreements(), getBillingTodayIso(),
  ]);

  return (
    <PageShell title="Billing & agreements" description="Your household's invoices and service agreements">
      <BillingView invoices={invoices} agreements={agreements} todayIso={todayIso} />
    </PageShell>
  );
}
