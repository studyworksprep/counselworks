import { notFound } from "next/navigation";
import { PageShell } from "@/components/layout/page-shell";
import { ArrowLink } from "@/components/ui/arrow-link";
import { getPortalAgreementById } from "@/lib/db/queries";
import { AgreementView } from "./agreement-view";

interface Props {
  params: Promise<{ id: string }>;
}

/**
 * Family-portal agreement review & signing page (fix plan 10.1). Shows the
 * exact immutable text being signed, the execution state, and the
 * consent + typed-signature form.
 */
export default async function FamilyAgreementPage({ params }: Props) {
  const { id } = await params;
  const agreement = await getPortalAgreementById(id);
  if (!agreement) return notFound();

  return (
    <PageShell title={agreement.title} description="Service agreement">
      <ArrowLink back href="/family-billing" className="mb-5">Billing &amp; agreements</ArrowLink>
      <AgreementView agreement={agreement} />
    </PageShell>
  );
}
