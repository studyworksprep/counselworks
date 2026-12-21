import "server-only";
import offerings from "../ipeds-offerings.json";
import { buildCatalog, editionKey } from "./catalog";
import editions from "./editions.json";
import herd2024 from "./herd-2024.json";
import herd2025 from "./herd-2025.json";

// No catalog-wide payloads in client components. Results and methods are
// versioned together and selected only after the page has authorized the school.
const snapshots = new Map([
  [editionKey({ provider: "NSF · NCSES", series: "herd", edition: "FY 2025" }), herd2025],
  [editionKey({ provider: "NSF · NCSES", series: "herd", edition: "FY 2024" }), herd2024],
]);
export const rankingsFor = buildCatalog(editions.map((edition) => {
  if (edition.data.rights === "link-only") return edition;
  const entries = snapshots.get(editionKey(edition));
  return { ...edition, data: { ...edition.data, entries } };
}), offerings.programs);
