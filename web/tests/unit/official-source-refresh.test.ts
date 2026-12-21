import { describe, expect, it } from "vitest";
import { officialSources } from "@/lib/colleges/official/manifest";
import { checkOfficialSource } from "@/lib/colleges/official/check";

// A manual maintenance check. CI and normal tests never visit universities.
// Capture candidate hashes only. Updating approved context requires review.
if (process.env.CHECK_COLLEGE_SOURCES === "1") {
  describe("Live official university pages", () => {
    for (const source of officialSources) {
      it(source.id, async () => {
        const row = await checkOfficialSource(source, fetch, (digest) => console.info(source.id, digest));
        expect(row.status, source.id + " " + row.issue).toMatch(/^(verified|review)$/);
        expect(row.evidence).toBe(source.evidence);
      }, 16000);
    }
  });
}

it("gives every checked campus fact a unique source key", () => {
  expect(new Set(officialSources.map((source) => source.id)).size).toBe(officialSources.length);
});
