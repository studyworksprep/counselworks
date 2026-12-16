import { activeQuestions, TOPIC_INTROS } from "./conversation";
import {
  SECTION_LABELS,
  STAGES,
  type InterviewAnswer,
  type InterviewQuestion,
} from "./template";

export type TopicProgress = {
  stage: number;
  section: string;
  title: string;
  questions: InterviewQuestion[];
  total: number;
  /** Questions with a response the respondent is done with for now. */
  done: number;
  /** Questions marked "Come back to this". */
  later: number;
};
export type StageProgress = {
  id: number;
  title: string;
  topics: TopicProgress[];
  total: number;
  done: number;
  later: number;
};
export type InterviewProgress = {
  stages: StageProgress[];
  topics: TopicProgress[];
  total: number;
  done: number;
  later: number;
  /** Every question on the respondent's current path has a settled response. */
  complete: boolean;
  /** The first question on the path still waiting for a settled response. */
  nextOpen: InterviewQuestion | null;
};

/**
 * A response settles a question unless it says "Come back to this". Every
 * question is optional, so "still figuring it out" and declining both count:
 * the respondent has dealt with the question.
 */
export function isSettled(answer?: Pick<InterviewAnswer, "state">) {
  return !!answer && answer.state !== "deferred";
}

export function topicTitle(section: string) {
  return TOPIC_INTROS[section]?.title ?? SECTION_LABELS[section] ?? "Interview";
}

/**
 * Where one respondent stands across the whole interview: every stage and
 * every topic inside it, counted over the questions on their current path
 * (follow-ups appear only once the answer that asks for them is saved).
 * `answers` must be that respondent's own answers.
 */
export function interviewProgress(
  kind: "student" | "parent",
  answers: InterviewAnswer[],
): InterviewProgress {
  const byKey = new Map(answers.map((a) => [a.question_key, a]));
  const path = activeQuestions(kind, answers);
  const stages: StageProgress[] = STAGES.map((stage) => {
    const topics: TopicProgress[] = [];
    for (const question of path) {
      if (question.stage !== stage.id) continue;
      let topic = topics.find((t) => t.section === question.section);
      if (!topic) {
        topic = {
          stage: stage.id,
          section: question.section,
          title: topicTitle(question.section),
          questions: [],
          total: 0,
          done: 0,
          later: 0,
        };
        topics.push(topic);
      }
      const answer = byKey.get(question.key);
      topic.questions.push(question);
      topic.total += 1;
      if (isSettled(answer)) topic.done += 1;
      else if (answer) topic.later += 1;
    }
    const sum = (pick: (t: TopicProgress) => number) =>
      topics.reduce((n, t) => n + pick(t), 0);
    return {
      id: stage.id,
      title: stage.title,
      topics,
      total: sum((t) => t.total),
      done: sum((t) => t.done),
      later: sum((t) => t.later),
    };
  });
  const total = stages.reduce((n, s) => n + s.total, 0),
    done = stages.reduce((n, s) => n + s.done, 0);
  return {
    stages,
    topics: stages.flatMap((s) => s.topics),
    total,
    done,
    later: stages.reduce((n, s) => n + s.later, 0),
    complete: total > 0 && done === total,
    nextOpen: path.find((q) => !isSettled(byKey.get(q.key))) ?? null,
  };
}

/** Where to land inside a topic or stage: its first open question, else its first. */
export function resumeIn(
  questions: InterviewQuestion[],
  answers: InterviewAnswer[],
) {
  return (
    questions.find(
      (q) => !isSettled(answers.find((a) => a.question_key === q.key)),
    ) ?? questions[0]
  );
}
