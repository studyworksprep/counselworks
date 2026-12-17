import type { SuggestionHistory } from "@/lib/db/queries";
import { COLLEGE_SUGGESTION_STATUS_LABELS, COLLEGE_SUGGESTION_STAFF_LABELS } from "@/lib/constants/colleges";
import { formatDate } from "@/lib/utils";

export function EarlierSuggestions({ history, staff = false }: { history: SuggestionHistory[]; staff?: boolean }) {
  if (!history.length) return null;
  const labels = staff ? COLLEGE_SUGGESTION_STAFF_LABELS : COLLEGE_SUGGESTION_STATUS_LABELS;
  return (
    <details className="mt-3 text-sm [overflow-wrap:anywhere]">
      <summary className="cursor-pointer font-semibold text-primary-700">Earlier suggestions ({history.length})</summary>
      <ol className="mt-2 space-y-3 border-l-2 border-gray-200 pl-3 text-gray-700">
        {history.map((item) => (
          <li key={item.id}>
            <p className="meta">Sent {formatDate(item.submitted_at)} · {labels[item.status]} {formatDate(item.decided_at ?? item.resolved_at)}</p>
            {item.note && <p className="whitespace-pre-wrap"><strong>{staff ? "Student" : "You"}</strong> · {item.note}</p>}
            {item.decision_note && <p className="whitespace-pre-wrap"><strong>{staff ? "Counselor" : "Your counselor"}</strong> · {item.decision_note}</p>}
          </li>
        ))}
      </ol>
    </details>
  );
}
