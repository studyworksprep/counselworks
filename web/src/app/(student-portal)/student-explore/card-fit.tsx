import { StatusChip } from "@/components/ui/status-chip";
import { Icon } from "@/components/ui/icon";
import type { ExploreCollege } from "@/lib/db/queries";
import { settingLabel } from "@/lib/colleges/ipeds-locale";
import { humanizeToken } from "@/lib/utils";

const MAX_HIGHLIGHTS = 4;

function label(value: string | null) {
  return value?.trim() && value.trim().toLowerCase() !== "unknown" ? humanizeToken(value) : null;
}

function pct(v: number | null) {
  return v == null ? null : `${v.toLocaleString("en-US", { style: "percent", maximumFractionDigits: 2 })} admitted`;
}

function usd(v: number | null) {
  return v == null ? null : `$${Math.round(v).toLocaleString("en-US")} average net price`;
}

function size(v: number | null) {
  return v == null ? null : `${v.toLocaleString("en-US")} undergraduates`;
}

export function WrittenDealbreakers() {
  return (
    <p className="inset flex items-start gap-2 text-sm text-gray-700">
      <Icon name="warning" className="mt-0.5 h-4 w-4 text-warning-700" />
      <span>Review your written deal-breakers with your counselor. They don’t filter these results.</span>
    </p>
  );
}

export function RequirementChecks({ reasons }: { reasons: string[] }) {
  if (!reasons.length) return null;
  return (
    <details className="rounded-xl bg-warning-50 px-3 text-sm">
      <summary className="cursor-pointer py-2 font-semibold text-warning-700 hover:underline">
        {reasons.length} {reasons.length === 1 ? "requirement" : "requirements"} to check
      </summary>
      <ul className="list-disc space-y-1 pb-2.5 pl-5 text-gray-700">
        {reasons.map((reason, i) => <li key={i}>{reason}</li>)}
      </ul>
    </details>
  );
}

type Fit = Pick<ExploreCollege, "fitComparisons">;

// Comparisons arrive in descending point order. Leave climate
// and individual aid estimates on the full profile, where their limitations can be explained.
export function cardComparisons(college: Fit) {
  const direct = college.fitComparisons.filter((item) =>
    !["LIST_WEATHER", "LIST_COST"].includes(item.questionKey)
  );
  const matches = direct.filter((item) => item.status === "match");
  const differences = direct
    .filter((item) => item.status === "mismatch" && item.importance !== "requirement")
    .slice(-2).reverse();
  return { matches, differences };
}

type Card = Fit & Pick<ExploreCollege,
  "scorecard_id" | "locale_type" | "undergraduate_size" | "institution_type" | "acceptance_rate" | "net_price_avg" |
  "excludedReasons" | "unverifiedRequirements" | "factors" | "fieldEvidence"
>;

export function CardFit({ college, field, related }: { college: Card; field: string | null; related?: boolean }) {
  const { matches, differences } = cardComparisons(college);
  const highlights = matches.slice(0, MAX_HIGHLIGHTS);
  const factors = college.factors.slice(0, MAX_HIGHLIGHTS - highlights.length);
  const fits = [...highlights.map((item) => item.reason), ...factors];
  const conflicts = college.fitComparisons.filter((item) => item.status === "mismatch" && item.importance === "requirement");
  const shown = new Set([...highlights, ...differences, ...conflicts].map((item) => item.questionKey));
  const fieldShown = field && (highlights.some((item) => item.questionKey === "LIST_FIELDS" && item.reason.includes(field))
    || (field === college.fieldEvidence && !matches.some((item) => item.questionKey === "LIST_FIELDS") && factors.length > 0));
  const facts = [
    !shown.has("LIST_SIZE") && size(college.undergraduate_size),
    !shown.has("LIST_SETTING") && settingLabel(college),
    !shown.has("LIST_TYPE") && label(college.institution_type),
    pct(college.acceptance_rate),
    usd(college.net_price_avg),
  ].filter(Boolean);
  return (
    <>
      {facts.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Key facts">
          {facts.map((fact) => (
            <li key={String(fact)} className="rounded-full bg-canvas px-2.5 py-1 text-xs font-medium text-gray-700">{fact}</li>
          ))}
        </ul>
      )}
      {college.excludedReasons.length > 0 && (
        <div className="rounded-xl border border-danger-200 bg-danger-50 px-3 py-2.5 text-sm">
          <StatusChip tone="problem">Outside your requirements</StatusChip>
          <ul className="mt-1.5 space-y-1 text-gray-700">
            {college.excludedReasons.map((reason, i) => <li key={i}>{reason}</li>)}
          </ul>
        </div>
      )}
      {field && !fieldShown && (
        <p className="inset text-sm"><strong>{related ? "Related program" : "Reported program"}</strong> · {field}</p>
      )}
      {fits.length > 0 && (
        <div className="text-sm">
          <p className="eyebrow">Why it’s worth a look</p>
          <ul className="mt-1.5 space-y-1.5 text-gray-700">
            {fits.map((reason) => (
              <li key={reason} className="flex items-start gap-2">
                <Icon name="check" className="mt-0.5 h-4 w-4 text-success-700" /><span>{reason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {differences.length > 0 && (
        <div className="text-sm">
          <p className="eyebrow">Other differences</p>
          <ul className="mt-1.5 space-y-1.5 text-gray-700">
            {differences.map((item) => (
              <li key={item.questionKey} className="flex items-start gap-2">
                <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-gray-400" /><span>{item.reason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <RequirementChecks reasons={college.unverifiedRequirements} />
    </>
  );
}
