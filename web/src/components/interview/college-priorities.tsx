import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { priorityImpact, updatePriority } from "@/lib/interview/college-guidance";

export function CollegePriorities({
  id, choices, selected, active, onChange,
}: {
  id: string;
  choices: { id: string; label: string }[];
  selected: string[];
  active: boolean;
  onChange: (next: string[]) => void;
}) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-600">
        {active
          ? "Rank up to three. Your first choice gets the most weight where Explore can compare schools."
          : "Explore uses your priorities once you confirm your choices."}
      </p>
      {[0, 1, 2].map((index) => {
        const value = selected[index] ?? "";
        const label = choices.find((choice) => choice.id === value)?.label;
        const input = `${id}-rank-${index}`;
        const description = active && priorityImpact[value];
        return (
          <div key={input}>
            <div className="mb-1 flex min-h-8 items-center justify-between gap-2">
              <label htmlFor={input} className="field-label mb-0">Priority {index + 1}</label>
              {index > 0 && label && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label={`Move ${label} up to priority ${index}`}
                  onClick={() => onChange(updatePriority(selected, index - 1, value))}
                >
                  Move up
                </Button>
              )}
            </div>
            <Select
              id={input}
              value={value}
              disabled={index > selected.length}
              aria-describedby={description ? `${input}-impact` : undefined}
              onChange={(event) => onChange(updatePriority(selected, index, event.target.value))}
              options={[
                { value: "", label: value ? "Clear this priority" : "Choose a priority" },
                ...choices
                  .filter((choice) => choice.id === value || !selected.includes(choice.id))
                  .map((choice) => ({ value: choice.id, label: choice.label })),
              ]}
            />
            <p className="field-hint empty:mt-0" id={`${input}-impact`} aria-live="polite">
              {description}
            </p>
          </div>
        );
      })}
    </div>
  );
}
