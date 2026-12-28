import { describe, expect, it } from "vitest";
import { publicFirmBrand } from "@/components/brand/public-page-header";
import { FAMILY_AGREEMENT_STATES, signingLinkDetail } from "@/lib/agreements/family-status";

const who = { email: "pat@example.com", hasInvoices: false };

describe("signing link wording", () => {
  it("never sends an account-less reader to the portal's Documents", () => {
    for (const state of ["needs_signature", "waiting_on_firm", "completed"] as const) {
      expect(signingLinkDetail(state, who)).not.toContain("Documents");
    }
    expect(FAMILY_AGREEMENT_STATES.completed.detail).toContain("Documents");
  });

  it("points to the invoices only when there are some", () => {
    expect(signingLinkDetail("completed", who)).toContain("emailed to pat@example.com");
    expect(signingLinkDetail("completed", who)).not.toContain("invoices");
    expect(signingLinkDetail("completed", { ...who, hasInvoices: true })).toContain("Your invoices are below.");
  });
});

describe("public page branding", () => {
  it("keeps a firm's own logo and color", () => {
    const own = { name: "Studyworks", logoUrl: "https://example.com/l.png", primaryColor: "#123456" };
    expect(publicFirmBrand(own)).toEqual({ logoUrl: own.logoUrl, primaryColor: own.primaryColor });
  });

  it("falls back to the built-in brand for Studyworks only", () => {
    const unset = { logoUrl: null, primaryColor: null };
    expect(publicFirmBrand({ name: "Study Works", ...unset }).logoUrl).toBe("/studyworks-logo.svg");
    expect(publicFirmBrand({ name: "Lakeside", ...unset })).toEqual(unset);
  });
});
