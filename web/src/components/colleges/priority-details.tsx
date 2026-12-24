import type { PriorityEffect } from "@/lib/colleges/list-fit";
import { priorityImpact } from "@/lib/interview/college-guidance";

function adjustment(points: number) {
  if (!points) return "No adjustment";
  return (points > 0 ? "+" : "−") + Math.abs(points) + (Math.abs(points) === 1 ? " point" : " points");
}

export function PriorityDetails({ priorities, staff = false }: {
  priorities: readonly PriorityEffect[];
  staff?: boolean;
}) {
  if (!priorities.length) return null;
  return (
    <details className="rounded-lg bg-gray-50 px-3 py-2 text-sm">
      <summary className="cursor-pointer py-1 font-semibold text-ink-900">
        {staff ? "How the student’s priorities shaped this match" : "How your priorities shaped this match"}
      </summary>
      <p className="mt-2 text-gray-600">
        The match already includes these adjustments. Each priority can give extra weight to one match and one
        difference. Missing information has no effect. The points describe personal fit and don’t predict admission.
      </p>
      <ol className="list-decimal space-y-3 py-3 pl-5">
        {priorities.map(({ id, label, points }) => (
          <li key={id}>
            <div className="flex flex-wrap justify-between gap-x-3 font-medium">
              <span>{label}</span>
              <span className="tabular-nums">{adjustment(points)}</span>
            </div>
            <p className="mt-0.5 text-gray-600">{priorityImpact[id]}</p>
          </li>
        ))}
      </ol>
    </details>
  );
}
