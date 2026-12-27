"use client";
import { useState, useTransition } from "react";
import { useWriteRefresh } from "@/lib/hooks/use-write-refresh";
import { Button } from "@/components/ui/button";
import type { ButtonSize } from "@/components/ui/button-styles";
import { TASK_COMPLETION_MODES } from "@/lib/constants/tasks";
import { updateTaskStatus, linkTaskResource, actOnTaskDeliverable, configureTaskCompletion } from "@/lib/actions/tasks";
import type { TaskActions } from "@/lib/tasks/detail";
import type { TaskResourceLink } from "@/lib/constants/task-links";

export function TaskCompleteButton({ id, size }: { id: string; size?: ButtonSize }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const commitWrite = useWriteRefresh();
  return <div><Button icon="check" size={size} loading={pending} onClick={() => start(async () => {
    const result = await updateTaskStatus(id, "completed");
    setError(result.error ?? null);
    if (!result.error) commitWrite();
  })}>Mark complete</Button>{error && <p role="alert" className="mt-2 text-sm text-danger-700">{error}</p>}</div>;
}

export function TaskResourcePicker({ taskId, choices, selected }: { taskId: string; choices: TaskResourceLink[]; selected: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const commitWrite = useWriteRefresh();
  return <form className="space-y-3" onSubmit={event => {
    event.preventDefault(); const formData = new FormData(event.currentTarget);
    start(async () => { const result = await linkTaskResource(taskId, formData); setError(result.error ?? null); if (!result.error) commitWrite(); });
  }}>
    <label className="block"><span className="field-label">Linked work</span>
      <select name="resource" defaultValue={selected} className="field max-w-full">
        <option value="">No linked work</option>
        {selected && !choices.some(c => `${c.kind}:${c.id}` === selected) && <option value={selected}>Existing link unavailable — choose a replacement</option>}
        {choices.map(c => <option key={`${c.kind}:${c.id}`} value={`${c.kind}:${c.id}`}>{c.kind.replaceAll("_", " ")}: {c.title}</option>)}
      </select>
    </label>
    <p className="field-hint">Sharing a task does not change access to its linked work.</p>
    <Button type="submit" loading={pending} size="sm" variant="outline">Save linked work</Button>
    {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
  </form>;
}

/**
 * Hand in, review, reopen and retry. The page decides which apply
 * (taskActions in lib/tasks/detail.ts) and says why when none do.
 */
export function TaskDeliverableActions({ id, mode, actions, expected }: {
  id: string; mode: string; actions: TaskActions; expected: string | null;
}) {
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const commitWrite = useWriteRefresh();
  function act(action: string) {
    start(async () => {
      const result = await actOnTaskDeliverable(id, action, expected, feedback);
      setError(result.error ?? null);
      commitWrite();
    });
  }
  return <div className="space-y-3">
    {actions.review && <>
      <label className="block">
        <span className="field-label">Review feedback (required for changes)</span>
        <textarea rows={4} value={feedback} onChange={e => setFeedback(e.target.value)} className="field" />
      </label>
      <div className="flex flex-wrap gap-3">
        <Button icon="approve" loading={pending} onClick={() => act("approved")}>Approve submission</Button>
        <Button icon="edit" loading={pending} variant="outline" onClick={() => act("changes_requested")}>Request changes</Button>
      </div>
    </>}
    {(actions.submit || actions.reopen || actions.retry) && <div className="flex flex-wrap gap-3">
      {actions.submit && <Button icon="send" loading={pending} onClick={() => act("submit")}>{mode === "review_required" ? "Submit for review" : "Submit evidence"}</Button>}
      {actions.reopen && <Button icon="undo" variant="outline" loading={pending} onClick={() => act("reopen")}>Reopen task</Button>}
      {actions.retry && <Button icon="refresh" variant="outline" loading={pending} onClick={() => act("retry")}>Retry workflow</Button>}
    </div>}
    {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
  </div>;
}

export function TaskCompletionSettings({ id, mode, reviewer, reviewers, started }: {
  id: string; mode: string; reviewer: string | null; started: boolean; reviewers: { id: string; name: string }[];
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const commitWrite = useWriteRefresh();
  return <form className="space-y-3" onSubmit={e => {
    e.preventDefault(); const form = new FormData(e.currentTarget);
    start(async () => { const result = await configureTaskCompletion(id, form); setError(result.error ?? null); if (!result.error) commitWrite(); });
  }}>
    <label className="block"><span className="field-label">Completion requirement</span>
      {started && <input type="hidden" name="completion_mode" value={mode} />}
      <select name="completion_mode" disabled={started} defaultValue={mode} className="field">
        {TASK_COMPLETION_MODES.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
      </select>
    </label>
    <label htmlFor={`task-reviewer-${id}`} className="field-label">Reviewer</label>
      <select id={`task-reviewer-${id}`} name="reviewer_user_id" defaultValue={reviewer || ""} className="field">
        <option value="">Choose reviewer</option>{reviewers.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
      </select>
    <Button type="submit" loading={pending} size="sm" variant="outline">Save completion requirement</Button>
    {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
  </form>;
}
