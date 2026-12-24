import entries from "./campuses.json";
import type { DiscoveryCampus } from "./types";

// Pin the starting URL and domain in code. A later import, a model response
// or a student-provided link cannot change where the worker may browse.
export const discoveryCampuses = new Map<number, DiscoveryCampus>(entries.map((entry) => {
  const host = new URL(entry.url).hostname;
  // Keep campus subdomains distinct on multi-campus systems.
  const domain = host === "new.trinity.edu" ? "trinity.edu" : host === "wp.stolaf.edu" ? "stolaf.edu" : host.replace(/^www\./, "");
  return [entry.unitId, { ...entry, domain }];
}));

// One shared homepage cannot identify which of these campuses offers a program.
export const discoveryTargets = [...discoveryCampuses.values()].filter((c) => c.domain !== "csbsju.edu");
export const eligibleCampuses = new Map(discoveryTargets.map((c) => [c.unitId, c]));

export function isDiscoveryId(id: string) {
  const match = /^discover-([1-9]\d{5})-[0-9a-f]{24}$/.exec(id);
  return !!match && eligibleCampuses.has(Number(match[1]));
}

export function isRankingId(id: string) {
  const match = /^ranking-([1-9]\d{5})-[0-9a-f]{24}$/.exec(id);
  return !!match && discoveryCampuses.has(Number(match[1]));
}
