import type { AreaTone } from "@/components/ui/area-tones";
import type { IconName } from "@/components/ui/icon";

/**
 * Each interview stage borrows the color of the area its answers feed:
 * the college list is violet (Colleges), experiences are rose (Writing),
 * and the review with the counselor is sky (Staying in touch).
 */
export const STAGE_LOOK: Record<number, { tone: AreaTone; icon: IconName }> = {
  1: { tone: "violet", icon: "colleges" },
  2: { tone: "rose", icon: "essays" },
  3: { tone: "sky", icon: "messages" },
};
export function stageLook(stage: number | undefined) {
  return STAGE_LOOK[stage ?? 0] ?? { tone: "indigo" as AreaTone, icon: "interview" as IconName };
}
