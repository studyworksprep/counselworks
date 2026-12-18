import { describe, expect, it } from "vitest";
import { displayCategory, inAdmitRateRange, listGuidance } from "@/lib/colleges/list-guidance";
import { balanceHref, parseBalanceFocus, researchBackLink } from "@/lib/colleges/research-links";

function guide(...categories: (string | null)[]) {
  return listGuidance(categories.map((category) => ({ category })));
}

describe("student list balance", () => {
  it("groups counselor categories for guidance without changing the display labels", () => {
    const guidance = guide("reach", "reach", "reach", "reach", "reach", "far_reach", "target", "target");
    expect(guidance?.message).toContain("6 of your 8");
    expect(guidance?.message).toContain("2 target schools and no likely or safety");
    expect(guidance?.focus).toBe("broader");
    expect(guide("far_reach", "target", "safety")).toBeNull();
    expect(displayCategory("far_reach")).toBe("far_reach");
    expect(displayCategory("safety")).toBe("safety");
  });

  it("waits for three schools and respects the strict reach concentration threshold", () => {
    expect(guide()).toBeNull();
    expect(guide("reach", "far_reach")).toBeNull();
    expect(guide("reach", "reach", "reach", "target", "safety")).toBeNull();
    expect(guide("reach", "reach", "reach", "far_reach", "target", "likely")?.focus).toBe("broader");
    expect(guide("target", "target", "target")?.message).not.toContain("Reach");
  });

  it("prioritizes missing likely schools, then looks for a target gap", () => {
    expect(guide("reach", "reach", "far_reach")?.focus).toBe("broader");
    expect(guide("reach", "likely", "safety")?.focus).toBe("middle");
    expect(guide("target", "target", "likely")).toBeNull();
  });

  it("never invents a category or announces a gap with incomplete classifications", () => {
    for (const unknown of [null, "", "pending", "constructor"]) {
      expect(displayCategory(unknown)).toBe("unclassified");
      expect(guide("reach", "reach", "target", unknown)?.focus).toBeNull();
    }
  });

  it("uses published rates at the band boundaries and rejects invalid or missing rates", () => {
    for (const value of [null, NaN, -1, 0.2499, 1.01, Infinity]) {
      expect(inAdmitRateRange(value, "broader")).toBe(false);
      expect(inAdmitRateRange(value, "middle")).toBe(false);
    }
    for (const value of [0.25, 0.6, 0.6001, 1]) {
      expect(inAdmitRateRange(value, "broader")).toBe(value > 0.6);
      expect(inAdmitRateRange(value, "middle")).toBe(value <= 0.6);
    }
  });

  it("rebuilds only valid balance destinations and gives catalog searches precedence", () => {
    for (const focus of ["broader", "middle"] as const) {
      const url = balanceHref(focus);
      expect(parseBalanceFocus(focus)).toBe(focus);
      expect(researchBackLink(url)).toBe(url);
      expect(researchBackLink(`/student-explore?balance=${focus}&from=//bad.invalid`)).toBe(url);
    }
    expect(parseBalanceFocus(["middle", "broader"])).toBeUndefined();
    expect(researchBackLink("/student-explore?balance=middle&balance=broader")).toBe("/student-explore");
    expect(researchBackLink("/student-explore?balance=other")).toBe("/student-explore");
    expect(researchBackLink("/student-explore?balance=middle&q=UF")).toBe("/student-explore?page=1&q=UF#search-colleges");
  });
});
