import "server-only";
import { compactPosition } from "./catalog";
import { rankingsFor } from "./index";
import { liberalArts, national, type DiscoveryRank } from "./rank-order";

export type { DiscoveryRank } from "./rank-order";

type Group = ReturnType<typeof rankingsFor.licensedGroups>[number];
let cache: { date: string; groups: Map<string, Group> } | undefined;

function currentGroups() {
  const date = new Date().toISOString().slice(0, 10);
  if (cache?.date !== date) {
    const groups = new Map<string, Group>();
    for (const group of rankingsFor.licensedGroups(date, "U.S. News & World Report")) {
      if (group.series.startsWith("usnews-")) groups.set(group.series, group);
    }
    cache = { date, groups };
  }
  return cache.groups;
}

/** Category metadata only. The underlying edition index stays on the server. */
export function rankingOptions(): Record<string, string> {
  const groups = currentGroups();
  const options: Record<string, string> = {};
  if (groups.has(national) || groups.has(liberalArts)) {
    options.overall = "National universities or liberal arts colleges";
  }
  for (const { series, title } of groups.values()) options[series] = title;
  return options;
}

function project(unitId: number, group?: Group): DiscoveryRank | null {
  const row = group?.lookup(unitId);
  if (!row || !group) return null;
  const { rank, tied } = row;
  const { series, title, edition } = group;
  return {
    rank, tied, group: series, title, edition,
    label: `${compactPosition(row)} · ${title} · ${edition}`,
  };
}

export function discoveryRank(unitId: number | null | undefined, group = "overall"): DiscoveryRank | null {
  if (!unitId) return null;
  const groups = currentGroups();
  if (group === "overall") {
    return project(unitId, groups.get(national)) ?? project(unitId, groups.get(liberalArts));
  }
  return project(unitId, groups.get(group));
}

/** Columns available in the two staff planning tables. */
export function planningRanks(unitId: number | null | undefined) {
  return {
    national: discoveryRank(unitId, national),
    liberalArts: discoveryRank(unitId, liberalArts),
    business: discoveryRank(unitId, "usnews-undergraduate-business"),
  };
}

export type PlanningRanks = ReturnType<typeof planningRanks>;

/** One row per series and edition, only for the campuses in this comparison. */
export function comparisonRanks(colleges: readonly { id: string; scorecard_id: number | null }[]) {
  return [...currentGroups().values()].flatMap(({ lookup, title, edition }) => {
    const positions: Record<string, string> = {};
    for (const { id, scorecard_id } of colleges) {
      const row = scorecard_id && lookup(scorecard_id);
      if (row) positions[id] = compactPosition(row);
    }
    return Object.keys(positions).length ? [{ title, edition, positions }] : [];
  });
}
