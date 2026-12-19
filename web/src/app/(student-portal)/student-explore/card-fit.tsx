import { StatusChip } from "@/components/ui/status-chip";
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
    <p className="text-sm text-gray-700">
      Review your written deal-breakers with your counselor. They don’t filter these results.
    </p>
  );
}

export function RequirementChecks({ reasons }: { reasons: string[] }) {
  if (!reasons.length) return null;
  return (
    <details className="border-t border-gray-100 text-sm">
      <summary className="py-2 font-semibold text-primary-800 hover:underline">
        {reasons.length} {reasons.length === 1 ? "requirement" : "requirements"} to check
      </summary>
      <ul className="list-disc space-y-1 pl-5 text-gray-700">
        {reasons.map((reason, i) => <li key={i}>{reason}</li>)}
      </ul>
    </details>
  );
}

type Fit = Pick<ExploreCollege, "fitComparisons">;

// Comparisons arrive in descending point order. Leave climate, weekend
// and individual aid estimates on the full profile, where their limitations can be explained.
export function cardComparisons(college: Fit) {
  const direct = college.fitComparisons.filter((item) =>
    !["LIST_WEATHER", "LIST_SATURDAY", "LIST_COST"].includes(item.questionKey)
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

export function CardFit({ college, field }: { college: Card; field: string | null }) {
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
      {college.excludedReasons.length > 0 && (
        <div className="inset text-sm">
          <StatusChip tone="problem">Outside your requirements</StatusChip>
          <ul className="mt-1 space-y-1 text-gray-700">
            {college.excludedReasons.map((reason, i) => <li key={i}>{reason}</li>)}
          </ul>
        </div>
      )}
      {field && !fieldShown && (
        <p className="inset text-sm"><strong>Reported program</strong> · {field}</p>
      )}
      {fits.length > 0 && (
        <div className="text-sm">
          <p className="eyebrow">Why it’s worth a look</p>
          <ul className="mt-1 space-y-1 text-gray-700">
            {fits.map((reason) => <li key={reason}>{reason}</li>)}
          </ul>
        </div>
      )}
      {facts.length > 0 && <p className="text-sm text-gray-600">{facts.join(" · ")}</p>}
      {differences.length > 0 && (
        <div className="text-sm">
          <p className="eyebrow">Other differences</p>
          <ul className="mt-1 space-y-1 text-gray-700">
            {differences.map((item) => <li key={item.questionKey}>{item.reason}</li>)}
          </ul>
        </div>
      )}
      <RequirementChecks reasons={college.unverifiedRequirements} />
    </>
  );
}
