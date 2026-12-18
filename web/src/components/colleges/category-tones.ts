import type { AreaTone } from "@/components/ui/area-tones";

/**
 * The color each college-list category carries wherever it appears (the
 * portal college cards, the balance strip): likelier admits read green,
 * targets take the brand color, reaches warm up to amber and rose.
 */
export const CATEGORY_TONES: Record<string, AreaTone> = {
  safety: "emerald",
  likely: "emerald",
  target: "indigo",
  reach: "amber",
  far_reach: "rose",
  unclassified: "slate",
};

export function categoryTone(category: string | null | undefined): AreaTone {
  return (category && CATEGORY_TONES[category]) || "indigo";
}
