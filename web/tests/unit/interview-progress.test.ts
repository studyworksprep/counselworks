import { describe, expect, it } from "vitest";
import { activeQuestions } from "@/lib/interview/conversation";
import { interviewProgress, isSettled, resumeIn } from "@/lib/interview/progress";
import { questionsFor, type InterviewAnswer } from "@/lib/interview/template";

const answer = (key: string, extra: Partial<InterviewAnswer> = {}): InterviewAnswer => ({
  id: key,
  student_id: "s",
  respondent_user_id: "u",
  respondent_kind: "student",
  question_key: key,
  answer: "x",
  state: "answered",
  audience: "family",
  revision: 1,
  updated_at: "2026-01-01T00:00:00Z",
  ...extra,
});

describe("interview progress", () => {
  it("covers every stage and every topic, including the college-list sub-categories", () => {
    const p = interviewProgress("student", []);
    expect(p.stages.map((s) => s.id)).toEqual([1, 2, 3]);
    expect(p.stages[0].topics.map((t) => t.section)).toEqual(["ACADEMICS", "PLACE", "CAMPUS", "COST", "START"]);
    expect(p.stages[1].topics.length).toBeGreaterThan(1);
    expect(p.total).toBe(activeQuestions("student", []).length);
    expect(p.stages.reduce((n, s) => n + s.total, 0)).toBe(p.total);
    expect(p).toMatchObject({ done: 0, later: 0, complete: false });
    expect(p.nextOpen?.key).toBe(activeQuestions("student", [])[0].key);
  });

  it("counts a response as settled unless it says come back to this", () => {
    expect(isSettled(undefined)).toBe(false);
    expect(isSettled({ state: "deferred" })).toBe(false);
    for (const state of ["answered", "unsure", "declined"] as const) expect(isSettled({ state })).toBe(true);
    const [first, second, third] = activeQuestions("student", []).filter((q) => q.section === "PLACE");
    const answers = [answer(first.key), answer(second.key, { state: "deferred" }), answer(third.key, { state: "declined" })];
    const place = interviewProgress("student", answers).topics.find((t) => t.section === "PLACE")!;
    expect(place).toMatchObject({ done: 2, later: 1 });
    expect(resumeIn(place.questions, answers).key).toBe(second.key);
  });

  it("is complete only when every question on the current path is settled", () => {
    const path = activeQuestions("student", []);
    const all = path.map((q) => answer(q.key));
    expect(interviewProgress("student", all)).toMatchObject({ complete: true, nextOpen: null, done: path.length });
    const p = interviewProgress("student", all.slice(0, -1));
    expect(p.complete).toBe(false);
    expect(p.nextOpen?.key).toBe(path.at(-1)!.key);
  });

  it("ignores answers to questions that are off the current path", () => {
    const branch = questionsFor("student").find((q) => q.branch)!;
    const p = interviewProgress("student", [answer(branch.key)]);
    expect(p.done).toBe(0);
    expect(p.topics.flatMap((t) => t.questions).some((q) => q.key === branch.key)).toBe(false);
  });

  it("shows a parent one topic per stage", () => {
    const p = interviewProgress("parent", []);
    expect(p.stages.map((s) => s.topics.length)).toEqual([1, 1, 1]);
  });
});
