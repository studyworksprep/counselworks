import { promptAnalysisSchema } from "@/lib/ai/schemas";

/**
 * The counselor's saved prompt analysis, shown to the student beside the
 * prompt it explains. It describes the prompt only (what the reader wants,
 * common pitfalls) and contains nothing about the student, so it is safe for
 * the portal. Staff run and refresh it from the essay editor's Prompt
 * analysis card, which says the student sees the result. Renders nothing
 * until an analysis has been saved.
 */
export function EssayPromptAnalysis({ analysis }: { analysis: unknown }) {
  const parsed = promptAnalysisSchema.safeParse(analysis);
  if (!parsed.success) return null;
  const { underlying_question, what_they_want_to_see, common_pitfalls } = parsed.data;
  return (
    <details className="mt-3 rounded-lg bg-primary-50 px-3 py-2 text-sm">
      <summary className="cursor-pointer font-medium text-primary-900">
        What this prompt is really asking
      </summary>
      <div className="mt-2 space-y-3 pb-1 text-gray-800">
        <p>{underlying_question}</p>
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-gray-600">
            What readers hope to see
          </p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {what_they_want_to_see.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-gray-600">
            Common pitfalls
          </p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {common_pitfalls.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-gray-600">
          From your counselor&apos;s AI-assisted analysis of the prompt. It is
          guidance about the question, not about your draft.
        </p>
      </div>
    </details>
  );
}
