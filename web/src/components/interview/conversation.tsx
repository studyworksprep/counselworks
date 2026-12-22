"use client";

import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { searchColleges } from "@/lib/colleges/catalog-search";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icon";
import { ChevronRightIcon } from "@/components/icons";
import { IconTile } from "@/components/ui/icon-tile";
import { TONE_ACTIVE, TONE_BAR, TONE_EDGE, TONE_SOLID, TONE_STROKE, TONE_TEXT, TONE_TILE, TONE_TRACK, type AreaTone } from "@/components/ui/area-tones";
import { stageLook } from "./stage-tones";
import { CollegePriorities } from "./college-priorities";
import { collegeGuidance } from "@/lib/interview/college-guidance";
import { ActionForm, Hidden } from "./action-form";
import { interviewProgress, resumeIn, type InterviewProgress } from "@/lib/interview/progress";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { reviewInterviewStage, saveInterviewAnswer } from "@/lib/actions/interview";
import {
  activeQuestions,
  answerStatus,
  defaultAnswerAudience,
  IMPORTANCE_LABELS,
  MAX_COLLEGE_CHOICES,
  TOPIC_INTROS,
} from "@/lib/interview/conversation";
import {
  ESSAY_TAGS,
  questionFor,
  questionsFor,
  type InterviewAnswer,
  type InterviewQuestion,
  type InterviewWorkspace,
  type StructuredResponse,
} from "@/lib/interview/template";

