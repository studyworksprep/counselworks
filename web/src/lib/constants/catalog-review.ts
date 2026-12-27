/**
 * Types of catalog suggestion (college_discrepancy_flags), as picked for bulk
 * approval and auto-approval. A type is "<field>:<effect>", or
 * "duplicate_link". The database derives a row's type in
 * private.catalog_flag_type (migration 00087), which must agree with this file.
 */
export const CATALOG_FIELDS = [
  { value: "name", label: "Name" },
  { value: "city", label: "City" },
  { value: "state_region", label: "State" },
  { value: "website_url", label: "Website" },
  { value: "institution_type", label: "Institution type" },
  { value: "locale_type", label: "Locale" },
] as const;

export const CATALOG_EFFECTS = [
  { value: "fill", label: "Fill in a blank", hint: "We have no value yet" },
  { value: "formatting", label: "Formatting only", hint: "Claude judged the meaning unchanged" },
  { value: "change", label: "Replace a value", hint: "Different from what we have" },
] as const;

export type CatalogField = (typeof CATALOG_FIELDS)[number]["value"];
export type CatalogEffect = (typeof CATALOG_EFFECTS)[number]["value"];
export type CatalogFieldType = `${CatalogField}:${CatalogEffect}`;

export const DUPLICATE_LINK_TYPE = "duplicate_link";

export const CATALOG_FIELD_LABELS: Record<string, string> =
  Object.fromEntries(CATALOG_FIELDS.map((f) => [f.value, f.label]));

/** Every type a firm may auto-approve. Duplicate links always need a person. */
export const AUTO_APPROVE_TYPES: CatalogFieldType[] = CATALOG_FIELDS.flatMap((f) =>
  CATALOG_EFFECTS.map((e) => `${f.value}:${e.value}` as const)
);

export const CATALOG_TYPE_LABELS: Record<string, string> = {
  ...Object.fromEntries(
    CATALOG_FIELDS.flatMap((f) =>
      CATALOG_EFFECTS.map((e) => [`${f.value}:${e.value}`, `${f.label}: ${e.label.toLowerCase()}`])
    )
  ),
  [DUPLICATE_LINK_TYPE]: "Link a possible duplicate",
};

export const CATALOG_TYPES = Object.keys(CATALOG_TYPE_LABELS);

export interface CatalogPendingType {
  type: string;
  /** Approving writes the proposed value. */
  ready: number;
  /** The catalog already holds the proposed value; approving only closes it. */
  current: number;
  /** The catalog was edited since; bulk approval leaves it for a person. */
  changed: number;
}

export interface CatalogReviewConfig {
  asOf: string;
  autoApproveTypes: string[];
  pending: CatalogPendingType[];
}
