import { describe, expect, it } from "vitest";
import { WHOLE_FAMILY, messageRecipients, parseSubjects } from "@/lib/messages/family-subjects";

const dana = { id: "dana", name: "Dana Reyes" };
const lee = { id: "lee", name: "Lee Ortiz" };
const owner = { id: "owner", name: "Olive Owner" };
const sam = { id: "sam", name: "Sam", counselor: dana };
const ada = { id: "ada", name: "Ada", counselor: lee };
const leo = { id: "leo", name: "Leo", counselor: null };

describe("parseSubjects", () => {
  it("does not ask a parent with one child, or none", () => {
    expect(parseSubjects([], [sam])).toEqual({ studentIds: ["sam"] });
    expect(parseSubjects([], [])).toEqual({ studentIds: [] });
  });
  it("accepts one child, several, or the whole family", () => {
    expect(parseSubjects(["ada"], [sam, ada])).toEqual({ studentIds: ["ada"] });
    expect(parseSubjects(["ada", "sam", "ada"], [sam, ada])).toEqual({ studentIds: ["sam", "ada"] });
    expect(parseSubjects([WHOLE_FAMILY], [sam, ada])).toEqual({ studentIds: [] });
  });
  it("refuses a missing choice, a mix, and someone else's child", () => {
    expect(parseSubjects([], [sam, ada])).toHaveProperty("error");
    expect(parseSubjects([WHOLE_FAMILY, "sam"], [sam, ada])).toHaveProperty("error");
    expect(parseSubjects(["sam", "stranger"], [sam, ada])).toHaveProperty("error");
  });
});

describe("messageRecipients", () => {
  const family = { children: [sam, ada, leo], fallback: owner };
  it("reaches the counselors of the children it is about", () => {
    expect(messageRecipients(family, ["sam"])).toEqual([dana]);
    expect(messageRecipients(family, ["sam", "ada"])).toEqual([dana, lee]);
    expect(messageRecipients(family, [])).toEqual([dana, lee]);
  });
  it("names a shared counselor once", () => {
    const siblings = { children: [sam, { ...ada, counselor: dana }], fallback: null };
    expect(messageRecipients(siblings, [])).toEqual([dana]);
  });
  it("falls back when a chosen child has no counselor", () => {
    expect(messageRecipients(family, ["leo"])).toEqual([owner]);
    expect(messageRecipients({ children: [], fallback: owner }, [])).toEqual([owner]);
  });
});
