# Catalog review

The Scorecard ingest suggests changes to existing colleges in `college_discrepancy_flags`. Firm admins review them one at a time at **Catalog review** (`/colleges/discrepancies`). The firm that operates the shared catalog can also approve by type and auto-approve types.

## Types

A type is a field (name, city, state, website, institution type, locale) plus an effect:

- **Fill in a blank**: the catalog had no value.
- **Formatting only**: Claude classified the difference as cosmetic.
- **Replace a value**: anything else, including suggestions Claude never classified.

Linking a possible duplicate is its own type. It can be approved in bulk but never automatically: it matches on name alone, and several colleges share a name.

The list lives in `src/lib/constants/catalog-review.ts` and in migration 00087 (`private.catalog_flag_type` and the settings constraint). A unit test keeps them equal.

## What approval does

Bulk and automatic approval compare each suggestion with the catalog as it is now:

- The catalog still has the original value: the change is applied.
- The catalog already has the proposed value: the suggestion is closed and nothing is written.
- The catalog was edited since: the suggestion stays pending for a person.

Bulk approval is one transaction and covers only suggestions that existed when the page was loaded. Approving a single row still applies the proposed value as shown.

## Auto-approval

**Settings → Firm & team administration → Catalog Auto-Approval** is off for every type until someone turns it on. It affects suggestions found by later ingests, not those already waiting. Applied rows show an **Auto-approved** badge under Approved. A value a reviewer rejected is not suggested again.

## Access

Both controls belong to owners and admins of the firm set as `operator_firm_id` for the `general` feed in `college_discovery_settings`. Other firms, counselors, students and parents do not see them, and the database refuses their calls. Students and parents see only the resulting college details.
