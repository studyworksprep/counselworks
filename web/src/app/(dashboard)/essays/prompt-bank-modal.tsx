"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/modals/modal";
import { SectionEmpty } from "@/components/cards/section-card";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { useToast } from "@/components/ui/toast";
import {
  saveEssayPrompt,
  archiveEssayPrompt,
  bulkCreateEssaysFromPrompts,
} from "@/lib/actions/essay-prompts";
import type { EssayPromptRow } from "@/lib/db/queries";

const createdMessage = (n: number) => `Created ${n} essay draft${n === 1 ? "" : "s"}`;

/**
 * Supplement prompt bank (fix plan 10.3): curate prompts (optionally tied
 * to a college) and bulk-create shared drafts for a student.
 */
export function PromptBankModal({
  open,
  onClose,
  prompts,
  students,
  colleges,
}: {
  open: boolean;
  onClose: () => void;
  prompts: EssayPromptRow[];
  students: { id: string; name: string }[];
  colleges: { id: string; name: string }[];
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [mode, setMode] = useState<"list" | "edit">("list");
  const [editing, setEditing] = useState<EssayPromptRow | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [studentId, setStudentId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await saveEssayPrompt(formData);
      if (result.error) setError(result.error);
      else {
        setMode("list");
        setEditing(null);
        router.refresh();
      }
    });
  }

  async function handleArchive(prompt: EssayPromptRow) {
    const ok = await confirm({
      title: "Archive this prompt?",
      body: `"${prompt.title}" leaves the prompt bank. Drafts already made from it stay as they are.`,
      confirmLabel: "Archive prompt",
      destructive: true,
    });
    if (!ok) return;
    setError(null);
    startTransition(async () => {
      const result = await archiveEssayPrompt(prompt.id);
      if (result.error) {
        setError(result.error);
        return;
      }
      setSelected((prev) => {
        const next = new Set(prev);
        next.delete(prompt.id);
        return next;
      });
      router.refresh();
    });
  }

  function handleBulkCreate() {
    setError(null);
    if (!studentId) {
      setError("Choose a student to create drafts for");
      return;
    }
    startTransition(async () => {
      const result = await bulkCreateEssaysFromPrompts(studentId, [
        ...selected,
      ]);
      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }
      toast(
        createdMessage("created" in result ? result.created ?? 0 : 0)
      );
      setSelected(new Set());
      onClose();
      router.refresh();
    });
  }

  return (
    <Modal
      open={open}
      onClose={() => !isPending && onClose()}
      title="Supplement prompt bank"
      description="Keep the prompts you assign, then turn them into drafts for a student."
      size="lg"
    >
      {mode === "edit" ? (
        <form onSubmit={handleSave} className="space-y-4">
          {error && <Alert>{error}</Alert>}
          {editing?.id && (
            <input type="hidden" name="prompt_id" value={editing.id} />
          )}
          <Input
            id="bank-title"
            name="title"
            label="Title"
            required
            defaultValue={editing?.title ?? ""}
            placeholder='e.g. "Why Us?", 250 words'
          />
          <Textarea
            id="bank-prompt_text"
            name="prompt_text"
            label="Prompt"
            required
            rows={4}
            defaultValue={editing?.prompt_text ?? ""}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              id="bank-college_id"
              name="college_id"
              label="College (optional)"
              placeholder="General prompt"
              defaultValue={editing?.college_id ?? ""}
              options={colleges.map((c) => ({ value: c.id, label: c.name }))}
            />
            <Input
              id="bank-word_limit"
              name="word_limit"
              label="Word limit"
              type="number"
              defaultValue={editing?.word_limit ?? ""}
              placeholder="e.g. 250"
            />
          </div>
          <div className="flex gap-3">
            <Button type="submit" loading={isPending}>
              Save prompt
            </Button>
            <Button icon="back"
              type="button"
              variant="outline"
              onClick={() => {
                setMode("list");
                setEditing(null);
              }}
            >
              Back
            </Button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          {error && <Alert>{error}</Alert>}

          {prompts.length === 0 ? (
            <SectionEmpty>No prompts yet. Add the supplements you assign every season.</SectionEmpty>
          ) : (
            <ul className="row-list max-h-80 overflow-y-auto">
              {prompts.map((p) => (
                <li key={p.id} className="list-row">
                  <label className="flex min-w-0 flex-1 basis-56 cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      checked={selected.has(p.id)}
                      onChange={() => toggle(p.id)}
                      aria-label={`Select ${p.title}`}
                      className="mt-1 h-4 w-4 shrink-0"
                    />
                    <span className="min-w-0">
                      <span className="block font-semibold text-gray-900 [overflow-wrap:anywhere]">{p.title}</span>
                      {(p.college_name || p.word_limit) && (
                        <span className="meta block">
                          {[p.college_name, p.word_limit && `${p.word_limit} words`].filter(Boolean).join(" · ")}
                        </span>
                      )}
                      <span className="meta line-clamp-2">{p.prompt_text}</span>
                    </span>
                  </label>
                  <div className="flex gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      icon="edit"
                      aria-label={`Edit ${p.title}`}
                      onClick={() => {
                        setError(null);
                        setEditing(p);
                        setMode("edit");
                      }}
                    >
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon="archive"
                      aria-label={`Archive ${p.title}`}
                      disabled={isPending}
                      onClick={() => void handleArchive(p)}
                    >
                      Archive
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap items-center gap-3 border-t border-gray-200 pt-4">
            <Button icon="add"
              size="sm"
              variant="outline"
              onClick={() => {
                setEditing(null);
                setMode("edit");
              }}
            >
              New prompt
            </Button>
            <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
              <Select
                aria-label="Create for student"
                placeholder="Choose a student"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                options={students.map((s) => ({ value: s.id, label: s.name }))}
                className="w-48"
              />
              <Button icon="add"
                size="sm"
                onClick={handleBulkCreate}
                disabled={selected.size === 0}
                loading={isPending}
              >
                Create {selected.size > 0 ? `${selected.size} ` : ""}draft
                {selected.size === 1 ? "" : "s"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
