import type { StatusTone } from "./tones";

/**
 * family_members.relationship_type — one spelling for the add-member form,
 * the member row editor, the CSV importer, and the family page label
 * (CLAUDE.md rule 4).
 */
export const FAMILY_RELATIONSHIP_OPTIONS = [
  { value: "parent", label: "Parent" },
  { value: "guardian", label: "Guardian" },
  { value: "sibling", label: "Sibling" },
  { value: "other", label: "Other" },
] as const;

export const FAMILY_RELATIONSHIP_VALUES = FAMILY_RELATIONSHIP_OPTIONS.map(
  (o) => o.value
);

export const FAMILY_RELATIONSHIP_LABELS: Record<string, string> =
  Object.fromEntries(FAMILY_RELATIONSHIP_OPTIONS.map((o) => [o.value, o.label]));

/** Where a household member stands with their portal account (derived, never stored). */
export const PORTAL_STATUS_LABELS = {
  active: "Portal active",
  pending: "Invite pending",
  none: "No portal account",
} as const;

export const PORTAL_STATUS_TONES: Record<keyof typeof PORTAL_STATUS_LABELS, StatusTone> = {
  active: "done",
  pending: "attention",
  none: "muted",
};
