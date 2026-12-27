"use client";

import { useId, useState, useTransition } from "react";
import { SectionCard } from "@/components/cards/section-card";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Alert } from "@/components/ui/alert";
import { updateNotificationPrefs } from "@/lib/actions/notifications";
import type { NotificationPrefs } from "@/lib/notifications/prefs";

export type PrefsSurface = "staff" | "student" | "family";
type EmailPref = Exclude<keyof NotificationPrefs, "message_email">;

/**
 * The emails a person can switch off. `surfaces` follows who each job in
 * lib/queue/functions.ts writes to: essay emails go to students and staff,
 * the weekly digest to parents. The staff card keeps every switch.
 */
const EMAILS: { name: EmailPref; label: string; hint: string; surfaces: PrefsSurface[] }[] = [
  {
    name: "task_updates",
    label: "Task updates",
    hint: "When a task is assigned, reviewed or changed.",
    surfaces: ["staff", "student", "family"],
  },
  {
    name: "task_reminders",
    label: "Task reminders",
    hint: "When a task is due soon or overdue.",
    surfaces: ["staff", "student", "family"],
  },
  {
    name: "meeting_reminders",
    label: "Meeting reminders",
    hint: "The day before each meeting.",
    surfaces: ["staff", "student", "family"],
  },
  {
    name: "essay_updates",
    label: "Essay updates",
    hint: "Comments and review decisions.",
    surfaces: ["staff", "student"],
  },
  {
    name: "weekly_digest",
    label: "Weekly progress digest",
    hint: "A summary of the week, every Monday.",
    surfaces: ["staff", "family"],
  },
];

/**
 * Per-user notification preferences (fix plan 10.4) — one card, mounted in
 * staff and portal personal settings.
 */
export function NotificationPrefsCard({
  prefs,
  surface = "staff",
}: {
  prefs: NotificationPrefs;
  surface?: PrefsSurface;
}) {
  const prefix = useId();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await updateNotificationPrefs(formData);
      if (result.error) setError(result.error);
      else setSaved(true);
    });
  }

  return (
    <SectionCard title="Notifications" icon="email" tone="sky" headingId={`${prefix}-title`}>
      <form onSubmit={handleSubmit} onChange={() => setSaved(false)} className="space-y-6">
        {error && <Alert>{error}</Alert>}
        <div>
          <Select
            id={`${prefix}-message-email`}
            name="message_email"
            label="New message emails"
            defaultValue={prefs.message_email}
            options={[
              { value: "immediate", label: "Every message" },
              { value: "daily", label: "One daily digest" },
              { value: "off", label: "Off" },
            ]}
            className="max-w-xs"
          />
          <p className="field-hint">How often to email you about new messages.</p>
        </div>
        <fieldset>
          <legend className="field-label">Email me about</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {EMAILS.map(({ name, label, hint, surfaces }) =>
              surfaces.includes(surface) ? (
                <label key={name} className="option-card items-start py-3">
                  <input
                    type="checkbox"
                    name={name}
                    defaultChecked={prefs[name]}
                    aria-describedby={`${prefix}-${name}`}
                    aria-label={label}
                    className="mt-0.5"
                  />
                  <span className="min-w-0">
                    <span className="block font-semibold">{label}</span>
                    <span id={`${prefix}-${name}`} className="meta block font-normal">{hint}</span>
                  </span>
                </label>
              ) : (
                // Not sent to this person; carried so saving never changes it.
                prefs[name] && <input key={name} type="hidden" name={name} value="on" />
              )
            )}
          </div>
        </fieldset>
        <div className="flex items-center gap-3 border-t border-gray-200 pt-5">
          <Button type="submit" loading={isPending}>
            Save preferences
          </Button>
          <span role="status" className="text-sm font-medium text-success-700">{saved && "Saved"}</span>
        </div>
      </form>
    </SectionCard>
  );
}
