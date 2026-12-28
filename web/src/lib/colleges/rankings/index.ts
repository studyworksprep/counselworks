import "server-only";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import offerings from "../ipeds-offerings.json";
import { buildCatalog, editionKey } from "./catalog";
import editions from "./editions.json";
import herd2024 from "./herd-2024.json";
import herd2025 from "./herd-2025.json";
import { usNewsEditions } from "./usnews";

// No catalog-wide payloads in client components. Results and methods are
// versioned together and selected only after the page has authorized the school.
const snapshots = new Map([
  [editionKey({ provider: "NSF · NCSES", series: "herd", edition: "FY 2025" }), herd2025],
  [editionKey({ provider: "NSF · NCSES", series: "herd", edition: "FY 2024" }), herd2024],
]);
const published = editions.map((edition) => {
  if (edition.data.rights === "link-only") return edition;
  const entries = snapshots.get(editionKey(edition));
  return { ...edition, data: { ...edition.data, entries } };
});

function load() {
  const encoded = process.env.USNEWS_BEST_COLLEGES_2027;
  if (encoded) {
    try {
      const licensed = usNewsEditions(encoded);
      const catalog = buildCatalog([...licensed, ...published], offerings.programs);
      if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) {
        const count = licensed.reduce((n, item) => n + item.data.entries.length, 0);
        console.info(`U.S. News 2027 verified · ${count} results across ${licensed.length} categories`);
      }
      return catalog;
    } catch {
      // A malformed edition must never take down the school profile or leak input.
      if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) throw new Error("U.S. News 2027 validation failed");
      console.error("U.S. News 2027 validation failed. Showing public results and guides only.");
    }
  }
  return buildCatalog(published, offerings.programs);
}

export const rankingsFor = load();
