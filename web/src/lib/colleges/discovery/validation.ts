import { questionFor } from "../../interview/template";
import type { DiscoveryPage } from "./types";

export const fields = (questionFor("LIST_FIELDS", "student")?.options ?? []).filter(({ id }) => id !== "other");

// A dated page may not become an evergreen claim through a missing year.
// Both short and four-digit endings appear in university catalogs.
export function pageEdition(page: Pick<DiscoveryPage, "title" | "text">) {
  const text = page.title + " " + page.text;
  const editions = new Set<string>();
  for (const [, start, end] of text.matchAll(/\b(20\d\d)\s*[-–—]\s*(?:20)?(\d\d)\b/g)) {
    if (String(Number(start) + 1).slice(-2) === end) editions.add(start + "–" + end);
  }
  return editions.size === 0 ? null : editions.size === 1 ? [...editions][0] : undefined;
}
