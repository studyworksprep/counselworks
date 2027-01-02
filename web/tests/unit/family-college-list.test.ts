import { describe, expect, it, vi } from "vitest";
import { familyListEntry, summarizeFamilyList, type FamilyCollege, type FamilyCollegeSource } from "@/lib/colleges/family-list";
import { discoveryRank } from "@/lib/colleges/rankings/discovery";

vi.mock("@/lib/colleges/rankings/discovery", () => ({ discoveryRank: vi.fn(() => null) }));

const college = (over: Partial<FamilyCollege> = {}): FamilyCollege => ({
  id: "c", name: "Elm College", city: "Elm", state_region: "OH", acceptance_rate: 0.4, sat_avg: 1300, act_avg: 29,
  undergraduate_size: 2000, tuition_in_state: 50000, tuition_out_state: 50000, net_price_avg: 20000, graduation_rate: 0.8,
  retention_rate: 0.9, earnings_median_10yr: 60000, institution_type: "private_nonprofit", locale_type: "town",
  scorecard_id: 100001, ...over,
});
const item = (over: Partial<FamilyCollegeSource> = {}): FamilyCollegeSource => ({
  id: "sc", student_id: "s", category: "target", round_type: "ea", intended_major: null, status: "researching",
  colleges: college(), ...over,
});

describe("family college list", () => {
  it("looks up the exact campus and never falls back to a legacy position", () => {
    const source = item({ colleges: [{ ...college(), usnews_national_rank: 12 } as FamilyCollege] });
    expect(familyListEntry(source)!.row.rank).toBeNull();
    expect(discoveryRank).toHaveBeenCalledWith(100001);
  });

  it("never carries the student's private research, even if a row brings it", () => {
    const { row } = familyListEntry({ ...item(), private_interest: 5, open_questions: "secret" } as FamilyCollegeSource)!;
    expect(row).toMatchObject({ interest: null, questions: "", application: null, position: null });
    expect(JSON.stringify(row)).not.toContain("secret");
  });

  it("shows a college without a category as unclassified, not as a target", () => {
    expect(familyListEntry(item({ category: null }))!.row.category).toBe("unclassified");
    expect(familyListEntry(item({ colleges: null }))).toBeNull();
  });

  it("summarizes applying, known net prices and balance", () => {
    const items = [
      item({ status: "applied" }),
      item({ id: "2", status: "applying", category: "reach", colleges: [college({ net_price_avg: 41000 })] }),
      item({ id: "3", colleges: college({ net_price_avg: null }) }),
    ];
    const summary = summarizeFamilyList(items, items.map((i) => familyListEntry(i)!.row));
    expect(summary).toMatchObject({
      total: 3, applying: 2, netPrice: { low: 20000, high: 41000, known: 2 }, counts: { target: 2, reach: 1 },
    });
    expect(summarizeFamilyList([], []).netPrice).toBeNull();
  });
});
