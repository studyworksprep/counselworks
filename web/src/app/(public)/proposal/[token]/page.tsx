import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FirmTheme } from "@/components/brand/firm-theme";
import { PublicPageHeader, publicFirmBrand } from "@/components/brand/public-page-header";
import { Badge } from "@/components/ui/badge";
import { ProposalDocument } from "@/components/proposals/proposal-document";
import { loadProposalLink } from "@/lib/proposals/public-link";
import { approveProposalByToken, rejectProposalByToken } from "@/lib/actions/public-proposal";
import { formatLongDate } from "@/lib/proposals/terms";
import { ProposalApproveForm } from "./approve-form";

interface Props { params: Promise<{ token: string }> }

export const metadata: Metadata = {
  title: "Your proposal | Review & respond",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** Secret-token page: no account is required, and no other client's data is exposed. */
export default async function PublicProposalPage({ params }: Props) {
  const { token } = await params;
  const link = await loadProposalLink(token);
  if (!link) return notFound();
  const { view, firm, author } = link;
  const approve = approveProposalByToken.bind(null, token, link.termsFingerprint);
  const reject = rejectProposalByToken.bind(null, token, link.termsFingerprint);
  const brand = publicFirmBrand(firm);

  return (
    <FirmTheme primaryColor={brand.primaryColor}>
      <main className="min-h-screen bg-[#f7f6f2]">
        <div className="h-1.5 bg-primary-900" />
        <div className="mx-auto max-w-4xl px-4 pb-10 sm:px-6 lg:px-8">
          <PublicPageHeader firmName={firm.name} logoUrl={brand.logoUrl} note="Private proposal" />

          <section className="py-8 sm:py-10">
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary-700">A plan for the next chapter</p>
              <Badge variant={link.status === "approved" ? "success" : link.status === "rejected" ? "danger" : link.expired ? "warning" : "primary"}>
                {link.status === "approved" ? "Approved" : link.status === "rejected" ? "Rejected" : link.expired ? "Expired" : "Prepared for your family"}
              </Badge>
            </div>
            <h1 className="font-serif text-3xl leading-tight tracking-tight text-primary-900 sm:text-4xl lg:text-5xl">{view.title}</h1>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-gray-600 sm:text-base">Explore your proposed plan. If it feels right, give us the go-ahead to prepare a separate service agreement for your review.</p>
          </section>

          {link.status === "approved" && (
            <section className="mb-6 rounded-xl border border-success-200 bg-success-50 p-6 text-sm leading-relaxed text-success-900" aria-label="Proposal approval">
              <h2 className="section-title">Approved{link.approvedOn ? ` on ${formatLongDate(link.approvedOn)}` : ""} — thank you!</h2>
              <p className="mt-2 font-semibold">Your proposal approval is recorded. No contract has been signed by approving this proposal.</p>
              <p className="mt-2">{link.agreementIssued ? `Your service agreement has been emailed to ${link.parentEmail}. Signing it is the final step.` : `${firm.name} will email the service agreement to ${link.parentEmail} for signature. Services begin once it is signed.`}</p>
            </section>
          )}
          {link.status === "rejected" && (
            <section className="mb-6 rounded-xl border border-warning-200 bg-warning-50 p-6" aria-label="Proposal rejection">
              <h2 className="section-title">Proposal rejected</h2>
              <p className="mt-2 text-sm leading-relaxed text-gray-700">Your feedback has been saved for {author?.name ?? firm.name} to review. They can send you a revised proposal.</p>
              <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-warning-900">Your feedback{link.rejectedOn ? ` · ${formatLongDate(link.rejectedOn)}` : ""}</p>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-gray-800">{link.rejectionComment}</p>
            </section>
          )}
          {link.expired && <p className="mb-6 rounded-xl bg-warning-50 px-4 py-3 text-sm text-warning-800">This proposal expired on {formatLongDate(view.validUntil)}. Please contact {author?.name ?? firm.name} for an updated proposal.</p>}

          <ProposalDocument view={view} />
          {link.status === "sent" && !link.expired && <div className="mt-7"><ProposalApproveForm approve={approve} reject={reject} firmName={firm.name} parentFirstName={view.parentFirstName} paymentOptions={view.paymentOptions} /></div>}

          <footer className="mt-8 border-t border-gray-200 pt-6 text-center text-xs leading-relaxed text-gray-600">
            {author && <p className="mb-2">Questions? Contact {author.name} at <a href={`mailto:${author.email}`} className="break-all font-medium text-primary-700 underline underline-offset-2">{author.email}</a>.</p>}
            <p>This page is private to <span className="break-all">{link.parentEmail}</span> — please don&apos;t forward the link.</p>
          </footer>
        </div>
      </main>
    </FirmTheme>
  );
}
