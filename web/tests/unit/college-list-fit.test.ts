import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CardFit } from "@/app/(student-portal)/student-explore/card-fit";
import { describe, expect, it } from "vitest";
import { readableResponse, validateStructuredResponse } from "@/lib/interview/conversation";
import { listProfile, parentListConflicts } from "@/lib/interview/list-profile";
import { priorityFactor, scoreCollegeWithListProfile, selectRecommendations } from "@/lib/colleges/list-fit";
import { officialSources } from "@/lib/colleges/official/manifest";
import type { OfficialFact } from "@/lib/colleges/official/types";
import { questionFor, type InterviewAnswer, type StructuredResponse } from "@/lib/interview/template";

const id = (n: number) => `b7300000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const answer = (
  key: string,
  optionIds: string[],
  importance: StructuredResponse["importance"] = "preference",
  extra: Partial<InterviewAnswer> = {},
): InterviewAnswer => ({
  id: `ans-${key}`,
  student_id: "student",
  respondent_user_id: "student-user",
  respondent_kind: "student",
  question_key: key,
  template_version: 3,
  structured_response: { version: 2, optionIds, text: "", importance },
  discussion_requested: false,
  answer: optionIds.join("\n"),
  state: "answered",
  audience: "family",
  revision: 1,
  updated_at: "2026-12-13",
  ...extra,
});
const college = (n: number, extra: Record<string, unknown> = {}) => ({
  id: id(n),
  name: `College ${n}`,
  undergraduate_size: 8000,
  locale_type: "City",
  state_region: "PA",
  institution_type: "Private nonprofit",
  acceptance_rate: 0.12,
  net_price_avg: 35000,
  graduation_rate: 0.9,
  usnews_national_rank: 21,
  earnings_median_10yr: 95000,
  ...extra,
});

describe("college-list interview validation", () => {
  it("enforces choice limits, college ids and readable v3 importance", () => {
    const fields = questionFor("LIST_FIELDS", "student")!;
    const four = { version: 2 as const, optionIds: ["cs", "engineering", "business", "economics"], text: "", importance: "preference" as const };
    expect(validateStructuredResponse(fields, four, "answered")).toMatch(/up to 3/);
    expect(validateStructuredResponse(fields, { ...four, optionIds: ["cs"] }, "answered")).toBeNull();
    const liked = questionFor("LIST_COLLEGES_LIKED", "student")!;
    expect(validateStructuredResponse(liked, { ...four, optionIds: ["not-a-college"] }, "answered")).toMatch(/college/);
    expect(validateStructuredResponse(liked, { ...four, optionIds: [id(1), id(1)] }, "answered")).toMatch(/once/);
    expect(validateStructuredResponse(liked, { ...four, optionIds: [id(1)] }, "answered")).toBeNull();
    expect(readableResponse(liked, { ...four, optionIds: [id(1)] }, { [id(1)]: "Carnegie Mellon University" })).toBe("Carnegie Mellon University");
    const size = questionFor("LIST_SIZE", "student")!;
    expect(readableResponse(size, { ...four, optionIds: ["medium"], importance: "requirement" })).toBe("5,000 to 15,000\nHow much it matters: Deal-breaker");
  });
});

describe("college-list profile", () => {
  it("uses only current, active, direct student answers", () => {
    const list = listProfile([
      answer("LIST_SIZE", ["medium"]),
      answer("LIST_FIELDS", ["cs"]), // inactive: no major status answer opens it
      answer("LIST_SETTING", ["rural"], "preference", { respondent_kind: "parent" }),
      answer("LIST_GREEK", ["join"], "preference", { state: "declined" }),
      answer("FIT_SIZE", ["large"], "preference", { template_version: 2 }),
    ]);
    expect(Object.keys(list.answers)).toEqual(["LIST_SIZE"]);
  });
});

describe("college-list scoring", () => {
  it("scores known catalog data, weights by priority and explains every line", () => {
    const list = listProfile([
      answer("LIST_SIZE", ["medium", "large"], "important"),
      answer("LIST_SETTING", ["college_town"]),
      answer("LIST_PRIORITIES", ["academics", "size", "location"]),
    ]);
    const city = scoreCollegeWithListProfile(null, college(1), list, null);
    const remoteTown = scoreCollegeWithListProfile(null, college(2, { locale_type: "Town" }), list, null);
    const suburb = scoreCollegeWithListProfile(null, college(3, { locale_type: "Suburb" }), list, null);
    // A college town is never assumed from "Town" or "City": it is checked.
    expect(city.fitComparisons.find((c) => c.questionKey === "LIST_SETTING")?.status).toBe("verify");
    expect(remoteTown.fitComparisons.find((c) => c.questionKey === "LIST_SETTING")?.status).toBe("verify");
    expect(suburb.fitComparisons.find((c) => c.questionKey === "LIST_SETTING")?.status).toBe("mismatch");
    // Size is the second priority: 14 × 1.25.
    expect(city.fitComparisons.find((c) => c.questionKey === "LIST_SIZE")?.points).toBe(18);
    expect(city.score - remoteTown.score).toBe(0);
    expect(suburb.score).toBeLessThan(city.score);
    expect(priorityFactor(["academics"], "academics")).toBe(1.5);
  });

  it("removes a college only on a known deal-breaker mismatch or the student's own rule-out", () => {
    const list = listProfile([
      answer("LIST_REGIONS_AVOID", ["south"], "requirement"),
      answer("LIST_TYPE", ["public"], "requirement"),
      answer("LIST_COLLEGES_RULED_OUT", [id(9)]),
    ]);
    expect(scoreCollegeWithListProfile(null, college(4, { state_region: "GA", institution_type: "Public" }), list, null).excludedReasons[0]).toMatch(/avoid/);
    expect(scoreCollegeWithListProfile(null, college(5, { institution_type: "Private nonprofit" }), list, null).excludedReasons).toHaveLength(1);
    // Missing data is never a mismatch.
    expect(scoreCollegeWithListProfile(null, college(6, { state_region: null, institution_type: null }), list, null).excludedReasons).toEqual([]);
    expect(scoreCollegeWithListProfile(null, college(9, { institution_type: "Public", state_region: "PA" }), list, null).excludedReasons[0]).toMatch(/ruled this college out/);
  });

  it("checks majors and campus life per college instead of guessing, and keeps named colleges", () => {
    const list = listProfile([
      answer("LIST_MAJOR_STATUS", ["set"]),
      answer("LIST_FIELDS", ["cs"], "requirement"),
      answer("LIST_GREEK", ["join"], "important"),
      answer("LIST_COLLEGES_LIKED", [id(7)]),
    ]);
    const result = scoreCollegeWithListProfile(null, college(7), list, null);
    expect(result.namedByStudent).toBe(true);
    expect(result.excludedReasons).toEqual([]);
    const checks = result.fitComparisons.filter((c) => c.status === "verify").map((c) => c.questionKey);
    expect(checks).toEqual(expect.arrayContaining(["LIST_FIELDS", "LIST_GREEK"]));
    expect(result.fitComparisons.every((c) => c.status !== "verify" || c.points === 0)).toBe(true);
  });

  it("uses the family's home state for in-state publics and replaces duplicate profile fields", () => {
    const list = listProfile([answer("LIST_TYPE", ["in_state"]), answer("LIST_REGIONS", ["mid_atlantic"])]);
    const profile = { geographic_preferences: ["CA"], target_school_type: "Private" };
    const inState = scoreCollegeWithListProfile(profile, college(8, { institution_type: "Public" }), list, "PA");
    expect(inState.fitComparisons.find((c) => c.questionKey === "LIST_TYPE")?.status).toBe("match");
    expect(inState.factors).not.toContain("Matches geographic preference");
    expect(scoreCollegeWithListProfile(profile, college(8, { institution_type: "Public" }), list, null).fitComparisons.find((c) => c.questionKey === "LIST_TYPE")?.status).toBe("unknown");
  });

  it("uses one modest SAT or ACT signal and explains the stronger one", () => {
    const list = listProfile([answer("LIST_PRIORITIES", ["academics"])]);
    const campus = { id: id(1), sat_avg: 1250, act_avg: 26 };
    const onlySAT = scoreCollegeWithListProfile({ sat_score: 1300 }, campus, list, null);
    const both = scoreCollegeWithListProfile({ sat_score: 1300, act_score: 26 }, campus, list, null);
    expect(both).toEqual(onlySAT);
    expect(both.score).toBe(6);
    expect(both.factors).toEqual([expect.stringContaining("SAT average")]);
    const strongerACT = scoreCollegeWithListProfile({ sat_score: 1370, act_score: 28 }, campus, list, null);
    expect(strongerACT.score).toBe(4);
    expect(strongerACT.factors).toEqual([expect.stringContaining("ACT average")]);
    for (const profile of [null, { sat_score: 1600, act_score: 18 }]) {
      expect(scoreCollegeWithListProfile(profile, campus, list, null)).toMatchObject({ score: 0, factors: [] });
    }
    expect(scoreCollegeWithListProfile({ sat_score: 1300 }, { id: id(2) }, list, null))
      .toMatchObject({ score: 0, factors: [] });
  });

  it("leaves reputation for research even as the student's first choice", () => {
    const score = (priorities: string[], rank: number | null) => scoreCollegeWithListProfile(
      null, { id: id(1), usnews_national_rank: rank },
      listProfile([answer("LIST_PRIORITIES", priorities)]), null
    );
    expect(score(["cost", "academics", "size"], 1)).toEqual(score(["cost", "academics", "size"], null));
    expect(score(["reputation"], 1)).toMatchObject({
      score: 0, factors: [], fitComparisons: [], priorities: [{ id: "reputation", points: 0 }],
    });
    expect(score(["career", "cost", "reputation"], 1).score).toBe(0);
    expect(score(["reputation"], null).score).toBe(0);
  });

  it("reverses the order when the student swaps two equally strong priorities", () => {
    const ranked = (priorities: string[]) => {
      const list = listProfile([
        answer("LIST_SIZE", ["medium"]), answer("LIST_REGIONS", ["south"]),
        answer("LIST_PRIORITIES", priorities),
      ]);
      const campuses = [college(1), college(2, { state_region: "FL", undergraduate_size: 34000 })];
      return selectRecommendations(campuses.map((c) => ({
        ...scoreCollegeWithListProfile(null, c, list, null), id: c.id,
      })), 2).map((r) => [r.id, r.score]);
    };
    expect(ranked(["size", "location"])).toEqual([[id(1), 2], [id(2), -2]]);
    expect(ranked(["location", "size"])).toEqual([[id(2), 2], [id(1), -2]]);
  });

  it("limits each priority to one adjustment per direction across related questions", () => {
    const list = listProfile([
      answer("LIST_PRIORITIES", ["location"]), answer("LIST_REGIONS", ["south"], "important"),
      answer("LIST_SETTING", ["big_city"]), answer("LIST_WEATHER", ["warm"]),
    ]);
    const emory = college(1, { scorecard_id: 139658, state_region: "GA" });
    const fit = scoreCollegeWithListProfile(null, emory, list, null);
    expect(fit.priorities).toMatchObject([{ id: "location", points: 7 }]);
    expect(fit.score).toBe(14 + 8 + 8 + 7);
    expect(scoreCollegeWithListProfile(null, college(2, { locale_type: "Rural" }), list, null).score)
      .toBe(-14 - 8 - 8 - 7);
  });

  it("gives partial credit only for a published activity on this campus and keeps required activities open", () => {
    const event: OfficialFact = { ...officialSources.find((s) => s.id === "emory-student-programming")!, checkedAt: "2026-12-21T14:00:00Z" };
    const score = (facts: OfficialFact[], required = false, pick = "big_event") =>
      scoreCollegeWithListProfile(null, college(1, { scorecard_id: 139658 }), listProfile([
        answer("LIST_SATURDAY", [pick], required ? "requirement" : "preference"),
        answer("LIST_PRIORITIES", ["social"]),
      ]), null, facts);
    const fit = score([event, event]);
    expect(fit.score).toBe(6);
    expect(fit.fitComparisons).toMatchObject([{ status: "match", reason: expect.stringContaining("Homecoming") }]);
    expect(score([]).score).toBe(0);
    expect(score([{ ...event, unitId: 135726 }]).score).toBe(0);
    expect(score([event], false, "city").score).toBe(0);
    expect(score([event], true)).toMatchObject({ score: 0, unverifiedRequirements: [expect.stringContaining("Homecoming")] });
  });

  it("uses the stronger aid evidence once even with an approved award and a student cost priority", () => {
    const award: OfficialFact = { ...officialSources.find((s) => s.id === "uf-presidential")!, checkedAt: "2026-12-21T14:00:00Z" };
    const campus = college(1, { scorecard_id: 134130, institution_type: "Public", state_region: "FL" });
    const score = (required: boolean, facts: OfficialFact[]) => scoreCollegeWithListProfile(null, campus, listProfile([
      answer("LIST_PRIORITIES", ["cost"]), answer("LIST_COST", ["merit"], required ? "requirement" : "preference"),
    ]), "FL", facts);
    expect(score(false, [award]).score).toBe(12);
    expect(score(false, [award]).score).toBe(score(false, []).score);
    expect(score(false, [award]).fitComparisons).toMatchObject([{ reason: expect.stringMatching(/CDS.*Presidential/) }]);
    expect(score(true, [award])).toMatchObject({ score: 0, unverifiedRequirements: [expect.stringContaining("Presidential")] });
  });

  it("keeps high average prices neutral and uses public college averages only for known residents", () => {
    const list = listProfile([answer("LIST_COST", ["need_aid"]), answer("LIST_PRIORITIES", ["cost"])]);
    const cheap = college(1, { net_price_avg: 15000, institution_type: "Public" });
    for (const home of [null, "FL"]) {
      expect(scoreCollegeWithListProfile(null, cheap, list, home).score).toBe(0);
      expect(scoreCollegeWithListProfile({ financial_aid_needed: true }, cheap, listProfile([]), home).score).toBe(0);
    }
    expect(scoreCollegeWithListProfile(null, cheap, list, "Pennsylvania").score).toBe(12);
    expect(scoreCollegeWithListProfile(null, college(2), list, "PA").score).toBe(0);
    const type = listProfile([answer("LIST_TYPE", ["public"]), answer("LIST_PRIORITIES", ["cost"])]);
    expect(scoreCollegeWithListProfile(null, cheap, type, "PA").score).toBe(8);
  });

  it("counts a reported major once and defers entry details to application research", () => {
    const profileFor = (fields: string[], priority = "cost") => listProfile([
      answer("LIST_MAJOR_STATUS", ["set"]),
      answer("LIST_FIELDS", fields, "requirement"),
      answer("LIST_DIRECT_ADMIT", ["direct"], "requirement"),
      answer("LIST_PRIORITIES", [priority]),
    ]);
    const score = (unit: number | null, fields: string[], priority?: string) =>
      scoreCollegeWithListProfile(null, { id: id(1), scorecard_id: unit }, profileFor(fields, priority), null);
    const nursing = score(134130, ["nursing"], "academics");
    expect(nursing.score).toBe(30);
    expect(nursing.fieldEvidence).toMatch(/^Registered Nursing/);
    expect(nursing.factors).toEqual([]);
    expect(nursing.unverifiedRequirements).toEqual([]);
    expect(nursing.fitComparisons).toMatchObject([
      { questionKey: "LIST_FIELDS", status: "match", points: 30, reason: expect.stringMatching(/Registered Nursing.*IPEDS 2024–25/) },
    ]);
    expect(score(134130, ["nursing", "business", "engineering"]).score).toBe(20);
    expect(score(100654, ["business"]).score).toBe(20);
    for (const result of [score(100654, ["nursing"]), score(null, ["nursing"]), score(999999, ["nursing"])]) {
      expect(result).toMatchObject({ fieldEvidence: null, score: 0, factors: [], excludedReasons: [] });
      expect(result.unverifiedRequirements).toHaveLength(1);
    }
  });

  describe("published university majors", () => {
    const cs: OfficialFact = { ...officialSources.find((fact) => fact.id === "uf-cs")!, checkedAt: "2026-12-21T14:00:00Z" };
    function score(fields: string[], facts: OfficialFact[], unitId = 134130) {
      const list = listProfile([
        answer("LIST_MAJOR_STATUS", [fields.length > 1 ? "few" : "set"]),
        answer("LIST_FIELDS", fields, "requirement"),
        answer("LIST_DIRECT_ADMIT", ["direct"], "requirement"),
      ]);
      return scoreCollegeWithListProfile(null, { id: id(1), scorecard_id: unitId }, list, null, facts);
    }

    it("replaces a related lead once and leaves freshman entry details for later", () => {
      const result = score(["cs"], [cs, { ...cs, id: "another-source" }]);
      expect(result).toMatchObject({ fieldEvidence: "Computer Science", factors: [], score: 20, unverifiedRequirements: [] });
      expect(result.fitComparisons).toMatchObject([
        { questionKey: "LIST_FIELDS", status: "match", points: 20, reason: "Bachelor’s program · Computer Science (university website)." },
      ]);
    });

    it("labels each source separately and counts only confirmed selections", () => {
      const result = score(["cs", "biology", "other"], [cs]);
      expect(result.score).toBe(13);
      expect(result.fitComparisons).toMatchObject([
        { status: "match", points: 13, reason: expect.stringMatching(/Biology.*\(IPEDS 2024–25\) · Computer Science \(university website\)/) },
        { status: "verify", points: 0 },
      ]);
      expect(result.unverifiedRequirements).toHaveLength(1);
      expect(result.unverifiedRequirements[0]).not.toMatch(/Computer science|Biology|directly/);
    });

    it("preserves an existing IPEDS match and ignores other campuses, categories and fields", () => {
      const emory = 139658;
      expect(score(["cs"], [{ ...cs, unitId: emory, title: "Computer Science BS" }], emory)).toEqual(score(["cs"], [], emory));
      const ignored: OfficialFact[] = [
        { ...cs, unitId: emory },
        { ...cs, category: "entry" },
        { ...cs, category: "campus" },
        { ...cs, category: "scholarship" },
        { ...cs, field: "biology" },
        { ...cs, field: "other" },
        { ...cs, title: "" },
      ];
      for (const fields of [["cs"], ["cs", "other"]]) {
        expect(score(fields, ignored)).toEqual(score(fields, []));
      }
    });
  });

  it("keeps the check when only a related program or an unrelated selection matches", () => {
    const score = (options: string[]) => scoreCollegeWithListProfile(null, { id: id(1), scorecard_id: 134130 }, listProfile([
      answer("LIST_MAJOR_STATUS", ["few"]),
      answer("LIST_FIELDS", options, "requirement"),
      answer("LIST_DIRECT_ADMIT", ["direct"], "requirement"),
    ]), null);
    const related = score(["cs"]);
    expect(related.factors[0]).toMatch(/Related bachelor’s program/);
    const biology = score(["cs", "biology"]);
    expect(biology.fieldEvidence).toMatch(/Biology/);
    for (const result of [related, biology]) {
      expect(result.unverifiedRequirements).toEqual([
        expect.stringMatching(/offers Computer science/),
      ]);
    }
  });

  it("separates partial evidence from unresolved fields without adding a second bonus", () => {
    const choices = answer("LIST_FIELDS", ["cs", "environment", "other"], "requirement", {
      structured_response: { version: 2, optionIds: ["cs", "environment", "other"], text: "History", importance: "requirement" },
    });
    const list = listProfile([
      answer("LIST_MAJOR_STATUS", ["few"]),
      answer("LIST_DIRECT_ADMIT", ["direct"], "requirement"),
      choices,
    ]);
    const result = scoreCollegeWithListProfile(null, { id: id(1), scorecard_id: 139658 }, list, null);
    expect(result.score).toBe(7);
    expect(result.fitComparisons).toMatchObject([
      { questionKey: "LIST_FIELDS", status: "match", points: 7, reason: expect.stringMatching(/Computer Science/) },
      { questionKey: "LIST_FIELDS", status: "verify", points: 0 },
    ]);
    // Emory reports Environmental Studies and History. Neither can satisfy
    // Environmental Science or a custom response.
    expect(result.unverifiedRequirements).toEqual([expect.stringMatching(/Environmental science.*History/)]);
    expect(result.unverifiedRequirements[0]).not.toMatch(/Computer science/);
    expect(result.excludedReasons).toEqual([]);
    expect(result.factors).toEqual([]);
  });

  it("ranks a reported program above a related lead even with three fields", () => {
    const list = listProfile([answer("LIST_MAJOR_STATUS", ["few"]), answer("LIST_FIELDS", ["cs", "environment", "nursing"])]);
    const score = (scorecard_id: number) => scoreCollegeWithListProfile(null, { id: id(1), scorecard_id }, list, null);
    expect(score(160755)).toMatchObject({ score: 3, fieldEvidence: "Computer Science", factors: [] });
    expect(score(100654)).toMatchObject({ score: 1, fieldEvidence: "Computer and Information Sciences, General" });
  });

  it.each([
    [134130, "cs"], [100724, "nursing"], [139658, "environment"],
    [102234, "engineering"], [139658, "visual_arts"],
  ] as const)(
    "leaves %s's related degree as a lead without certifying %s", (scorecard_id, field) => {
      const list = listProfile([answer("LIST_MAJOR_STATUS", ["set"]), answer("LIST_FIELDS", [field], "requirement")]);
      const result = scoreCollegeWithListProfile(null, { id: id(1), scorecard_id }, list, null);
      expect(result.score).toBe(4);
      expect(result.factors[0]).toMatch(/Related bachelor’s program/);
      expect(result.fitComparisons).toMatchObject([{ status: "verify", points: 0 }]);
      expect(result.unverifiedRequirements).toHaveLength(1);
      expect(result.excludedReasons).toEqual([]);
    }
  );

  it("skips pre-engineering when a campus also has an engineering program", () => {
    const list = listProfile([answer("LIST_MAJOR_STATUS", ["set"]), answer("LIST_FIELDS", ["engineering"], "requirement")]);
    const result = scoreCollegeWithListProfile(null, { id: id(1), scorecard_id: 126818 }, list, null);
    expect(result.fieldEvidence).toBe("Bioengineering and Biomedical Engineering");
    expect(result.unverifiedRequirements).toEqual([]);
  });

  it("has program evidence or a historical lead for every structured field on a broad campus", () => {
    const fields = questionFor("LIST_FIELDS", "student")!.options!;
    for (const field of fields.filter((f) => f.id !== "other")) {
      const list = listProfile([answer("LIST_MAJOR_STATUS", ["set"]), answer("LIST_FIELDS", [field.id])]);
      const result = scoreCollegeWithListProfile(null, { id: id(1), scorecard_id: 134130 }, list, null);
      expect(result.fieldEvidence, field.id).toBeTruthy();
      if (field.id === "cs") expect(result.fitComparisons[0]).toMatchObject({ status: "verify", points: 0 });
      else expect(result.fitComparisons[0], field.id).toMatchObject({ status: "match", points: 8 });
    }
  });

  it("does not infer a preference from custom text, inactive fields or uncertain responses", () => {
    const school = { id: id(1), scorecard_id: 134130 };
    const written = answer("LIST_FIELDS", ["other"], "preference", {
      structured_response: { version: 2, optionIds: ["other"], text: "Biology", importance: "preference" },
    });
    const major = answer("LIST_MAJOR_STATUS", ["set"]);
    for (const rows of [[major, written], [answer("LIST_FIELDS", ["biology"])],
      [major, answer("LIST_FIELDS", ["biology"], "preference", { state: "unsure" })]]) {
      expect(scoreCollegeWithListProfile(null, school, listProfile(rows), null))
        .toMatchObject({ score: 0, factors: [], fieldEvidence: null });
    }
  });

  it("shows evidence for fallback profile signals and replaces them with interview answers", () => {
    const school = { id: id(1), net_price_avg: 17000, institution_type: "Public", state_region: "FL", graduation_rate: 0.88 };
    const profile = { financial_aid_needed: true, geographic_preferences: ["fl"], target_school_type: "public" };
    const base = scoreCollegeWithListProfile(profile, school, listProfile([answer("LIST_PRIORITIES", ["cost"])]), "FL");
    expect(base.score).toBe(12);
    expect(base.factors.join(" ")).toMatch(/FL.*public.*17,000/);
    const list = listProfile([answer("LIST_REGIONS", ["south"]), answer("LIST_TYPE", ["public"]), answer("LIST_COST", ["merit"])]);
    const withInterview = scoreCollegeWithListProfile(profile, school, list, null);
    expect(withInterview).toEqual(scoreCollegeWithListProfile(null, school, list, null));
    expect(withInterview.factors).toEqual([]);
  });

  it("uses a single career signal only if prioritized, independent of rankings", () => {
    const withCareer = listProfile([answer("LIST_PRIORITIES", ["career", "reputation"])]);
    const without = listProfile([answer("LIST_PRIORITIES", ["cost"])]);
    const a = scoreCollegeWithListProfile(null, college(10), withCareer, null);
    const b = scoreCollegeWithListProfile(null, college(10), without, null);
    expect(a.score - b.score).toBe(12);
    expect(a.priorities).toMatchObject([{ id: "career", points: 12 }, { id: "reputation", points: 0 }]);
    expect(a.fitComparisons).toMatchObject([{ criterion: "career", points: 12 }]);
    expect(scoreCollegeWithListProfile(null, { id: id(1), graduation_rate: 0.9 }, withCareer, null).score).toBe(3);
  });
});

describe("parent and student differences", () => {
  it("flags a parent cost answer that differs from the student's", () => {
    const conflicts = parentListConflicts([
      answer("LIST_COST", ["no_limit"]),
      answer("R9", ["need_aid"], "requirement", { respondent_kind: "parent", respondent_user_id: "parent-user" }),
    ]);
    expect(conflicts).toEqual([expect.objectContaining({ topic: "Cost", parentUserId: "parent-user", parentAnswer: "We'll need a lot of financial aid", studentAnswer: "Cost won't limit our choices" })]);
  });
  const parent = (key: string, ids: string[], extra: Partial<InterviewAnswer> = {}) =>
    answer(key, ids, "preference", { respondent_kind: "parent", respondent_user_id: "parent-user", template_version: 4, ...extra });
  const v4 = (key: string, ids: string[]) => answer(key, ids, "preference", { template_version: 4 });
  it("compares priorities and support as sets, in any order", () => {
    expect(parentListConflicts([answer("LIST_PRIORITIES", ["cost", "academics", "size"]), parent("R1", ["academics", "size", "cost"])])).toEqual([]);
    expect(parentListConflicts([answer("LIST_PRIORITIES", ["social", "academics", "size"]), parent("R1", ["academics", "size", "cost"])]).map((c) => c.topic)).toEqual(["Top priorities"]);
    expect(parentListConflicts([answer("LIST_SUPPORT", ["flexible"]), parent("R12", ["accommodations"])])).toEqual([
      expect.objectContaining({ topic: "Support at college", parentAnswer: "Accommodations for a learning difference or ADHD", studentAnswer: "None of these" }),
    ]);
  });
  it("compares essay involvement and the final decision", () => {
    expect(parentListConflicts([v4("J7", ["student_shares"]), parent("R7", ["every_draft"]), v4("J8", ["together"]), parent("R13", ["together"])]).map((c) => c.topic)).toEqual(["Parents reading essays"]);
  });
  it("flags only off-limits topics the parent adds beyond the student's", () => {
    expect(parentListConflicts([v4("J5", ["family", "money"]), parent("R14", ["money"])])).toEqual([]);
    expect(parentListConflicts([v4("J5", ["family"]), parent("R14", ["flexible"])])).toEqual([]);
    expect(parentListConflicts([v4("J5", ["flexible"]), parent("R14", ["health"])]).map((c) => c.topic)).toEqual(["Off-limits essay topics"]);
  });
  it("never infers a difference from an earlier free-text answer or an unanswered one", () => {
    const oldText = parent("R1", [], { template_version: 2, answer: "A good education" });
    expect(parentListConflicts([answer("LIST_PRIORITIES", ["cost"]), oldText])).toEqual([]);
    expect(parentListConflicts([v4("J7", [], ), parent("R7", ["every_draft"])].map((a, i) => (i ? a : { ...a, state: "deferred" as const })))).toEqual([]);
    expect(parentListConflicts([parent("R7", ["every_draft"])])).toEqual([]);
  });
});


describe("student and counselor requirement handling", () => {
  it.each([0.05, 0.5, 0.95, null])("keeps academic workload neutral at admit rate %s", (acceptance_rate) => {
    for (const importance of ["preference", "important", "requirement"] as const) {
      const list = listProfile([
        answer("LIST_INTENSITY", ["max"], importance),
        answer("LIST_SIZE", ["medium"], "important"),
      ]);
      const result = scoreCollegeWithListProfile(null, { id: id(1), acceptance_rate }, list, null);
      expect(result).toMatchObject({
        score: 0, factors: [], excludedReasons: [], requirementMismatches: 0,
        fitComparisons: [
          { criterion: "intensity", status: "verify", points: 0, reason: expect.stringMatching(/academic workload/) },
          { criterion: "size", status: "unknown", points: 0 },
        ],
        unverifiedRequirements: importance === "requirement" ? [expect.stringMatching(/academic workload/)] : [],
      });
      expect(result.fitComparisons[0].reason).not.toMatch(/admit rate/i);
    }
  });

  it("keeps written deal-breakers in the interview without changing individual college results", () => {
    const written = answer("LIST_DEALBREAKERS", [], "preference", {
      structured_response: { version: 2, optionIds: [], text: "Robotics", importance: "preference" },
    });
    const requirement = answer("LIST_TYPE", ["public"], "requirement");
    const list = listProfile([requirement, written]);
    expect(list.answers.LIST_DEALBREAKERS.text).toBe("Robotics");
    expect(list.hasWrittenDealbreakers).toBe(true);
    for (const change of [
      { respondent_kind: "parent" }, { state: "unsure" }, { state: "declined" }, { template_version: 2 },
      { structured_response: { ...written.structured_response!, text: "  " } },
    ] satisfies Partial<InterviewAnswer>[]) {
      expect(listProfile([{ ...written, ...change }]).hasWrittenDealbreakers).toBe(false);
    }
    for (const institution_type of ["Public", "Private nonprofit", null]) {
      const school = college(1, { institution_type });
      expect(scoreCollegeWithListProfile(null, school, list, null))
        .toEqual(scoreCollegeWithListProfile(null, school, listProfile([requirement]), null));
    }
  });

  it("preserves named colleges and score order with open checks while excluding known conflicts", () => {
    const list = listProfile([
      answer("LIST_TYPE", ["in_state"], "requirement"),
      answer("LIST_COLLEGES_LIKED", [id(3), id(4)]),
    ]);
    const score = (n: number, state: string | null, type: string | null) =>
      scoreCollegeWithListProfile(null, college(n, { state_region: state, institution_type: type }), list, " Florida ");
    const confirmed = score(1, "FL", "Public");
    const missing = { ...score(2, null, "Public"), score: 900 };
    const named = score(3, "FL", null);
    const conflict = score(4, null, "Private nonprofit");
    expect(confirmed.unverifiedRequirements).toEqual([]);
    expect(missing.unverifiedRequirements).toHaveLength(1);
    expect(named.unverifiedRequirements).toHaveLength(1);
    expect(conflict.excludedReasons).toHaveLength(1);
    expect(score(5, "GA", null).excludedReasons).toHaveLength(1);
    expect(score(6, "PR", "Public").excludedReasons).toHaveLength(1);
    expect(score(7, "Puerto Rico", "Public").excludedReasons).toHaveLength(1);
    expect(selectRecommendations([missing, conflict, named, confirmed], 1)).toEqual([named, missing]);
    expect(selectRecommendations([missing, conflict, named, confirmed], 2)).toEqual([named, missing, confirmed]);
  });

  it("treats Scorecard's Unknown labels as missing data, even for in-state requirements", () => {
    const list = listProfile([
      answer("LIST_TYPE", ["in_state"], "requirement"),
      answer("LIST_SETTING", ["suburb"], "requirement"),
    ]);
    const school = college(1, { state_region: "FL", institution_type: "Unknown", locale_type: "Unknown" });
    const result = scoreCollegeWithListProfile(null, school, list, "FL");
    expect(result.excludedReasons).toEqual([]);
    expect(result.unverifiedRequirements).toHaveLength(2);
    expect(scoreCollegeWithListProfile(null, school, list, "GA").excludedReasons).toHaveLength(1);
  });

  it("names a custom field in the check even when it is the only choice", () => {
    const list = listProfile([
      answer("LIST_MAJOR_STATUS", ["set"]),
      answer("LIST_FIELDS", ["other"], "requirement", {
        structured_response: { version: 2, optionIds: ["other"], text: "Oceanography", importance: "requirement" },
      }),
    ]);
    const result = scoreCollegeWithListProfile(null, college(1), list, null);
    expect(result.unverifiedRequirements.join(" ")).toContain("offers Oceanography.");
  });

  it("never silently assumes a postal code or a missing avoided region", () => {
    const list = listProfile([answer("LIST_TYPE", ["in_state"], "requirement")]);
    const ma = college(1, { institution_type: "Public", state_region: "MA" });
    expect(scoreCollegeWithListProfile(null, ma, list, "Maine").excludedReasons).toHaveLength(1);
    expect(scoreCollegeWithListProfile(null, ma, list, "Massachusetts").unverifiedRequirements).toEqual([]);
    expect(scoreCollegeWithListProfile(null, ma, list, "Mary").unverifiedRequirements).toHaveLength(1);
    const avoid = listProfile([answer("LIST_REGIONS_AVOID", ["mid_atlantic"], "requirement")]);
    expect(scoreCollegeWithListProfile(null, college(2, {state_region:null}), avoid, null).unverifiedRequirements).toHaveLength(1);
  });

  it("surfaces every unresolved structured requirement, with no guessed major or direct entry", () => {
    const list = listProfile([
      answer("LIST_MAJOR_STATUS", ["set"]),
      answer("LIST_FIELDS", ["nursing"], "requirement"),
      answer("LIST_DIRECT_ADMIT", ["direct"], "requirement"),
      answer("LIST_DISTANCE", ["drive"], "requirement"),
      answer("LIST_COST", ["need_aid"], "requirement"),
      answer("LIST_SUPPORT", ["flexible"], "requirement"),
      answer("LIST_WEATHER", [], "requirement", {state:"unsure"}),
    ]);
    const result = scoreCollegeWithListProfile(null, college(6), list, "FL");
    expect(result.excludedReasons).toEqual([]);
    expect(result.unverifiedRequirements).toHaveLength(3);
    expect(result.unverifiedRequirements.join(" ")).toMatch(/Nursing.*travel.*net price/);
    expect(result.fitComparisons.some((row) => row.questionKey === "LIST_DIRECT_ADMIT")).toBe(false);
  });
});

describe("Explore card evidence", () => {
  function renderCard(answers: InterviewAnswer[], field: string | null = null) {
    const campus = {
      ...college(1), name: "Emory University", state_region: "GA", scorecard_id: 139658,
      undergraduate_size: 7275, acceptance_rate: 0.111, net_price_avg: 23911,
    };
    const fit = scoreCollegeWithListProfile(null, campus, listProfile(answers), null);
    const info = { ...campus, ...fit, fitComparisons: fit.fitComparisons.sort((a, b) => b.points - a.points) };
    return renderToStaticMarkup(createElement(CardFit, { college: info, field }));
  }

  it("shows Emory’s reported CS program and large city without an entry warning", () => {
    const markup = renderCard([
      answer("LIST_MAJOR_STATUS", ["set"]),
      answer("LIST_FIELDS", ["cs"], "requirement"),
      answer("LIST_DIRECT_ADMIT", ["direct"], "requirement"),
      answer("LIST_SETTING", ["big_city"]),
      answer("LIST_REGIONS", ["south"]),
      answer("LIST_CLASSES", ["mix"]),
      answer("LIST_SATURDAY", ["big_event"]),
      answer("LIST_INTENSITY", ["challenging"]),
    ], "Computer Science");
    expect(markup).toContain("Large city campus.");
    expect(markup).toContain("GA (South)");
    expect(markup).toContain("Bachelor’s program · Computer Science (IPEDS 2024–25).");
    expect(markup.match(/Computer Science/g)).toHaveLength(1);
    expect(markup).toContain("11.1% admitted");
    expect(markup).not.toMatch(/<details|check|catalog|offers|directly|big city|unknown/i);
    expect(markup).toContain("63.4% of sections had fewer than 20 students and 11.7% had 50 or more");
    expect(markup).not.toMatch(/workload|class sizes|social scene|intensity|worth checking/i);
  });

  it("keeps confirmed conflicts outside disclosures and labels a single unresolved must-have", () => {
    const markup = renderCard([
      answer("LIST_SIZE", ["small"], "requirement"),
      answer("LIST_SETTING", ["small_city"], "requirement"),
      answer("LIST_CLASSES", ["small"], "requirement"),
    ]);
    const [visible, details] = markup.split("<details");
    expect(visible).toMatch(/Outside your requirements.*7,275 undergraduates/);
    expect(visible.match(/7,275 undergraduates/g)).toHaveLength(1);
    expect(visible).not.toMatch(/city size|Other differences/);
    expect(visible).toContain("Large city campus.");
    expect(details).toMatch(/1 requirement to check.*63.4%.*professor access/);
    expect(details).not.toContain("undergraduates");
  });

  it("leaves missing values and guessed personal costs out of the highlights", () => {
    const campus = { ...college(2), scorecard_id: null, institution_type: "Unknown", locale_type: "Unknown" };
    const list = listProfile([answer("LIST_COST", ["need_aid"]), answer("LIST_SETTING", ["rural"])]);
    const fit = scoreCollegeWithListProfile(null, campus, list, null);
    const markup = renderToStaticMarkup(createElement(CardFit, { college: { ...campus, ...fit }, field: null }));
    expect(markup).not.toMatch(/unknown|Other differences|calculator|<details/i);
    expect(markup.match(/\$35,000/g)).toHaveLength(1);
  });

  it("caps highlights at four, shows each fact once and omits empty disclosures", () => {
    const markup = renderCard([
      answer("LIST_TYPE", ["private"]), answer("LIST_SIZE", ["medium"]),
      answer("LIST_REGIONS", ["south"]), answer("LIST_SETTING", ["big_city"]),
      answer("LIST_CLASSES", ["mix"]),
    ]);
    expect(markup.match(/<li class="flex /g)).toHaveLength(4);
    expect(markup.match(/7,275 undergraduates/g)).toHaveLength(1);
    expect(markup).not.toMatch(/<details|class sizes|graduation rate/);
  });
});

describe("Common Data Set fit", () => {
  function score(key: string, pick: string, importance: StructuredResponse["importance"], unitId: number | null = 139658) {
    return scoreCollegeWithListProfile(null, { id: id(1), scorecard_id: unitId, net_price_avg: 36000 },
      listProfile([answer(key, [pick], importance)]), null);
  }

  it("counts the reported mix once and keeps faculty access open", () => {
    const mix = score("LIST_CLASSES", "mix", "requirement");
    expect(mix.fitComparisons).toMatchObject([{ status: "match", points: 20 }]);
    expect(mix.unverifiedRequirements).toEqual([]);
    expect(score("LIST_CLASSES", "small", "important").fitComparisons).toMatchObject([{ status: "match", points: 14 }]);
    const discussion = score("LIST_CLASSES", "small", "requirement");
    expect(discussion.unverifiedRequirements[0]).toMatch(/63.4%.*professor access/);
    expect(discussion.excludedReasons).toEqual([]);
  });

  it("keeps missing or weak evidence neutral and never rewards lecture tolerance", () => {
    for (const result of [score("LIST_CLASSES", "mix", "requirement", null),
      score("LIST_CLASSES", "small", "requirement", 135726)]) {
      expect(result.fitComparisons).toMatchObject([{ status: "verify", points: 0 }]);
      expect(result.excludedReasons).toEqual([]);
    }
    for (const pick of ["lecture", "flexible"]) {
      expect(score("LIST_CLASSES", pick, "important").fitComparisons).toMatchObject([{ status: "flexible", points: 0 }]);
    }
  });

  it("distinguishes schoolwide evidence from a personal financial commitment", () => {
    for (const pick of ["merit", "need_aid"]) {
      const interest = score("LIST_COST", pick, "preference");
      expect(interest.fitComparisons).toMatchObject([{ status: "match", points: 8 }]);
      expect(interest.fitComparisons[0].reason).toContain("CDS 2025–26");
      const required = score("LIST_COST", pick, "requirement");
      expect(required.fitComparisons).toMatchObject([{ status: "verify", points: 0 }]);
      expect(required.unverifiedRequirements).toHaveLength(1);
      expect(required.excludedReasons).toEqual([]);
    }
    expect(score("LIST_COST", "need_aid", "requirement", 134130).unverifiedRequirements[0]).toContain("98%");
    expect(score("LIST_COST", "merit", "preference", null).fitComparisons[0].status).toBe("verify");
    expect(score("LIST_COST", "compare", "preference").fitComparisons[0].reason).toContain("$36,000");
  });
});
