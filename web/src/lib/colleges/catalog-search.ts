function normalize(value: string) {
  return value
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[.'’]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\bsaint\b/g, "st");
}

// Use full campus names for ambiguous initials and nicknames. For other
// schools we also derive initials, so new catalog entries are searchable.
const aliases = new Map<string, string[]>([
  ["uf", ["university of florida"]],
  ["ucf", ["university of central florida"]],
  ["fiu", ["florida international university"]],
  ["fau", ["florida atlantic university"]],
  ["fsu", ["florida state university"]],
  ["usf", ["university of south florida", "university of san francisco"]],
  ["um", ["university of miami", "university of michigan ann arbor", "university of michigan"]],
  ["umiami", ["university of miami"]],
  ["famu", ["florida agricultural and mechanical university", "florida a and m university"]],
  ["mit", ["massachusetts institute of technology"]],
  ["nyu", ["new york university"]],
  ["bu", ["boston university"]],
  ["bc", ["boston college"]],
  ["gwu", ["george washington university"]],
  ["smu", ["southern methodist university"]],
  ["tcu", ["texas christian university"]],
  ["usc", ["university of southern california", "university of south carolina columbia", "university of south carolina"]],
  ["unc", ["university of north carolina at chapel hill", "university of north carolina chapel hill"]],
  ["uva", ["university of virginia"]],
  ["uga", ["university of georgia"]],
  ["ut austin", ["university of texas at austin", "university of texas austin"]],
  ["umich", ["university of michigan ann arbor", "university of michigan"]],
  ["penn", ["university of pennsylvania"]],
  ["upenn", ["university of pennsylvania"]],
  ["penn state", ["pennsylvania state university"]],
  ["psu", ["pennsylvania state university"]],
  ["caltech", ["california institute of technology"]],
  ["georgia tech", ["georgia institute of technology"]],
  ["virginia tech", ["virginia polytechnic institute and state university"]],
  ["washu", ["washington university in st louis"]],
  ["uchicago", ["university of chicago"]],
  ["uconn", ["university of connecticut"]],
  ["uiuc", ["university of illinois urbana champaign", "university of illinois at urbana champaign"]],
  ["umass", ["university of massachusetts amherst", "university of massachusetts"]],
  ["tamu", ["texas a and m university college station", "texas a and m university"]],
]);

/** Rank the full set before pagination. Equal matches keep the catalog order. */
export function searchColleges<T extends { name: string }>(colleges: readonly T[], term: string): T[] {
  if (!term.trim()) return [...colleges];
  const query = normalize(term);
  if (!query) return [];
  const compact = query.replaceAll(" ", "");
  const targets = aliases.get(query) ?? aliases.get(compact);
  const phrase = query.replace(/^uc\b/, "university of california");
  const parts = phrase.split(" ");
  const ranked: { college: T; rank: number }[] = [];

  for (const college of colleges) {
    const name = normalize(college.name);
    const campus = name.replace(/^the /, "").replace(/ main campus$/, "");
    const alias = targets?.indexOf(campus) ?? -1;
    const words = campus.split(" ");
    const initials = words.filter((w) => !/^(of|and|in|at|for|the)$/.test(w)).map((w) => w[0]).join("");
    let rank: number;
    if (name === query) rank = 0;
    else if (alias >= 0) rank = 1 + alias;
    else if (!targets && phrase === query && compact.length >= 2 && initials === compact) rank = 5;
    else if (name.startsWith(phrase + " ")) rank = 6;
    else if ((" " + name + " ").includes(" " + phrase + " ")) rank = 7;
    // An alias like MIT should not also surface Smith College or match
    // reordered words (U Miami and Miami University are different schools).
    else if (targets && (compact.length <= 3 || query.startsWith("u "))) continue;
    else if (name.startsWith(phrase)) rank = 8;
    else if (parts.every((part) => words.some((w) => w.startsWith(part)))) rank = 9;
    else if (phrase.length >= 3 && name.includes(phrase)) rank = 10;
    else continue;
    ranked.push({ college, rank });
  }

  return ranked.sort((a, b) => a.rank - b.rank).map(({ college }) => college);
}
