"use client";

import { useState, useTransition } from "react";
import { SectionCard } from "@/components/cards/section-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { useWriteRefresh } from "@/lib/hooks/use-write-refresh";

export type SignAgreementAction = (formData: FormData) => Promise<{ error?: string }>;

/**
 * Parent-side consent + typed-signature form (fix plan 10.1), shared by the
 * family portal and the emailed signing link (12.7). The caller binds the
 * action, so the form never holds an id or a token.
 */
export function SignAgreementForm({ sign }: { sign: SignAgreementAction }) {
  const commitWrite = useWriteRefresh();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      const result = await sign(formData);
      if (result.error) setError(result.error);
      else commitWrite();
    });
  }

  return (
    <SectionCard title="Sign this agreement" icon="sign" tone="amber" headingId="sign-agreement">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <Alert>{error}</Alert>}
        <label className="option-card items-start py-3 leading-relaxed">
          <input type="checkbox" name="consent" required className="mt-1" />
          <span>
            I consent to conducting this transaction electronically and agree
            that typing my name below constitutes my legal signature on this
            agreement.
          </span>
        </label>
        <Input
          id="signed-name"
          name="signed_name"
          label="Full legal name"
          autoComplete="name"
          required
          placeholder="e.g. Alex Rivera"
        />
        <Button icon="sign" type="submit" loading={isPending} className="w-full">
          Sign agreement
        </Button>
      </form>
    </SectionCard>
  );
}
