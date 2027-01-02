import { z } from "zod";

// Public snapshots live in Git. Licensed rows are supplied only on the server.
const https = z.url({ protocol: /^https$/ });
const label = z.string().trim().min(1);
const positive = z.int().positive();
const result = z.strictObject({
  unitId: z.int().min(100000).max(999999),
  rank: positive,
  tied: z.boolean(),
  rangeEnd: positive.optional(),
  value: z.number().nonnegative().optional(),
  estimated: z.boolean().optional(),
  components: z.record(label, z.number()).optional(),
});

const edition = z.strictObject({
  provider: label,
  series: z.string().regex(/^[a-z0-9-]+$/),
  title: label,
  edition: label,
  program: z.string().regex(/^\d{6}$/).optional(),
  published: z.iso.date(),
  verified: z.iso.date(),
  reviewBy: z.iso.date(),
  source: https,
  methodology: https,
  explanation: label,
  takeaway: label,
  weights: z.record(label, z.number().positive().max(100)).optional(),
  data: z.discriminatedUnion("rights", [
    z.strictObject({ rights: z.literal("link-only") }),
    z.strictObject({
      rights: z.literal("licensed"),
      attribution: label,
      fieldSize: positive.optional(),
      entries: z.array(result.pick({ unitId: true, rank: true, tied: true })
        .extend({ printedPage: positive })).nonempty(),
    }),
    z.strictObject({
      rights: z.literal("public"),
      permission: https,
      attribution: label,
      fieldSize: positive,
      valueUnit: z.literal("USD").optional(),
      entries: z.array(result).nonempty(),
    }),
  ]),
});

export type Edition = z.infer<typeof edition>;
type Result = z.infer<typeof result> & { printedPage?: number };
export type Ranking = { method: Omit<Edition, "data">; result: Result; fieldSize?: number;
  attribution: string; valueUnit?: "USD" };

type Identity = Pick<Edition, "provider" | "series" | "program" | "edition">;

export function editionKey({ provider, series, program, edition }: Identity) {
  return JSON.stringify([provider, series, program, edition]);
}

export type RankingSeries = { current: Ranking; history: Ranking[] };

export function buildCatalog(input: unknown, campuses: Record<string, string[]>) {
  const editions = z.array(edition).parse(input);
  const versions = new Set<string>();
  const series = new Map<string, typeof editions>();
  const byEdition = new Map<Edition, Map<number, Result>>();

  for (const item of editions) {
    const { provider, program, data, weights, published, verified, reviewBy } = item;
    const key = JSON.stringify([provider, item.series, program]);
    const version = editionKey(item);
    const group = series.get(key) ?? [];
    if (versions.has(version) || group.some((e) => e.published === published)) {
      throw new Error("Duplicate ranking edition");
    }
    if (published > verified || verified >= reviewBy) throw new Error("Invalid ranking dates");
    if (weights && Math.abs(Object.values(weights).reduce((a, b) => a + b, 0) - 100) > 0.001) {
      throw new Error("Ranking weights must sum to 100%");
    }
    versions.add(version);
    group.push(item);
    series.set(key, group);
    if (data.rights === "link-only") continue;

    const rows = new Map<number, Result>();
    const positions = new Map<number, Result>();
    const entries: Result[] = data.entries;
    for (const row of entries) {
      const { unitId, rank, rangeEnd, tied } = row;
      if (!Object.hasOwn(campuses, unitId) || rows.has(unitId)) throw new Error("Unknown or duplicate UNITID");
      if ((data.fieldSize && (rangeEnd ?? rank) > data.fieldSize) || (rangeEnd && (rangeEnd <= rank || tied))) {
        throw new Error("Invalid ranking position");
      }
      if ((row.value !== undefined) !== (data.rights === "public" && Boolean(data.valueUnit)) || (row.estimated && row.value === undefined)) {
        throw new Error("Missing ranking value or unit");
      }
      // A tied peer can fall outside the catalog. Never infer ties from this subset.
      const previous = positions.get(rank);
      if (previous && !(tied && previous.tied) && !(rangeEnd && previous.rangeEnd === rangeEnd)) {
        throw new Error("Inconsistent ranking tie or range");
      }
      positions.set(rank, row);
      rows.set(unitId, row);
    }
    const ordered = [...positions.values()].sort((a, b) => a.rank - b.rank);
    for (let i = 1; i < ordered.length; i++) {
      if ((ordered[i - 1].rangeEnd ?? 0) >= ordered[i].rank) throw new Error("Overlapping ranking ranges");
    }
    if (data.fieldSize && rows.size > data.fieldSize) throw new Error("Too many colleges");
    byEdition.set(item, rows);
  }

  for (const list of series.values()) list.sort((a, b) => b.published.localeCompare(a.published));

  function forCampus(unitId: number | null, today = new Date().toISOString().slice(0, 10)) {
    const rankings: RankingSeries[] = [];
    const guides: Ranking["method"][] = [];
    if (!unitId || !Object.hasOwn(campuses, unitId)) return { rankings, guides };

    for (const list of series.values()) {
      const available = list.filter((item) => item.verified <= today);
      const latest = available[0];
      if (!latest) continue;
      const { data, ...method } = latest;
      if (data.rights === "link-only") {
        if (!method.program || campuses[unitId].includes(method.program)) guides.push(method);
        continue;
      }
      // Avoid presenting an older result for a college missing in the latest release.
      if (!byEdition.get(latest)?.has(unitId)) continue;
      const results: Ranking[] = [];
      for (const item of available) {
        const row = byEdition.get(item)?.get(unitId);
        const { data, ...method } = item;
        if (data.rights === "link-only" || !row) continue;
        results.push({ method, result: row, fieldSize: data.fieldSize,
          attribution: data.attribution, valueUnit: data.rights === "public" ? data.valueUnit : undefined });
      }
      rankings.push({ current: results[0], history: results.slice(1) });
    }
    return { rankings, guides };
  }

  // Search invokes this once per day, then looks up each campus in the same
  // verified edition index as the profile. Never fall back to an earlier row.
  function licensedGroups(today: string, provider: string) {
    return [...series.values()].flatMap((list) => {
      const latest = list.find((item) => item.verified <= today);
      if (latest?.data.rights !== "licensed" || latest.provider !== provider) return [];
      const { series, edition, title } = latest;
      const rows = byEdition.get(latest)!;
      return [{ series, edition, title, lookup: (unitId: number) => rows.get(unitId) }];
    });
  }

  return Object.assign(forCampus, { licensedGroups });
}

export function compactPosition({ rank, tied, rangeEnd }: Pick<Result, "rank" | "tied" | "rangeEnd">) {
  return `#${rank}${rangeEnd ? "–" + rangeEnd : ""}${tied ? " (tie)" : ""}`;
}

export function position({ result, fieldSize }: Ranking) {
  const size = fieldSize ? " of " + fieldSize.toLocaleString("en-US") : "";
  return compactPosition(result) + size;
}
