"use client";
import { ArrowLink } from "@/components/ui/arrow-link";

import { Button } from "@/components/ui/button";
import { answerStatus, IMPORTANCE_LABELS } from "@/lib/interview/conversation";
import {
  CRITERION_GAPS,
  fitPreferences,
  SUPPORTED_CRITERIA,
} from "@/lib/interview/fit";
import {
  questionFor,
  questionsFor,
  type InterviewAnswer,
  type InterviewWorkspace,
} from "@/lib/interview/template";
import { LIST_USES, listProfile, parentListConflicts } from "@/lib/interview/list-profile";

/** Receives only the workspace's authorized rows, including in service-role dev mode. */
export function FitSummary({
  data,
  onQuestion,
  onFollowup,
}: {
  data: InterviewWorkspace;
  onQuestion: (a: InterviewAnswer) => void;
  onFollowup: (a: InterviewAnswer) => void;
}) {
  const students = data.answers.filter((a) => a.respondent_kind === "student"),
    parents = data.answers.filter((a) => a.respondent_kind === "parent");
  const preferences = fitPreferences(students);
  const list = listProfile(students);
  const conflicts = parentListConflicts(data.answers);
  const listKeys = questionsFor("student").filter((q) => q.stage === 1).map((q) => q.key);
  return (
    <details
      className="surface p-5"
      open={data.kind === "staff"}
    >
      <summary className="cursor-pointer font-semibold">
        <h2 className="section-title inline">Priorities and counseling summary</h2>
      </summary>
      {list.hasAny ? (
        <>
          <p className="mt-3 text-sm text-gray-500">
            The student’s college-list answers and how each one is used.
            Student choices and parent perspectives stay separate; profile fields
            stay as entered.
          </p>
          <ul className="mt-4 divide-y divide-gray-100">
            {listKeys.map((key) => {
              const a = students.find((a) => a.question_key === key);
              if (!a) return null;
              return (
                <li key={key} className="grid gap-1 py-3 text-sm sm:grid-cols-[1fr_1fr_auto] sm:gap-4">
                  <span className="font-medium">{questionFor(key, "student")?.text}</span>
                  <span className="whitespace-pre-wrap">{a.answer || answerStatus(a)}</span>
                  <span className="text-xs text-gray-500 sm:max-w-48">
                    {a.template_version === 3 ? LIST_USES[key] : "Earlier wording"}
                    <Button variant="ghost" size="sm" onClick={() => onQuestion(a)}>Open</Button>
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
      <>
      <p className="mt-3 text-sm text-gray-500">
        Student choices and parent perspectives stay separate. Profile fields
        stay as entered. Only direct size, setting, state and institution-type
        preferences can affect catalog matching; scenarios never supply a
        personality label. This student has not answered the new college-list
        questions yet.
      </p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {["P1", "A3", "J2", "P2", "P3"].map((key) => {
          const a = students.find((a) => a.question_key === key);
          return a ? (
            <div key={key}>
              <h3 className="field-label">
                {questionFor(key, "student", a.template_version ?? 1)?.text}
              </h3>
              <p className="mt-1 whitespace-pre-wrap text-sm">
                {a.answer || answerStatus(a)}
              </p>
              <Button variant="ghost" size="sm" onClick={() => onQuestion(a)}>
                Open {key}
              </Button>
            </div>
          ) : null;
        })}
      </div>
      <ul className="mt-4 space-y-3">
        {preferences.map((p) => (
          <li key={p.answerId} className="inset text-sm">
            <p className="font-medium">
              {questionFor(p.questionKey, "student", p.version)?.text}
            </p>
            <p className="mt-1 whitespace-pre-wrap">{p.text}</p>
            <p className="mt-2 text-xs text-gray-500">
              {p.status} · {IMPORTANCE_LABELS[p.importance]} · Source{" "}
              {p.questionKey}, v{p.version}, revision {p.revision}
            </p>
            <p className="mt-1 text-xs text-gray-600">
              {SUPPORTED_CRITERIA.includes(p.criterion)
                ? "Compared with available catalog attributes. Unknown college values remain unverified."
                : (CRITERION_GAPS[p.criterion] ??
                  "Needs counselor research; does not affect ranking.")}
            </p>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                const a = students.find((a) => a.id === p.answerId);
                if (a) onQuestion(a);
              }}
            >
              Open response
            </Button>
          </li>
        ))}
      </ul>
      </>
      )}
      {conflicts.length > 0 && (
        <div className="mt-4 callout callout-warning">
          <h3 className="font-semibold">Where a parent and the student differ</h3>
          <ul className="mt-2 space-y-2">
            {conflicts.map((c, i) => (
              <li key={i}>
                <span className="font-medium">{c.topic}:</span> student says “{c.studentAnswer}”;{" "}
                {data.respondents.find((r) => r.id === c.parentUserId)?.name ?? "a parent"} says “{c.parentAnswer}”.
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-gray-600">Discuss together. Parent answers never change rankings or the student’s own choices.</p>
        </div>
      )}
      {students.some((a) => a.state !== "answered") && <div className="mt-6">
        <h3 className="subsection-title">
          Uncertainties and questions to revisit
        </h3>
        <ul className="mt-2 space-y-1 text-sm text-gray-600">
          {students
            .filter((a) => a.state !== "answered")
            .map((a) => (
              <li key={a.id}>
                <button
                  className="link relative min-h-11 text-left"
                  onClick={() => onQuestion(a)}
                >
                  <span className="sr-only">{a.question_key} · </span>
                  {questionFor(a.question_key, a.respondent_kind)?.text ?? a.question_key} · {answerStatus(a)}
                </button>
              </li>
            ))}
        </ul>
      </div>}
      {parents.length > 0 && (
        <div className="mt-6">
          <h3 className="subsection-title">Parent perspectives</h3>
          <p className="mt-1 text-xs text-gray-500">
            Compare these in conversation; they do not override student
            preferences or change rankings.
          </p>
          {parents.map((a) => (
            <div key={a.id} className="mt-3 text-sm">
              <p className="text-xs text-gray-500">
                {
                  data.respondents.find((r) => r.id === a.respondent_user_id)
                    ?.name
                }{" "}
                · {a.question_key} · {answerStatus(a)}
              </p>
              <p className="whitespace-pre-wrap">{a.answer}</p>
            </div>
          ))}
        </div>
      )}
      {data.answers.some((a) => a.discussion_requested) && <div className="mt-6">
        <h3 className="subsection-title">
          Requested counselor discussions
        </h3>
        <p className="mt-1 text-xs text-gray-500">
          These requests are separate from answer completeness. One discussion
          follow-up is kept for each response.
        </p>
        {data.answers
          .filter((a) => a.discussion_requested)
          .map((a) => {
            const followup = data.followups.find(
              (f) => f.discussion_request && f.source_answer_id === a.id,
            );
            return (
              <div
                key={a.id}
                className="mt-3 flex flex-wrap items-center gap-3 text-sm"
              >
                <button
                  className="link relative min-h-11 text-left"
                  onClick={() => onQuestion(a)}
                >
                  <span className="sr-only">{a.question_key} · </span>
                  {questionFor(a.question_key, a.respondent_kind)?.text ?? a.question_key} ·{" "}
                  {data.respondents.find((r) => r.id === a.respondent_user_id)
                    ?.name ?? a.respondent_kind}
                </button>
                <span>
                  {followup ? `Follow-up ${followup.status}` : "Requested"} ·{" "}
                  {answerStatus(a)}
                </span>
                {data.canCounsel &&
                  (followup ? (
                    <ArrowLink icon="tasks" href={`#interview-followup-${followup.id}`}>
                      Open follow-up
                    </ArrowLink>
                  ) : (
                    <Button icon="messages"
                      variant="outline"
                      size="sm"
                      onClick={() => onFollowup(a)}
                    >
                      Start discussion follow-up
                    </Button>
                  ))}
              </div>
            );
          })}
      </div>}
    </details>
  );
}
