import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CollegePriorities } from "@/components/interview/college-priorities";
import { collegeGuidance, priorityImpact, updatePriority } from "@/lib/interview/college-guidance";
import { readableResponse, validateStructuredResponse } from "@/lib/interview/conversation";
import { questionFor } from "@/lib/interview/template";

const priorities = questionFor("LIST_PRIORITIES", "student")!;
const choices = priorities.options!;
const render = (selected: string[], active = true) => renderToStaticMarkup(createElement(CollegePriorities, {
  id: "list", choices, selected, active, onChange: () => {},
}));

describe("Stage 1 college guidance", () => {
  it("gives context for student questions without rewriting the released definitions", () => {
    for (const key of Object.keys(collegeGuidance)) {
      const question = questionFor(key, "student");
      expect(question).toMatchObject({ stage: 1, version: 3 });
      expect(question).toEqual(questionFor(key, "student", 3));
      expect(questionFor(key, "parent")).toBeUndefined();
    }
    expect(collegeGuidance.LIST_CLASSES).toMatch(/fewer than 20.*50 or more/);
    expect(collegeGuidance.LIST_SETTING).toContain("250,000");
    expect(collegeGuidance.LIST_DIRECT_ADMIT).toContain("never changes your Explore match");
    expect(collegeGuidance.LIST_COST).toContain("$30,000 net price");
    expect(Object.keys(priorityImpact).sort()).toEqual(choices.map((o) => o.id).sort());
  });

  it("keeps the displayed and saved priority order identical after a move, replacement and clear", () => {
    const original = ["social", "cost", "location"];
    const next = updatePriority(original, 0, "cost");
    expect(next).toEqual(["cost", "social", "location"]);
    expect(original).toEqual(["social", "cost", "location"]);
    const replacement = updatePriority(next, 2, "academics");
    const pair = updatePriority(replacement, 1, "");
    expect(pair).toEqual(["cost", "academics"]);
    expect(updatePriority(pair, 2, "career")).toEqual(["cost", "academics", "career"]);
    expect(updatePriority(pair, 2, "cost")).toEqual(pair);
    expect(updatePriority([], 2, "cost")).toEqual([]);
    const response = { version: 2 as const, optionIds: pair, text: "", importance: "preference" as const };
    expect(validateStructuredResponse(priorities, response, "answered")).toBeNull();
    expect(readableResponse(priorities, response)).toBe("1. Cost\n2. Academics and my major");
  });

  it("offers only the next open position and never duplicates a choice", () => {
    const empty = render([]);
    expect(empty.match(/disabled=""/g)).toHaveLength(2);
    expect(empty).toContain("Your first choice gets the most weight");
    const html = render(["social", "cost"]);
    expect(html).not.toContain("disabled=");
    expect(html.match(/value="cost"/g)).toHaveLength(1);
    expect(html).toContain('aria-label="Move Cost up to priority 1"');
    expect(html).toContain('aria-describedby="list-rank-0-impact"');
    expect(html).toContain(priorityImpact.social);
    expect(html).toContain(priorityImpact.cost);
    expect(html).not.toContain(priorityImpact.academics);
  });

  it("separates research from evidence and hides active guidance for an unsure answer", () => {
    const selected = ["reputation", "career", "size"];
    const html = render(selected);
    expect(html).toContain("adds no points");
    expect(html).toContain("ten years after college entry");
    const unsure = render(selected, false);
    expect(unsure).not.toContain("ten years after college entry");
    expect(unsure).toContain("once you confirm");
    expect(unsure).toContain('value="career"');
  });
});
