import { pageDiagnostic, type PageDiagnostic } from "./diagnostics";
import type { RankingProvider } from "../rankings/publishers";
import { rankingCrawler, rankingUrl } from "./pages";
import type { DiscoveryCampus, DiscoveryPage } from "./types";

export { rankingUrl };

// Official starting points, never ranking data. Each URL has to pass the same
// campus, redirect and robots checks as links found from the homepage.
const shared = "https://www.csbsju.edu/about/rankings-and-recognition/";
export const rankingSeeds = new Map<number, string[]>([
  [139658, ["https://news.emory.edu/stories/2026/09/us-news-emory-undergraduate-rankings"]],
  [134130, [
    "https://news.ufl.edu/2026/09/us-news-rankings/",
    "https://news.ufl.edu/2026/08/time-ranking/",
  ]],
  [134097, [
    "https://news.fsu.edu/news/university-news/2026/09/22/national-rankings-highlight-fsus-strength-in-student-success-academic-quality/",
    "https://news.fsu.edu/news/university-news/2026/07/21/florida-state-university-recognized-among-nations-best-most-affordable-institutions-by-money-magazine/",
  ]],
  [135726, ["https://news.miami.edu/mbs/stories/2026/09/business-school-earns-best-ever-u.s-news-ranking-breaks-into-top-40.html"]],
  [227757, [
    "https://news.rice.edu/news/2026/student-surveys-rank-rice-no-1-race-and-class-interaction-among-nations-best-campus-life",
    "https://news.rice.edu/news/2026/niche-ranks-rice-among-nations-best-across-academics-research-and-student-experience",
  ]],
  [126775, ["https://www.mines.edu/news/all-news/2026/forbes-ranks-mines-among-top-100-colleges-in-us.html"]],
  [110671, ["https://news.ucr.edu/articles/2026/09/16/uc-riverside-ranked-no-36-public-united-states"]],
  [174747, [shared]], [174792, [shared]],
]);

// Cues only prioritize links. Extracting a claim requires a separate check
// against the retrieved text, including a named publisher and edition.
const cues: Record<RankingProvider, RegExp> = {
  usnews: /\bu\.?\s*s\.?\s*news\b/i,
  niche: /\bniche\b/i,
  forbes: /\bforbes\b/i,
  princeton: /\bprinceton\s*review\b/i,
  money: /\bmoney\b/i,
  time: /\btime\b/i,
};
const providers = Object.keys(cues) as RankingProvider[];
const ranking = /\b(?:rank(?:s|ed|ings?)?|(?:best|top) (?:colleges?|universit(?:y|ies)|schools?|value)|stars?|ratings?|top \d+)\b/i;
const facts = /\b(?:facts|at a glance|accolades|recognition|distinctions|institutional research)\b/i;
const hub = /\b(?:news(?:room|center)?|media|today|about|business|engineering|nursing|computer science|ir|oir|oira)\b/i;
const graduateOnly = (text: string) => /\b(?:graduate|postgraduate|masters?|doctoral|phd|mba|law school)\b/i.test(text) &&
  !/\bundergrad(?:uate)?\b/i.test(text);

type Link = { url: string; depth: number; score: number; provider?: RankingProvider };

export async function discoverRankingPages(campus: DiscoveryCampus, request: typeof fetch = fetch, diagnostics?: PageDiagnostic[]): Promise<DiscoveryPage[]> {
  const { visit, exhausted, visited } = rankingCrawler(campus, request, diagnostics);
  const queue = new Map<string, Link>();
  const results: DiscoveryPage[] = [];
  const covered = new Set<RankingProvider>();
  const now = new Date();
  const season = now.getUTCFullYear() - Number(now.getUTCMonth() < 6);

  function add(url: URL, label: string, depth: number, seed = false) {
    if (visited.has(url.href)) return;
    const text = (label + " " + url.hostname.split(".")[0] + " " + url.pathname).replace(/[-_/]+/g, " ");
    if (graduateOnly(text)) return;
    // Prefer the latest announcement over old URLs, even pinned ones.
    const year = Number(text.match(/\b20\d{2}\b/)?.[0] ?? 0);
    if (year && year < season) return;
    const provider = providers.find((key) => cues[key].test(text));
    const direct = ranking.test(text) || (provider && provider !== "money" && provider !== "time");
    const score = seed ? 125 : direct ? (provider ? 80 : 65) : facts.test(text) ? 45 : depth === 1 && hub.test(text) ? 25 : 0;
    if (!score) return;
    const priority = score + (year ? 10 : 0);
    if (priority > (queue.get(url.href)?.score ?? 0)) {
      queue.set(url.href, { url: url.href, depth, provider, score: priority });
    }
  }

  // Give current university releases the first chance within the time budget.
  // Also crawl the homepage each time because annual announcements move.
  queue.set(campus.url, { url: campus.url, depth: 0, score: 120 });
  for (const href of rankingSeeds.get(campus.unitId) ?? []) {
    const url = rankingUrl(campus, href);
    if (url) add(url, "", 1, true);
  }
  const priority = (link: Link) => link.score - (link.provider && covered.has(link.provider) ? 30 : 0);
  while (queue.size && !exhausted() && results.length < 4) {
    const target = [...queue.values()].sort((a, b) => priority(b) - priority(a))[0];
    queue.delete(target.url);
    const result = await visit(target.url);
    if (!result) continue;
    const { page } = result;
    const article = page.title + " " + page.text;
    const mentions = providers.filter((key) => cues[key].test(article));
    if (!target.depth || target.score < 45) pageDiagnostic(diagnostics, page.url, "Navigation");
    else if (graduateOnly(page.title)) pageDiagnostic(diagnostics, page.url, "Graduate study only");
    else if (!mentions.length || !ranking.test(article)) pageDiagnostic(diagnostics, page.url, "No ranking cues");
    else if (results.some((other) => other.text === page.text)) pageDiagnostic(diagnostics, page.url, "Duplicate page");
    else {
      pageDiagnostic(diagnostics, page.url, "Selected");
      results.push(page);
      for (const key of mentions) covered.add(key);
    }
    if (target.depth >= 2) continue;
    for (const anchor of result.links) {
      if (/\b(?:nofollow|ugc|sponsored)\b/i.test(anchor.getAttribute("rel") ?? "")) continue;
      const url = rankingUrl(campus, anchor.getAttribute("href") ?? "", page.url);
      if (url) add(url, anchor.text.slice(0, 160), target.depth + 1);
    }
  }
  return results;
}

export async function fetchRankingPage(campus: DiscoveryCampus, url: string, request: typeof fetch = fetch): Promise<DiscoveryPage | null> {
  return (await rankingCrawler(campus, request).visit(url))?.page ?? null;
}
