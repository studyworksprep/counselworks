import { ArrowLink } from "@/components/ui/arrow-link";
import { TONE_TILE } from "@/components/ui/area-tones";
import { SectionCard } from "./section-card";

/** Beside a form that adds one client: what to do once it is saved, and the way to add many. */
export function NextStepsCard({ steps, manyHint }: { steps: string[]; manyHint: string }) {
  return (
    <SectionCard title="After you save" icon="check" tone="slate" headingId="next-steps">
      <ol className="space-y-3">
        {steps.map((step, i) => (
          <li key={step} className="flex items-start gap-3 text-sm text-gray-700">
            <span className={`step-badge ${TONE_TILE.slate}`} aria-hidden="true">{i + 1}</span>
            <span className="pt-1">{step}</span>
          </li>
        ))}
      </ol>
      <p className="mt-5 border-t border-gray-200 pt-4 text-sm text-gray-600">
        {manyHint} <ArrowLink href="/students/import" icon="upload">Import a CSV</ArrowLink>
      </p>
    </SectionCard>
  );
}
