/** The only rank fields needed by the list and search clients. */
export type DiscoveryRank = {
  rank: number;
  group: string;
  title: string;
  label: string;
  tied: boolean;
  edition: string;
};

export const national = "usnews-national-universities";
export const liberalArts = "usnews-national-liberal-arts-colleges";

/** Only compare positions within one list and edition, in either direction. */
export function compareRanks(a: DiscoveryRank | null, b: DiscoveryRank | null, descending = false) {
  if (!a || !b) return a ? -1 : b ? 1 : 0;
  if (a.group !== b.group) {
    if (a.group === national) return -1;
    if (b.group === national) return 1;
    return a.group.localeCompare(b.group);
  }
  return b.edition.localeCompare(a.edition) || (descending ? b.rank - a.rank : a.rank - b.rank);
}
