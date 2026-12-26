import type { Slot } from "./slots";

/**
 * Open times grouped for the parent's day and time pickers. Slots are UTC
 * instants; the day and the part of the day are read in the viewer's zone.
 */

export interface SlotDay {
  /** Calendar day in the viewer's zone (YYYY-MM-DD). */
  day: string;
  slots: Slot[];
}

/** The calendar day an instant falls on in `timeZone` (YYYY-MM-DD). */
export function slotDay(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date(iso));
}

/** Slots by day, in the order given (soonest first). */
export function groupSlotsByDay(slots: readonly Slot[], timeZone: string): SlotDay[] {
  const days = new Map<string, Slot[]>();
  for (const slot of slots) {
    const day = slotDay(slot.start, timeZone);
    const list = days.get(day);
    if (list) list.push(slot);
    else days.set(day, [slot]);
  }
  return Array.from(days, ([day, list]) => ({ day, slots: list }));
}

const PARTS = [
  { label: "Morning", until: 12 },
  { label: "Afternoon", until: 17 },
  { label: "Evening", until: 24 },
] as const;

/** One day's slots split into morning, afternoon and evening; empty parts are left out. */
export function groupSlotsByPart(slots: readonly Slot[], timeZone: string): { label: string; slots: Slot[] }[] {
  const hour = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hourCycle: "h23" });
  const groups = PARTS.map(({ label }) => ({ label: label as string, slots: [] as Slot[] }));
  for (const slot of slots) {
    const h = Number(hour.format(new Date(slot.start)));
    groups[PARTS.findIndex((part) => h < part.until)].slots.push(slot);
  }
  return groups.filter((group) => group.slots.length > 0);
}
