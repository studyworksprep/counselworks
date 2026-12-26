import { describe, expect, it } from "vitest";
import { groupSlotsByDay, groupSlotsByPart } from "@/lib/booking/days";

const slot = (start: string) => ({ start, end: start });

describe("booking days", () => {
  it("puts a slot on the viewer's own calendar day", () => {
    const slots = [slot("2026-12-29T04:30:00.000Z"), slot("2026-12-29T15:00:00.000Z")];
    expect(groupSlotsByDay(slots, "America/New_York").map((d) => [d.day, d.slots.length])).toEqual([
      ["2026-12-28", 1], ["2026-12-29", 1],
    ]);
    expect(groupSlotsByDay(slots, "UTC").map((d) => d.day)).toEqual(["2026-12-29"]);
  });

  it("splits a day at noon and 5 pm and leaves out empty parts", () => {
    const parts = groupSlotsByPart(
      ["05:00", "16:59", "17:00", "21:59", "22:00"].map((t) => slot(`2026-12-29T${t}:00.000Z`)), "America/New_York"
    );
    expect(parts.map((p) => [p.label, p.slots.length])).toEqual([["Morning", 2], ["Afternoon", 2], ["Evening", 1]]);
    expect(groupSlotsByPart([slot("2026-12-29T15:00:00.000Z")], "America/New_York").map((p) => p.label)).toEqual(["Morning"]);
  });
});
