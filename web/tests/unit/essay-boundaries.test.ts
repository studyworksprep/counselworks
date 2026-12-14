import { describe, expect, it } from "vitest";
import { boundaryTopics, essayBoundaries } from "@/lib/interview/boundaries";
import type { InterviewAnswer } from "@/lib/interview/template";

const row = (kind: "student" | "parent", ids: string[], extra: Partial<InterviewAnswer> = {}, text = "") => ({
  respondent_user_id: `${kind}-user`,
  respondent_kind: kind,
  question_key: kind === "student" ? "J5" : "R14",
  template_version: 4,
  structured_response: { version: 2 as const, optionIds: ids, text, importance: "preference" as const },
  state: "answered" as const,
  ...extra,
});

describe("off-limits essay topics", () => {
  it("lists each voice's topics and marks the viewer's own answer", () => {
    expect(essayBoundaries([row("student", ["family", "money"]), row("parent", ["health"])], "student-user")).toEqual([
      { source: "student", own: true, topics: ["My family or home life", "Money"], note: "" },
      { source: "parent", own: false, topics: ["Health or mental health"], note: "" },
    ]);
  });
  it("uses the note to name a specific event or person", () => {
    const [b] = essayBoundaries([row("student", ["health", "other"], {}, "My brother's accident")], "x");
    expect(b).toMatchObject({ topics: ["My health or mental health"], note: "My brother's accident" });
    expect(boundaryTopics([b])).toEqual(["My health or mental health", "My brother's accident"]);
    expect(essayBoundaries([row("student", ["other"])], "x")[0].topics).toEqual(["A specific event or person (name it below)"]);
  });
  it("yields nothing for no limits, undecided, deferred, declined or earlier free text", () => {
    expect(essayBoundaries([
      row("student", ["flexible"]),
      row("student", [], { state: "unsure" }),
      row("student", [], { state: "deferred" }),
      row("parent", [], { state: "declined" }),
      row("student", [], { template_version: 2 }, "Please avoid my parents' divorce"),
      row("student", ["family"], { question_key: "J7" }),
    ], "x")).toEqual([]);
  });
});
