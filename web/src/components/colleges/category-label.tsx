import { cn } from "@/lib/utils";
import { TONE_BAR } from "@/components/ui/area-tones";
import { COLLEGE_LIST_CATEGORY_LABELS } from "@/lib/constants/colleges";
import { categoryTone } from "./category-tones";

/** A list category in words, led by its color dot. */
export function CategoryLabel({ category }: { category: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span aria-hidden="true" className={cn("h-2.5 w-2.5 rounded-full", TONE_BAR[categoryTone(category)])} />
      {COLLEGE_LIST_CATEGORY_LABELS[category] ?? category}
    </span>
  );
}
