import type { StatusTone } from "@/lib/constants/tones";

/**
 * Where an agreement stands for the household, from the stored status and
 * who has signed. One wording for the billing page and the signing page.
 */
export type FamilyAgreementState = "needs_signature" | "waiting_on_firm" | "completed" | "voided";

export const FAMILY_AGREEMENT_STATES: Record<
  FamilyAgreementState,
  { label: string; detail: string; tone: StatusTone }
> = {
  needs_signature: {
    label: "Your signature is needed",
    detail: "Read the agreement, then sign it on this page.",
    tone: "attention",
  },
  waiting_on_firm: {
    label: "Waiting on the firm",
    detail: "You've signed. Waiting for the firm's countersignature.",
    tone: "active",
  },
  completed: {
    label: "Fully signed",
    detail: "This agreement is fully executed. The signed PDF is available under Documents.",
    tone: "done",
  },
  voided: {
    label: "Voided",
    detail: "This agreement was voided by the firm and can no longer be signed.",
    tone: "neutral",
  },
};

export function familyAgreementState(status: string, signedRoles: readonly string[]): FamilyAgreementState {
  if (status === "completed") return "completed";
  if (status === "voided") return "voided";
  return signedRoles.includes("family") ? "waiting_on_firm" : "needs_signature";
}

/** The same states in the words of the emailed signing link, whose reader may have no portal account. */
export function signingLinkDetail(
  state: FamilyAgreementState,
  { email, hasInvoices }: { email: string; hasInvoices: boolean }
): string {
  if (state === "waiting_on_firm") {
    return "Thanks, your signature is recorded. Waiting for the firm to countersign. You'll get an email once it's fully signed.";
  }
  if (state === "completed") {
    return `This agreement is fully executed. A signed copy has been emailed to ${email}.${hasInvoices ? " Your invoices are below." : ""}`;
  }
  return FAMILY_AGREEMENT_STATES[state].detail;
}