export function Conversation({
  data,
  stage,
  onStage,
  onDirty,
  targetKey,
  targetRevision,
  onStory,
  aiQuestion,
  onView,
  planningHref,
  notice,
  children,
}: {
  data: InterviewWorkspace;
  stage: number;
  onStage: (stage: number) => void;
  onDirty: (key: string, dirty: boolean) => void;
  targetKey?: string;
  targetRevision?: number;
  aiQuestion?: { key: string; prompt: string };
  onStory: (a: InterviewAnswer) => void;
  /** Opens another view of the workspace from the finished-interview screen. */
  onView: (view: "bank" | "strategy") => void;
  planningHref: string;
  /** Shown above the question, e.g. a waiting counselor follow-up. */
  notice?: ReactNode;
  /** Secondary material for the same column, below the question. */
  children?: ReactNode;
}) {
  const kind = data.kind === "parent" ? "parent" : "student",
    router = useRouter();
  const [updates, setUpdates] = useState<Record<string, InterviewAnswer>>({});
  const answers = data.answers
    .filter((a) => a.respondent_user_id === data.actorId)
    .map((a) => updates[a.question_key] ?? a);
  for (const a of Object.values(updates))
    if (!answers.some((old) => old.question_key === a.question_key))
      answers.push(a);
  const active = activeQuestions(kind, answers);
  const progress = interviewProgress(kind, answers);
  const [current, setCurrent] = useState("");
  const stageQuestions = active.filter((q) => q.stage === stage);
  const archived = questionsFor(kind).find(
    (q) =>
      q.key === current &&
      q.stage === stage &&
      !stageQuestions.some((active) => active.key === q.key) &&
      answers.some((a) => a.question_key === q.key),
  );
  if (archived) stageQuestions.push(archived);
  // Finishing stage 1 (the college-list stage) is a milestone for students:
  // it unlocks personalized recommendations and tells the counselor (reviewInterviewStage).
  const listStageFinished = data.checkpoints.some(
    (c) => c.respondent_user_id === data.actorId && c.stage === 1,
  );
  const [milestone, setMilestone] = useState<InterviewQuestion | null | false>(false);
  // `wrap` is the screen after the last question: what is still open, or,
  // once everything is settled, what the finished interview is for.
  const [review, setReview] = useState(false),
    [wrap, setWrap] = useState(false),
    [dirty, setDirty] = useState(false),
    [started, setStarted] = useState(false);
  const cursorKey = `cw-interview-v2:${data.actorId}:${data.student.id}`;
  const question =
    stageQuestions.find((q) => q.key === current) ?? stageQuestions[0];
  useEffect(() => {
    let key: string | null = null;
    try {
      key = localStorage.getItem(cursorKey);
    } catch {}
    const saved = active.find((q) => q.key === key);
    const target = targetKey ? active.find((q) => q.key === targetKey) : null;
    const next =
      target ??
      saved ??
      active.find((q) => !answers.some((a) => a.question_key === q.key)) ??
      progress.nextOpen ??
      active[0];
    const timeout = window.setTimeout(() => {
      if (next) {
        setCurrent(next.key);
        onStage(next.stage);
      }
      setStarted(answers.length > 0 || !!targetKey);
      // A finished interview opens on its summary, not on an old question.
      setWrap(!target && progress.complete);
    }, 0);
    return () => window.clearTimeout(timeout);
    // Resume once; later response refreshes must not move a person mid-answer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursorKey]);
  useEffect(() => {
    if (!targetKey) return;
    const timeout = window.setTimeout(() => {
      setCurrent(targetKey);
      const q = questionFor(targetKey, kind);
      if (q) onStage(q.stage);
      setReview(false);
      setWrap(false);
      setStarted(true);
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [targetKey, targetRevision, kind, onStage]);
  useEffect(() => {
    if (current && question && !review) {
      try {
        localStorage.setItem(cursorKey, question.key);
      } catch {}
    }
  }, [cursorKey, current, question, review]);
  const heading = useRef<HTMLHeadingElement>(null);
  // Follow the person's own moves only: opening the page must not scroll past
  // the tabs to the question or the summary.
  const moved = useRef(false);
  useEffect(() => {
    if (started && moved.current) {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: "start" });
    }
  }, [question?.key, review, wrap, started, milestone]);
  function go(q: InterviewQuestion) {
    moved.current = true;
    setMilestone(false);
    setCurrent(q.key);
    onStage(q.stage);
    setReview(false);
    setWrap(false);
    setStarted(true);
  }
  const category = stageQuestions.filter(
    (q) => q.section === question?.section,
  );
  const categoryIndex = category.findIndex((q) => q.key === question?.key);
  const intro = TOPIC_INTROS[question?.section ?? ""];
  const asking = started && !review && !wrap && milestone === false;
  const tone = stageLook(question?.stage).tone;
  return (
    <div className="@container">
      <div className="grid items-start gap-4 @4xl:grid-cols-[minmax(0,44rem)_minmax(0,19rem)] @4xl:gap-8">
        <InterviewMap
          data={data}
          progress={progress}
          answers={answers}
          stage={stage}
          currentKey={asking ? question?.key : undefined}
          disabled={dirty}
          canReview={started}
          onGo={go}
          onSummary={
            progress.complete && !wrap
              ? () => {
                  moved.current = true;
                  setMilestone(false);
                  setReview(false);
                  setWrap(true);
                  setStarted(true);
                }
              : undefined
          }
          jump={
            <Select
              id="interview-question-jump"
              label="Go to a question"
              value={asking ? (question?.key ?? "") : ""}
              disabled={dirty}
              onChange={(e) => {
                const q = questionsFor(kind).find(
                  (q) => q.key === e.target.value,
                );
                if (q) go(q);
              }}
              options={[
                ...(asking ? [] : [{ value: "", label: "Choose a question" }]),
                ...active.map((q) => ({
                  value: q.key,
                  label: q.text,
                })),
              ]}
            />
          }
        />
        <div className="mx-auto w-full min-w-0 max-w-2xl space-y-5 @4xl:order-first @4xl:mx-0 @4xl:max-w-none">
          {notice}
          {!started ? (
            <section className={`accent-card p-6 sm:p-8 ${TONE_EDGE.rose}`}>
              <div className="flex items-center gap-3">
                <IconTile icon="interview" size="lg" />
                <p className={`eyebrow font-sans ${TONE_TEXT.rose}`}>
                  A conversation, at your pace
                </p>
              </div>
              <h2 className="mt-4 text-2xl font-semibold sm:text-[1.75rem]">
                Let’s get to know what matters to you.
              </h2>
              <p className="mt-3 text-sm leading-6 text-gray-600">
                We’ll take one question at a time. A few choices, a small memory, or
                “I’m still figuring it out” are all useful. No polished writing
                needed.
              </p>
              <p className="mt-3 text-sm leading-6 text-gray-600">
                {kind === "student"
                  ? "Your parents or guardians and counseling team can see new responses. Open Response options on any question to change who sees that answer."
                  : "New responses are visible to you and your counseling team. Open Response options to share an answer with your student and family."}
              </p>
              <ol className="mt-5 grid gap-2 sm:grid-cols-3">
                {progress.stages.map((s) => {
                  const look = stageLook(s.id);
                  return (
                    <li key={s.id} className="inset flex items-center gap-3 sm:flex-col sm:items-start sm:gap-2">
                      <IconTile icon={look.icon} tone={look.tone} size="sm" />
                      <span className="min-w-0">
                        <span className={`eyebrow block ${TONE_TEXT[look.tone]}`}>Part {s.id}</span>
                        <span className="block text-sm font-semibold text-ink-900">{s.title}</span>
                        <span className="meta block">
                          {s.total} questions{s.topics.length > 1 ? ` · ${s.topics.length} topics` : ""}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ol>
              <Button
                className="mt-6 min-h-11"
                trailingIcon="next"
                onClick={() => {
                  moved.current = true;
                  setStarted(true);
                }}
              >
                Let’s begin
              </Button>
            </section>
          ) : milestone !== false ? (
            <ListStageMilestone
              studentId={data.student.id}
              answers={answers.filter((a) => questionFor(a.question_key, kind)?.stage === 1)}
              headingRef={heading}
              onContinue={() => {
                const next = milestone;
                setMilestone(false);
                if (next) go(next);
                else setWrap(true);
              }}
              onBack={() => setMilestone(false)}
            />
          ) : review ? (
            <section
              aria-labelledby="conversation-review"
              className="space-y-4"
            >
              <h2
                id="conversation-review"
                tabIndex={-1}
                ref={heading}
                className="section-title scroll-mt-20 outline-none"
              >
                Your answers and sharing choices
              </h2>
              <p className="text-sm text-gray-600">
                Come back to anything. A discussion request does not change your
                answer or who can see it. Stories, briefs and essays have
                separate sharing controls.
              </p>
              {questionsFor(kind).map((q) => {
                const a = answers.find((a) => a.question_key === q.key);
                if (!a) return null;
                return (
                  <article
                    key={q.key}
                    className="surface p-4"
                  >
                    <h3 className="text-sm font-medium">{q.text}</h3>
                    <p className="mt-1 text-xs text-gray-500">
                      {answerStatus(a)} ·{" "}
                      {a.audience === "family"
                        ? "Shared with family"
                        : "You and counseling team"}
                      {a.discussion_requested
                        ? " · Counselor discussion requested"
                        : ""}
                      {!active.some((item) => item.key === q.key)
                        ? " · Earlier follow-up, no longer on your current path"
                        : ""}
                    </p>
                    <p className="mt-3 whitespace-pre-wrap text-sm">
                      {a.answer}
                    </p>
                    <Button
                      variant="outline"
                      className="mt-3"
                      onClick={() => go(q)}
                    >
                      Revisit {q.key}
                    </Button>
                  </article>
                );
              })}
              {answers.some((a) => !questionFor(a.question_key, kind)) && (
                <details className="surface p-4">
                  <summary className="cursor-pointer text-sm font-medium">
                    Earlier answers to questions we no longer ask
                  </summary>
                  <p className="mt-2 text-xs text-gray-500">
                    Kept for your counseling team, with the same sharing
                    choices. They no longer shape your college list.
                  </p>
                  {answers
                    .filter((a) => !questionFor(a.question_key, kind))
                    .map((a) => (
                      <article key={a.question_key} className="mt-3 text-sm">
                        <h3 className="font-medium">
                          {questionFor(a.question_key, kind, a.template_version ?? 1)?.text ?? a.question_key}
                        </h3>
                        <p className="mt-1 whitespace-pre-wrap text-gray-700">{a.answer || answerStatus(a)}</p>
                      </article>
                    ))}
                </details>
              )}
              {!answers.length && (
                <p className="text-sm text-gray-500">
                  Your saved responses will appear here.
                </p>
              )}
            </section>
          ) : wrap ? (
            <InterviewWrap
              kind={kind}
              progress={progress}
              answers={answers}
              headingRef={heading}
              exploreOpen={listStageFinished}
              planningHref={planningHref}
              onView={onView}
              onGo={go}
            />
          ) : (
            question && (
              <section className={`accent-card overflow-hidden ${TONE_EDGE[tone]}`}>
                <div className="space-y-3 px-5 pt-4 sm:px-8 sm:pt-6">
                  <div className="flex items-center gap-2.5">
                    <IconTile icon={stageLook(question.stage).icon} tone={tone} size="sm" />
                    {/* Focused programmatically on each new question so screen
                        readers announce it; the card itself shows where focus is. */}
                    <h2 tabIndex={-1} ref={heading} className={`eyebrow min-w-0 flex-1 scroll-mt-24 font-sans outline-none ${TONE_TEXT[tone]}`}>{intro?.title ?? "Interview"}</h2>
                    <span className="shrink-0 text-xs font-medium tabular-nums text-gray-600">Question {categoryIndex + 1} of {category.length}</span>
                  </div>
                  <div
                    role="progressbar"
                    aria-label="Progress within this topic"
                    aria-valuemin={1}
                    aria-valuemax={category.length}
                    aria-valuenow={categoryIndex + 1}
                    className={`meter ${TONE_TRACK[tone]}`}
                  >
                    <span
                      className={TONE_BAR[tone]}
                      style={{ width: `${((categoryIndex + 1) / Math.max(category.length, 1)) * 100}%` }}
                    />
                  </div>
                </div>
                <QuestionEditor
                  aiPrompt={
                    aiQuestion?.key === question.key
                      ? aiQuestion.prompt
                      : undefined
                  }
                  key={`${data.actorId}:${question.key}`}
                  data={data}
                  question={question}
                  answer={answers.find((a) => a.question_key === question.key)}
                  onDirty={(changed) => {
                    setDirty(changed);
                    onDirty(question.key, changed);
                  }}
                  onSaved={(answer, move) => {
                    const nextAnswers = [
                      ...answers.filter(
                        (a) => a.question_key !== answer.question_key,
                      ),
                      answer,
                    ];
                    setUpdates((u) => ({
                      ...u,
                      [answer.question_key]: answer,
                    }));
                    if (move === "exit") {
                      router.push(
                        kind === "student"
                          ? "/student-dashboard"
                          : "/family-dashboard",
                      );
                      return;
                    }
                    if (move === "next") {
                      const path = activeQuestions(kind, nextAnswers);
                      const index = path.findIndex(
                        (q) => q.key === question.key,
                      );
                      const next = path[index + 1];
                      if (
                        kind === "student" &&
                        question.stage === 1 &&
                        next?.stage !== 1 &&
                        !listStageFinished
                      ) {
                        moved.current = true;
                        setMilestone(next ?? null);
                        return;
                      }
                      if (next) go(next);
                      else {
                        moved.current = true;
                        setWrap(true);
                      }
                    }
                  }}
                  onBack={() => {
                    const index = active.findIndex(
                      (q) => q.key === question.key,
                    );
                    if (index > 0) go(active[index - 1]);
                  }}
                  canBack={active.findIndex((q) => q.key === question.key) > 0}
                  onStory={onStory}
                />
              </section>
            )
          )}
          {started && (
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-1">
              <p className="text-xs text-gray-500 sm:text-sm">
                Every question is optional. Change any answer whenever you like.
              </p>
              <Button
                variant="ghost"
                size="sm"
                disabled={dirty}
                onClick={() => {
                  moved.current = true;
                  setReview((v) => !v);
                }}
              >
                {review ? "Return to conversation" : "Review answers and sharing"}
              </Button>
            </div>
          )}
          {children}
        </div>
      </div>
    </div>
  );
}

/** A 16px ring that fills with the share of a topic's questions settled. */
function TopicRing({ done, total, later, tone }: { done: number; total: number; later: number; tone: AreaTone }) {
  if (total > 0 && done === total)
    return (
      <span aria-hidden className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${TONE_SOLID[tone]}`}>
        <Icon name="check" className="h-2.5 w-2.5" />
      </span>
    );
  const r = 6,
    c = 2 * Math.PI * r;
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="h-4 w-4 shrink-0 -rotate-90">
      <circle cx="8" cy="8" r={r} fill="none" strokeWidth="2.5" className={later && !done ? "stroke-warning-200" : "stroke-gray-200"} />
      {done > 0 && (
        <circle cx="8" cy="8" r={r} fill="none" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={`${(done / total) * c} ${c}`} className={TONE_STROKE[tone]} />
      )}
    </svg>
  );
}

function countLabel(done: number, total: number, later: number) {
  return `${done} of ${total} answered${later ? `, ${later} to come back to` : ""}`;
}

/**
 * The whole interview at a glance: every stage and every topic inside it,
 * with how much of each is answered. A side panel on wide screens; on narrow
 * ones a slim summary above the question that opens to the same outline.
 */
function InterviewMap({
  data,
  progress,
  answers,
  stage,
  currentKey,
  disabled,
  canReview,
  onGo,
  onSummary,
  jump,
}: {
  data: InterviewWorkspace;
  progress: InterviewProgress;
  answers: InterviewAnswer[];
  stage: number;
  currentKey?: string;
  disabled: boolean;
  /** Offer "Mark this stage reviewed" (not before the interview has begun). */
  canReview: boolean;
  onGo: (q: InterviewQuestion) => void;
  onSummary?: () => void;
  jump: ReactNode;
}) {
  const [open, setOpen] = useState(false),
    id = useId();
  const currentTopic = progress.topics.find((t) =>
    t.questions.some((q) => q.key === currentKey),
  );
  const currentStage = progress.stages.find((s) => s.id === currentTopic?.stage);
  const kind = data.kind === "parent" ? "parent" : "student";
  function pick(questions: InterviewQuestion[]) {
    const q = resumeIn(questions, answers);
    if (!q) return;
    setOpen(false);
    onGo(q);
  }
  return (
    <section
      aria-label="Interview progress"
      className="surface mx-auto w-full max-w-2xl p-4 @4xl:sticky @4xl:top-4 @4xl:mx-0 @4xl:max-h-[calc(100vh-2rem)] @4xl:max-w-none @4xl:overflow-y-auto @4xl:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="eyebrow">
            <span className={`@4xl:hidden ${currentStage ? TONE_TEXT[stageLook(currentStage.id).tone] : ""}`}>
              {currentStage ? `Stage ${currentStage.id} of ${progress.stages.length} · ${currentStage.title}` : "Your progress"}
            </span>
            <span className="hidden @4xl:inline">Your progress</span>
          </p>
          {currentTopic && currentStage && currentStage.topics.length > 1 && (
            <p className="mt-0.5 truncate text-sm font-semibold text-ink-900 @4xl:hidden">
              {currentTopic.title}
            </p>
          )}
          <p className="mt-0.5 text-xs text-gray-600 @4xl:mt-1.5 @4xl:text-sm">
            <span className="font-semibold tabular-nums text-ink-900 @4xl:text-2xl @4xl:font-bold">
              {progress.done}
              <span className="@4xl:text-base @4xl:font-semibold @4xl:text-gray-600"> of {progress.total}</span>
            </span>{" "}
            questions answered
            {progress.later > 0 && (
              <span className="@4xl:block @4xl:text-xs">
                <span className="@4xl:hidden"> · </span>
                {progress.later} to come back to
              </span>
            )}
          </p>
        </div>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((v) => !v)}
          className="-mr-1 -mt-1 inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-primary-700 hover:bg-primary-50 @4xl:hidden"
        >
          All topics
          <ChevronRightIcon aria-hidden className={`h-4 w-4 transition-transform ${open ? "-rotate-90" : "rotate-90"}`} />
        </button>
      </div>
      {/* One segment per topic, sized by its number of questions and grouped
          by stage, so the bar shows the whole interview, not one stage. */}
      <div
        role="progressbar"
        aria-label="Whole interview"
        aria-valuemin={0}
        aria-valuemax={progress.total}
        aria-valuenow={progress.done}
        className="mt-3 flex gap-1.5"
      >
        {progress.stages.map((s) => (
          <div key={s.id} className="flex min-w-0 gap-0.5" style={{ flexGrow: s.total, flexBasis: 0 }}>
            {s.topics.map((t) => (
              <span
                key={t.section}
                className={`meter h-2 ${TONE_TRACK[stageLook(s.id).tone]}`}
                style={{ flexGrow: t.total, flexBasis: 0 }}
              >
                <span className={TONE_BAR[stageLook(s.id).tone]} style={{ width: `${(t.done / t.total) * 100}%` }} />
              </span>
            ))}
          </div>
        ))}
      </div>
      <div id={id} className={`${open ? "block" : "hidden"} @4xl:block`}>
        <ol className="mt-4 space-y-3">
          {progress.stages.map((s) => {
            const stageTone = stageLook(s.id).tone;
            const solo = s.topics.length <= 1,
              here = stage === s.id && !!currentKey,
              finished = s.total > 0 && s.done === s.total;
            const checkpoint = data.checkpoints.find(
              (c) => c.respondent_user_id === data.actorId && c.stage === s.id,
            );
            const latest = [
              ...answers.filter((a) => s.id === 3 || questionFor(a.question_key, kind)?.stage === s.id).map((a) => a.updated_at),
              ...(s.id === 3 && kind === "student" ? data.entries.map((e) => e.updated_at) : []),
            ].sort().at(-1);
            const reviewed = !!checkpoint && (!latest || checkpoint.reviewed_at >= latest);
            return (
              <li key={s.id}>
                <button
                  type="button"
                  disabled={disabled}
                  aria-current={here && solo ? "step" : undefined}
                  onClick={() => pick(s.topics.flatMap((t) => t.questions))}
                  className={`outline-row ${here && solo ? TONE_ACTIVE[stageTone] : ""}`}
                >
                  <span className={`step-badge ${finished ? `${TONE_SOLID[stageTone]} ring-transparent` : TONE_TILE[stageTone]}`}>
                    <span className="sr-only">Stage </span>
                    {finished ? <><span className="sr-only">{s.id}</span><Icon name="check" className="h-3.5 w-3.5" /></> : s.id}
                  </span>{" "}
                  <span className="min-w-0 flex-1 text-sm font-semibold text-ink-900">{s.title}</span>{" "}
                  <span aria-hidden className="shrink-0 text-xs tabular-nums text-gray-500">
                    {s.done}/{s.total}
                  </span>
                  <span className="sr-only">{countLabel(s.done, s.total, s.later)}</span>
                </button>
                {!solo && (
                  <ol className="ml-[1.375rem] mt-1 space-y-0.5 border-l border-gray-200 pl-2">
                    {s.topics.map((t) => {
                      const active = t === currentTopic;
                      return (
                        <li key={t.section}>
                          <button
                            type="button"
                            disabled={disabled}
                            aria-current={active ? "step" : undefined}
                            onClick={() => pick(t.questions)}
                            className={`outline-row min-h-8 gap-2 py-1 ${active ? TONE_ACTIVE[stageTone] : ""}`}
                          >
                            <TopicRing done={t.done} total={t.total} later={t.later} tone={stageTone} />
                            <span className="min-w-0 flex-1">{t.title}</span>
                            {t.later > 0 && <span aria-hidden title={`${t.later} to come back to`} className="h-1.5 w-1.5 shrink-0 rounded-full bg-warning-500" />}
                            <span aria-hidden className="shrink-0 text-xs font-normal tabular-nums text-gray-500">
                              {t.done}/{t.total}
                            </span>
                            <span className="sr-only">{countLabel(t.done, t.total, t.later)}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                )}
                {reviewed && checkpoint ? (
                  <p className="ml-[1.375rem] mt-1 pl-4 text-xs text-gray-500">
                    Marked reviewed {new Date(checkpoint.reviewed_at).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                  </p>
                ) : (
                  canReview &&
                  stage === s.id &&
                  !disabled && (
                    <ActionForm
                      action={reviewInterviewStage}
                      variant="outline"
                      className="ml-[1.375rem] mt-2 pl-4"
                      label={s.id === 3 ? "Finish my interview review" : "Mark this stage reviewed"}
                    >
                      <Hidden name="student_id" value={data.student.id} />
                      <Hidden name="stage" value={s.id} />
                      <p className="text-xs leading-5 text-gray-500">
                        {checkpoint ? "Updated since your last review. " : "Done with this stage for now? "}
                        Reviewing does not share answers or confirm stories.
                      </p>
                    </ActionForm>
                  )
                )}
              </li>
            );
          })}
        </ol>
        <div className="mt-3 space-y-3 border-t border-gray-200 pt-3">
          {onSummary && (
            <Button variant="outline" size="sm" className="w-full" disabled={disabled} onClick={() => { setOpen(false); onSummary(); }}>
              Interview summary
            </Button>
          )}
          {jump}
          {disabled && (
            <p role="status" className="text-xs text-gray-500">
              Save this answer to move to another topic.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

/**
 * After the last question. With questions still open it lists them; once
 * every question is settled it becomes the interview's standing summary:
 * the answers stay editable and the page points at what they feed.
 */
function InterviewWrap({
  kind,
  progress,
  answers,
  headingRef,
  exploreOpen,
  planningHref,
  onView,
  onGo,
}: {
  kind: "student" | "parent";
  progress: InterviewProgress;
  answers: InterviewAnswer[];
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  exploreOpen: boolean;
  planningHref: string;
  onView: (view: "bank" | "strategy") => void;
  onGo: (q: InterviewQuestion) => void;
}) {
  const open = progress.topics.filter((t) => t.done < t.total);
  const left = progress.total - progress.done;
  const row = "row-link group w-full flex-nowrap text-left";
  const next: { icon: IconName; title: string; note: string; href?: string; view?: "bank" | "strategy" }[] =
    kind === "student"
      ? [
          ...(exploreOpen ? [{ icon: "search" as const, title: "Explore colleges", note: "See the colleges matched to your answers and suggest schools for your list.", href: "/student-explore" }] : []),
          { icon: "essays", title: "Story and narrative bank", note: "Turn the answers that matter most into stories you can use in essays.", view: "bank" },
          { icon: "essayPlanning", title: "Essay planning board", note: "Match your stories to the essays each college asks for.", href: planningHref },
        ]
      : [
          { icon: "essays", title: "Shared story bank", note: "Stories and themes your student has chosen to share with family.", view: "bank" },
          { icon: "finalReview", title: "Strategy brief", note: "The counseling team’s plan, once sections are shared with you.", view: "strategy" },
        ];
  return (
    <section aria-labelledby="interview-wrap" className={`accent-card space-y-6 p-6 sm:p-8 ${progress.complete ? TONE_EDGE.emerald : TONE_EDGE.rose}`}>
      <div>
        <div className="flex items-center gap-3">
          <IconTile icon={progress.complete ? "check" : "interview"} tone={progress.complete ? "emerald" : "rose"} size="lg" />
          <p className={`eyebrow font-sans ${progress.complete ? TONE_TEXT.emerald : TONE_TEXT.rose}`}>
            {progress.complete ? "Interview complete" : "End of the questions"}
          </p>
        </div>
        <h2 id="interview-wrap" tabIndex={-1} ref={headingRef} className="mt-4 scroll-mt-20 text-2xl font-semibold outline-none">
          {progress.complete ? "You’ve answered every question." : "You’ve been through every topic."}
        </h2>
        <p className="mt-3 text-sm leading-6 text-gray-600">
          {progress.complete
            ? kind === "student"
              ? "Your answers stay here for you and your counseling team. Nothing is locked: open any topic to change an answer, and your college matches and counselor summary update with it."
              : "Your answers stay here for you and the counseling team. Nothing is locked: open any stage to change an answer whenever your view shifts."
            : `${left} ${left === 1 ? "question is" : "questions are"} still open. Every question is optional, so answer the ones you want and leave the rest.`}
        </p>
      </div>
      {!progress.complete && (
        <div className="space-y-2">
          <h3 className="eyebrow">Still open</h3>
          <ul className="space-y-2">
            {open.map((t) => (
              <li key={`${t.stage}:${t.section}`}>
                <button type="button" className={row} onClick={() => onGo(resumeIn(t.questions, answers))}>
                  <TopicRing done={t.done} total={t.total} later={t.later} tone={stageLook(t.stage).tone} />
                  <span className="min-w-0 flex-1 text-sm font-medium text-ink-900">
                    {progress.stages.find((s) => s.id === t.stage)?.topics.length === 1 ? progress.stages.find((s) => s.id === t.stage)?.title : t.title}
                  </span>
                  <span className="text-xs tabular-nums text-gray-500">{t.total - t.done} open</span>
                </button>
              </li>
            ))}
          </ul>
          {progress.nextOpen && (
            <Button className="mt-2 min-h-11" trailingIcon="next" onClick={() => onGo(progress.nextOpen!)}>
              Go to the next open question
            </Button>
          )}
        </div>
      )}
      <div className="space-y-2">
        <h3 className="eyebrow">{progress.complete ? "What your answers are for" : "Or carry on with"}</h3>
        <ul className="space-y-2">
          {next.map((item) => {
            const body = (
              <>
                <IconTile icon={item.icon} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-ink-900">{item.title}</span>
                  <span className="block text-xs leading-5 text-gray-600">{item.note}</span>
                </span>
                <Icon name="next" className="row-arrow" />
              </>
            );
            return (
              <li key={item.title}>
                {item.href ? (
                  <Link href={item.href} className={row}>{body}</Link>
                ) : (
                  <button type="button" className={row} onClick={() => onView(item.view!)}>{body}</button>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      {progress.complete && (
        <p className="text-xs leading-5 text-gray-500">
          Your counselor may still ask a follow-up question about an answer. It will appear on this page and in your notifications.
        </p>
      )}
    </section>
  );
}

function QuestionEditor({
  data,
  question,
  answer,
  onSaved,
  onDirty,
  onBack,
  canBack,
  onStory,
  aiPrompt,
}: {
  data: InterviewWorkspace;
  question: InterviewQuestion;
  answer?: InterviewAnswer;
  onSaved: (a: InterviewAnswer, move: "stay" | "next" | "exit") => void;
  onDirty: (v: boolean) => void;
  onBack: () => void;
  canBack: boolean;
  onStory: (a: InterviewAnswer) => void;
  aiPrompt?: string;
}) {
  const id = useId(),
    legacy = !!answer && answer.template_version !== (question.version ?? 2),
    // Only v1 answers have a historical editor; a newer outdated answer is
    // read-only until the respondent converts it to the current wording.
    legacyEditable = legacy && answer?.template_version === 1;
  const [convert, setConvert] = useState(false),
    [revision, setRevision] = useState(answer?.revision ?? 0),
    [savedAnswer, setSavedAnswer] = useState(answer);
  const [options, setOptions] = useState(
    answer?.structured_response?.optionIds ?? [],
  );
  const known =
    question.key === "A1"
      ? `${data.student.name}, Class of ${data.student.graduationYear}`
      : question.key === "A2"
        ? (data.student.school ?? "School not set")
        : "";
  const [text, setText] = useState(
    answer?.structured_response?.text ??
      (legacy || question.format === "text" ? (answer?.answer ?? "") : ""),
  );
  const [importance, setImportance] = useState<
    StructuredResponse["importance"]
  >(answer?.structured_response?.importance ?? "preference");
  const [state, setState] = useState(answer?.state ?? "answered"),
    [audience, setAudience] = useState(
      defaultAnswerAudience(
        data.kind === "parent" ? "parent" : "student",
        answer,
      ),
    ),
    [discussion, setDiscussion] = useState(
      answer?.discussion_requested ?? false,
    );
  const [dirty, setDirty] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [pending, start] = useTransition();
  function changed() {
    setDirty(true);
    setNotice("");
    onDirty(true);
  }
  useEffect(() => {
    if (!dirty) return;
    const guard = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);
  function choose(option: string) {
    if (
      question.maxChoices &&
      question.format === "multi" &&
      !options.includes(option) &&
      !["flexible", "undecided"].includes(option) &&
      options.filter((id) => !["flexible", "undecided"].includes(id))
        .length >= question.maxChoices
    ) {
      setError(`Choose up to ${question.maxChoices}. Unselect one first.`);
      return;
    }
    setError("");
    changed();
    setState(option === "undecided" ? "unsure" : "answered");
    setOptions((old) => {
      if (question.format === "single" || question.format === "confirm")
        return [option];
      if (["flexible", "undecided"].includes(option)) return [option];
      const next = old.filter((id) => !["flexible", "undecided"].includes(id));
      return next.includes(option)
        ? next.filter((id) => id !== option)
        : [...next, option];
    });
  }
  function save(move: "stay" | "next" | "exit", override?: string) {
    setError("");
    setDirty(true);
    onDirty(true);
    const keepLegacy = legacy && !convert;
    if (keepLegacy && !legacyEditable && answer) {
      // Nothing to save on a read-only earlier answer; just move on.
      setDirty(false);
      onDirty(false);
      onSaved(answer, move);
      return;
    }
    const form = new FormData();
    const payload: StructuredResponse = {
      version: 2,
      optionIds: override === "declined" ? [] : options.filter(Boolean),
      text:
        override === "declined"
          ? ""
          : question.format === "confirm" && options.includes("confirm")
            ? known
            : text,
      importance,
    };
    form.set("student_id", data.student.id);
    form.set("question_key", question.key);
    form.set("revision", String(revision));
    form.set("respondent_kind", data.kind);
    form.set(
      "template_version",
      keepLegacy ? "1" : String(question.version ?? 2),
    );
    form.set("state", override ?? state);
    form.set("audience", audience);
    if (audience === "family") form.set("share_with_family", "yes");
    if (discussion) form.set("discussion_requested", "yes");
    form.set("structured_response", JSON.stringify(payload));
    form.set("answer", keepLegacy ? text : "");
    if (convert) form.set("confirm_conversion", "yes");
    if (keepLegacy && question.key === "P1")
      text
        .split("\n")
        .slice(0, 3)
        .forEach((p, i) => form.set(`priority_${i + 1}`, p));
    start(async () => {
      try {
        const result = await saveInterviewAnswer(form);
        if ("error" in result && result.error) {
          setError(result.error);
          return;
        }
        if ("answer" in result && result.answer) {
          const a = result.answer as InterviewAnswer;
          setRevision(a.revision);
          setSavedAnswer(a);
          setDirty(false);
          setNotice("Saved");
          onDirty(false);
          onSaved(a, move);
        }
      } catch {
        setError("Unable to save. Your response is still here. Try again.");
      }
    });
  }
  const responseField = (
    <Textarea
      id={`${id}-text`}
      label={
        question.format === "text"
          ? "Your response"
          : question.format === "confirm"
            ? "What would you like to update?"
            : question.format === "colleges"
              ? "What draws you, or why not? (optional)"
              : options.includes("other")
                ? "Tell us what else"
                : "Anything to add? (optional)"
      }
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        if (["deferred", "declined"].includes(state))
          setState("answered");
        changed();
      }}
      rows={question.format === "text" ? 4 : 2}
      maxLength={6000}
      placeholder="Notes and small details are welcome."
    />
  );
  return (
    <form
      data-question={question.key}
      id={
        savedAnswer
          ? `interview-answer-${savedAnswer.id}`
          : `interview-question-${question.key}`
      }
      tabIndex={-1}
      className="px-5 pb-5 pt-3 outline-none sm:px-8 sm:pb-7 sm:pt-5"
      onSubmit={(e) => {
        e.preventDefault();
        save("next");
      }}
    >
      <fieldset disabled={pending} className="min-w-0 space-y-4">
        <legend className="sr-only">{question.text}</legend>
        <h3 className="text-xl font-semibold leading-snug text-gray-900 sm:text-[1.625rem]">{question.text}</h3>
        {aiPrompt &&
          !["skip", "discuss", "declined", "deferred"].includes(state) && (
            <p className="callout callout-info">
              AI question to explore: {aiPrompt} Write your own response if it
              helps.
            </p>
          )}
        {legacy && !convert ? (
          <div className="space-y-4">
            <p className="text-sm font-medium">
              Earlier prompt:{" "}
              {
                questionFor(
                  question.key,
                  data.kind === "parent" ? "parent" : "student",
                  answer?.template_version ?? 1,
                )?.text
              }
            </p>
            <p className="text-sm text-gray-600">
              This is your earlier response. Its sharing and context choices are
              preserved. We have not guessed choices from your writing.
            </p>
            {legacyEditable ? (
              <Textarea
                id={`${id}-legacy`}
                name="answer"
                label="Your response"
                value={text || answer?.answer || ""}
                onChange={(e) => {
                  setText(e.target.value);
                  changed();
                }}
                maxLength={12000}
              />
            ) : (
              <p className="whitespace-pre-wrap rounded-lg bg-gray-50 p-3 text-sm">
                {answer?.answer || "No written response."}
              </p>
            )}
            <p className="text-xs text-gray-500">
              Earlier status: {answerStatus(answer)}
            </p>
            <Button
              variant="outline"
              type="button"
              onClick={() => {
                setConvert(true);
                setText(question.format === "text" ? (answer?.answer ?? "") : "");
                setOptions([]);
                setState("answered");
                changed();
              }}
            >
              Review and use the new format
            </Button>
          </div>
        ) : (
          <>
            {known && (
              <p className="text-lg font-medium text-primary-800">{known}</p>
            )}
            {question.stage === 2 && ESSAY_TAGS[question.key] && (
              <p className="text-xs text-gray-500">
                Useful for: {ESSAY_TAGS[question.key].join(" · ")}
              </p>
            )}
            {data.kind === "student" && collegeGuidance[question.key] && (
              <p className="text-sm leading-relaxed text-gray-600">{collegeGuidance[question.key]}</p>
            )}
            {question.format === "colleges" ? (
              <CollegePicker
                id={id}
                colleges={data.collegeOptions}
                selected={options}
                onChange={(next) => {
                  setOptions(next);
                  setState("answered");
                  changed();
                }}
              />
            ) : data.kind === "student" && question.key === "LIST_PRIORITIES" ? (
              <CollegePriorities
                id={id}
                choices={question.options ?? []}
                selected={options}
                active={state === "answered"}
                onChange={(next) => {
                  setOptions(next);
                  setState("answered");
                  changed();
                }}
              />
            ) : question.format === "rank" ? (
              <div className="space-y-3">
                {[0, 1, 2].map((index) => (
                  <Select
                    key={index}
                    id={`${id}-rank-${index}`}
                    label={`Priority ${index + 1}`}
                    value={options[index] ?? ""}
                    onChange={(e) => {
                      const next = [...options];
                      next[index] = e.target.value;
                      setOptions(next);
                      setState("answered");
                      changed();
                    }}
                    options={[
                      { value: "", label: "Choose a priority" },
                      ...(question.options ?? []).map((o) => ({
                        value: o.id,
                        label: o.label,
                      })),
                    ]}
                  />
                ))}
              </div>
            ) : question.options?.length ? (
              <fieldset
                className={
                  question.key === "FIT_STATES"
                    ? "grid grid-cols-2 gap-2 sm:grid-cols-3"
                    : question.format === "confirm" ? "grid gap-2 sm:grid-cols-2" : "space-y-2"
                }
              >
                <legend className={question.format === "multi" ? "mb-2 text-sm text-gray-600" : "sr-only"}>
                  {question.format === "multi"
                    ? question.maxChoices
                      ? `Choose up to ${question.maxChoices}`
                      : "Choose any that fit"
                    : "Choose what fits best today"}
                </legend>
                {question.options.map((option) => (
                  <label
                    key={option.id}
                    className="option-card"
                  >
                    <input
                      type={question.format === "multi" ? "checkbox" : "radio"}
                      name={`${id}-choice`}
                      value={option.id}
                      checked={options.includes(option.id) || (option.id === "undecided" && state === "unsure" && options.length === 0)}
                      onChange={() => choose(option.id)}
                    />
                    <span>{option.label}</span>
                  </label>
                ))}
              </fieldset>
            ) : null}
            {(question.format === "text" ||
              question.format === "colleges" ||
              options.includes("correction") ||
              options.includes("other")) &&
              responseField}
            {question.criterion && (
              <Select
                id={`${id}-importance`}
                label="How much does this matter?"
                value={importance}
                onChange={(e) => {
                  setImportance(
                    e.target.value as StructuredResponse["importance"],
                  );
                  changed();
                }}
                options={Object.entries(IMPORTANCE_LABELS).map(
                  ([value, label]) => ({ value, label }),
                )}
              />
            )}
          </>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <Button icon="back"
            variant="ghost"
            type="button"
            disabled={!canBack || dirty}
            onClick={onBack}
          >
            Back
          </Button>
          <Button type="submit" className="min-h-11">
            Save and continue
          </Button>
        </div>
        <details className="border-t border-gray-200 pt-3 text-sm text-gray-600">
          <summary className="cursor-pointer py-1">
            <span className="font-medium">Response options</span> <span className="text-xs">· {audience === "family" ? "Family and counseling team" : "You and counseling team"}{discussion && " · Discussion requested"}</span>
          </summary>
          {(!legacy || convert) && (
            <div className="space-y-2">
              {question.help && question.format !== "confirm" && question.help !== "Choose what fits today. It is okay for this to change." && <p>{question.help}</p>}
              {question.format !== "text" &&
                question.format !== "confirm" &&
                question.format !== "colleges" &&
                !options.includes("other") &&
                responseField}
              {!question.options?.some(option => option.id === "undecided") && (
                <label className="flex min-h-11 items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={state === "unsure"}
                    onChange={(e) => {
                      setState(e.target.checked ? "unsure" : "answered");
                      changed();
                    }}
                  />
                  I’m still figuring this out
                </label>
              )}
            </div>
          )}
          <div className="mt-2 space-y-1 rounded-lg bg-gray-50 px-3 py-2">
            {data.kind === "student" ? (
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  name="share_with_family"
                  checked={audience === "family"}
                  onChange={(e) => {
                    setAudience(e.target.checked ? "family" : "counselor");
                    changed();
                  }}
                />
                Allow my parents or guardians to see this response
              </label>
            ) : (
              <Select
                id={`${id}-audience`}
                label="Who can see this response"
                value={audience}
                onChange={(e) => {
                  setAudience(e.target.value as "family" | "counselor");
                  changed();
                }}
                options={[
                  { value: "counselor", label: "You and your counseling team" },
                  {
                    value: "family",
                    label: "Student, family and counseling team",
                  },
                ]}
              />
            )}
            {(!legacy || convert) && (
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={discussion}
                  onChange={(e) => {
                    setDiscussion(e.target.checked);
                    changed();
                  }}
                />
                I’d like to discuss this further with my counselor
              </label>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="ghost" onClick={() => save("stay")}>
              Save response
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() =>
                save(
                  "exit",
                  !text && !options.length && !legacy && state !== "unsure" ? "deferred" : undefined,
                )
              }
            >
              Save and exit
            </Button>
          </div>
          {(!legacy || convert) && (
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
              <button
                type="button"
                className="min-h-11 text-primary-700 underline"
                onClick={() => save("next", "deferred")}
              >
                Come back to this
              </button>
              <details>
                <summary className="flex min-h-11 cursor-pointer items-center text-gray-500">
                  Prefer not to answer?
                </summary>
                <p className="text-xs text-gray-500">
                  You do not need to explain or choose a preference.
                </p>
                <Button icon="reject"
                  variant="ghost"
                  type="button"
                  onClick={() => save("next", "declined")}
                >
                  Decline this question
                </Button>
              </details>
            </div>
          )}
          {savedAnswer?.respondent_kind === "student" &&
            savedAnswer.state === "answered" &&
            savedAnswer.answer.trim() && (
              <Button
                type="button"
                className="mt-3"
                variant="outline"
                disabled={dirty || pending}
                onClick={() => onStory(savedAnswer)}
              >
                Save as story
              </Button>
            )}
        </details>
      </fieldset>
      {error && (
        <p role="alert" className="mt-4 text-sm text-danger-700">
          {error}
        </p>
      )}
      <p role="status" className="mt-3 text-xs text-gray-500 empty:hidden">
        {pending ? "Saving your response…" : notice}
      </p>
    </form>
  );
}

function CollegePicker({
  id,
  colleges,
  selected,
  onChange,
}: {
  id: string;
  colleges: { id: string; name: string; state: string | null }[];
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const matches = term.length < 2
    ? []
    : searchColleges(colleges, term)
        .filter((c) => !selected.includes(c.id))
        .slice(0, 8);
  const full = selected.length >= MAX_COLLEGE_CHOICES;
  return (
    <div className="space-y-3">
      {selected.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Chosen colleges">
          {selected.map((collegeId) => {
            const college = colleges.find((c) => c.id === collegeId);
            return (
              <li key={collegeId} className="flex items-center gap-1 rounded-full bg-primary-50 py-1 pl-3 pr-1 text-sm text-primary-800">
                {college?.name ?? "College no longer listed"}
                <button
                  type="button"
                  className="flex h-8 w-8 items-center justify-center rounded-full hover:bg-primary-100"
                  aria-label={`Remove ${college?.name ?? "college"}`}
                  onClick={() => onChange(selected.filter((c) => c !== collegeId))}
                >
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div>
        <label htmlFor={`${id}-college-search`} className="field-label">
          {full ? `You've chosen ${MAX_COLLEGE_CHOICES} colleges` : "Search for a college"}
        </label>
        <input
          id={`${id}-college-search`}
          type="search"
          autoComplete="off"
          disabled={full}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Type at least two letters"
          className="field min-h-11"
        />
      </div>
      {matches.length > 0 && (
        <ul className="divide-y divide-gray-100 panel">
          {matches.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className="flex min-h-11 w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-gray-50"
                onClick={() => {
                  onChange([...selected, c.id]);
                  setSearch("");
                }}
              >
                <span>{c.name}</span>
                {c.state && <span className="text-xs text-gray-500">{c.state}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {term.length >= 2 && matches.length === 0 && (
        <p className="text-xs text-gray-500">
          No matching college in our catalog. Add it in the note below and your counselor will look it up.
        </p>
      )}
    </div>
  );
}

/**
 * The end of stage 1 for a student: what their answers do next, and the
 * button that records the milestone (unlocking personalized recommendations and telling
 * the counselor).
 */
function ListStageMilestone({
  studentId,
  answers,
  headingRef,
  onContinue,
  onBack,
}: {
  studentId: string;
  answers: InterviewAnswer[];
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  onContinue: () => void;
  onBack: () => void;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const answered = answers.filter((a) => a.state === "answered" || a.state === "unsure").length;
  const later = answers.filter((a) => a.state === "deferred").length;
  function finish(then: "explore" | "continue") {
    const form = new FormData();
    form.set("student_id", studentId);
    form.set("stage", "1");
    startTransition(async () => {
      const result = await reviewInterviewStage(form);
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      if (then === "explore") router.push("/student-explore");
      else {
        router.refresh();
        onContinue();
      }
    });
  }
  return (
    <section aria-labelledby="list-stage-milestone" className={`accent-card space-y-4 p-6 sm:p-8 ${TONE_EDGE.violet}`}>
      <div className="flex items-center gap-3">
        <IconTile icon="colleges" size="lg" />
        <p className={`eyebrow ${TONE_TEXT.violet}`}>Stage 1 complete</p>
      </div>
      <h2 id="list-stage-milestone" tabIndex={-1} ref={headingRef} className="scroll-mt-20 text-2xl font-semibold">
        Your college list profile is ready
      </h2>
      <p className="text-sm text-gray-700">
        {answered} {answered === 1 ? "answer" : "answers"} saved
        {later ? ` · ${later} marked to come back to` : ""}. Here is what happens when you finish this stage:
      </p>
      <ul className="list-disc space-y-2 pl-5 text-sm text-gray-700">
        <li>
          <strong>Get personalized recommendations.</strong> See how schools fit your answers and suggest colleges to your counselor.
        </li>
        <li>
          <strong>Your counselor is told.</strong> They see colleges scored against your answers and can add the schools you suggest.
        </li>
        <li>
          <strong>Nothing is locked in.</strong> Change any answer later and your matches update. Stage 2 is about your stories, for essays.
        </li>
      </ul>
      {error && (
        <p role="alert" className="text-sm text-danger-700">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2 pt-1">
        <Button icon="search" trailingIcon="next" loading={pending} onClick={() => finish("explore")}>
          Finish stage 1 and explore colleges
        </Button>
        <Button variant="outline" disabled={pending} onClick={() => finish("continue")}>
          Finish and go to stage 2
        </Button>
        <Button variant="ghost" icon="back" disabled={pending} onClick={onBack}>
          Back to stage 1
        </Button>
      </div>
    </section>
  );
}
