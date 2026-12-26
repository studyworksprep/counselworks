import { describe, expect, it } from "vitest";
import { familyAgreementState } from "@/lib/agreements/family-status";

describe("familyAgreementState", () => {
  it("asks the family to sign until they have, whoever signed first", () => {
    expect(familyAgreementState("sent", [])).toBe("needs_signature");
    expect(familyAgreementState("partially_signed", ["firm"])).toBe("needs_signature");
    expect(familyAgreementState("partially_signed", ["family"])).toBe("waiting_on_firm");
  });
  it("never offers to sign a finished or voided agreement", () => {
    expect(familyAgreementState("completed", ["family", "firm"])).toBe("completed");
    expect(familyAgreementState("voided", [])).toBe("voided");
  });
});
