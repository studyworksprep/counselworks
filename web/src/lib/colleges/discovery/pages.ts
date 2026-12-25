import { parse } from "next/dist/compiled/node-html-parser";
import { pageDiagnostic, rejectPage, type PageDiagnostic } from "./diagnostics";
import type { DiscoveryCampus, DiscoveryPage } from "./types";

const userAgent = "CounselworksCollegeResearch";
const normalize = (text: string) => text.replace(/\s+/g, " ").trim();
const maxPages = 4;
const maxRequests = 14; // Includes robots.txt and all redirects.
const maxDuration = 20_000;
const maxPageBytes = 2 * 1024 * 1024;

// A public campus homepage may link to student-owned sites, accounts and
// applications. Follow only known public subdomains of this pinned campus.
const publicHosts = new Set([
  "www", "academics", "catalog", "catalogs", "bulletin", "guide", "programs",
  "degrees", "majors", "college", "undergrad", "undergraduate", "admit", "apply",
  "admission", "admissions", "admissions-ug",
  "ugadmissions", "undergradadmissions", "admissions-undergraduate", "future",
  "aid", "finaid", "financialaid", "scholarships", "campuslife", "studentlife",
  "studentaffairs", "involvement", "activities", "clubs", "registrar",
]);

// Newsrooms and departments are used only by ranking discovery. Keep this
// list independent of the hosts permitted for program and activity discovery.
const rankingHosts = new Set([
  "www", "news", "newsroom", "newscenter", "today", "magazine", "communications",
  "about", "facts", "rankings", "ir", "oir", "oira", "institutionalresearch", "provost",
  "admission", "admissions", "academics", "college", "undergraduate",
  "business", "engineering", "nursing", "cs", "artsci", "education", "science",
  "news.business", "news.engineering",
]);

export function publicUrl(campus: DiscoveryCampus, href: string, base?: string) {
  return resolveCampusUrl(publicHosts, campus, href, base);
}

export function rankingUrl(campus: DiscoveryCampus, href: string, base?: string) {
  return resolveCampusUrl(rankingHosts, campus, href, base);
}

function resolveCampusUrl(hosts: ReadonlySet<string>, campus: DiscoveryCampus, href: string, base?: string): URL | null {
  if (!href || href.length > 1024 || href.startsWith("#") || /[\\?\x00-\x1f]/.test(href)) return null;
  try {
    const url = new URL(href, base);
    if (url.protocol !== "https:" || url.username || url.password || url.port || url.search) return null;
    const { hostname } = url;
    if (hostname !== campus.domain && hostname !== new URL(campus.url).hostname) {
      const suffix = "." + campus.domain;
      if (!hostname.endsWith(suffix) || !hosts.has(hostname.slice(0, -suffix.length))) return null;
    }
    // Avoid encoded separators, account/transaction endpoints and binary downloads.
    if (/%(?:2f|5c|3f|23|25)/i.test(url.pathname)) return null;
    const path = decodeURIComponent(url.pathname);
    if (!/^\/[a-z\d/_ .-]*$/i.test(path) || /\/\//.test(path)) return null;
    if (/(?:^|[./_-])(?:log-?in|log-?out|sign-?in|sign-?out|sso|cas|auth|account|portal|search|downloads?|files|admin|wp-admin|wp-login|api|register|subscribe|unsubscribe|donate|cart|checkout|submit|apply-now|application-form|forms?)(?:[./_-]|$)/i.test(path)) return null;
    if (/\.[^/]*\/?$/.test(path) && !/\.(?:s?html?|aspx?|php)$/i.test(path)) return null;
    url.hash = "";
    return url;
  } catch {
    return null;
  }
}

// Match robots wildcards as literal segments. Never execute a remote regex.
function matchesRule(pattern: string, path: string) {
  const anchored = pattern.endsWith("$");
  const segments = (anchored ? pattern.slice(0, -1) : pattern).split("*");
  if (!path.startsWith(segments[0])) return false;
  if (segments.length === 1) return !anchored || path === segments[0];
  let position = segments[0].length;
  for (const segment of segments.slice(1, -1)) {
    position = path.indexOf(segment, position);
    if (position < 0) return false;
    position += segment.length;
  }
  const last = segments[segments.length - 1];
  return anchored ? path.slice(position).endsWith(last) : path.includes(last, position);
}

function robots(text: string) {
  type Policy = { delay: number; rules: { pattern: string; allow: boolean }[] };
  const all: Policy = { delay: 300, rules: [] };
  const ours: Policy = { delay: 300, rules: [] };
  let named = false, inGroup = false;
  const active = new Set<Policy>();
  for (const line of text.split(/[\r\n]+/)) {
    const directive = line.split("#", 1)[0];
    const colon = directive.indexOf(":");
    if (colon < 0) continue;
    const name = directive.slice(0, colon).trim().toLowerCase();
    const value = directive.slice(colon + 1).trim();
    if (name === "user-agent") {
      if (inGroup) active.clear();
      inGroup = false;
      if (value === "*") active.add(all);
      if (value.toLowerCase() === userAgent.toLowerCase()) {
        active.add(ours);
        named = true;
      }
      continue;
    }
    inGroup = true;
    for (const policy of active) {
      if (name === "crawl-delay" && Number(value) > 0) policy.delay = Math.max(policy.delay, Number(value) * 1000);
      if ((name === "allow" || name === "disallow") && value) {
        policy.rules.push({ pattern: decodeURI(value), allow: name === "allow" });
      }
    }
  }
  const { delay, rules } = named ? ours : all;
  return {
    delay,
    allows(path: string) {
      const decoded = decodeURI(path);
      let length = -1, allowed = true;
      for (const { pattern, allow } of rules) {
        if (pattern.length < length || !matchesRule(pattern, decoded)) continue;
        allowed = pattern.length === length ? allowed || allow : allow;
        length = pattern.length;
      }
      return allowed;
    },
  };
}

// Content-Length can be absent or refer to compressed bytes. Bound the stream.
async function read(response: Response, isRobots: boolean) {
  const limit = isRobots ? 512 * 1024 : maxPageBytes;
  const mime = response.headers.get("content-type") || "";
  if (!response.body || response.status !== 200 || Number(response.headers.get("content-length")) > limit ||
      !(isRobots ? /^text\/plain\b/i : /^text\/html\b/i).test(mime) ||
      /attachment/i.test(response.headers.get("content-disposition") || "")) {
    await response.body?.cancel();
    return null;
  }
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let size = 0, body = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return body + decoder.decode();
      size += value.byteLength;
      if (size > limit) return null;
      body += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
}

const restricted = /\b(?:none|noindex|nofollow|noai|nosnippet)\b/i;

export function rankingCrawler(campus: DiscoveryCampus, request: typeof fetch, diagnostics?: PageDiagnostic[]) {
  return crawler(campus, request, rankingUrl, diagnostics);
}

function crawler(campus: DiscoveryCampus, request: typeof fetch, resolve = publicUrl, diagnostics?: PageDiagnostic[]) {
  const policies = new Map<string, ReturnType<typeof robots>>();
  const blocked = new Set<string>();
  const visited = new Set<string>();
  const deadline = Date.now() + maxDuration;
  let remaining = maxRequests, nextRequest = 0;
  const exhausted = () => remaining <= 0 || Date.now() >= deadline || nextRequest >= deadline;

  async function get(url: URL, isRobots: boolean, diagnostic?: PageDiagnostic, retry = true): Promise<Response | null> {
    if (blocked.has(url.origin) || exhausted()) return null;
    const wait = nextRequest - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    if (exhausted()) return null;
    remaining--;
    let response: Response;
    try {
      response = await request(url.href, {
        redirect: "manual", cache: "no-store", credentials: "omit",
        signal: AbortSignal.timeout(Math.min(5000, Math.max(1, deadline - Date.now()))),
        headers: { Accept: isRobots ? "text/plain" : "text/html", "User-Agent": userAgent + "/1.0 (+https://counselworks.io)" },
      });
    } catch (error) {
      if (!retry || !(error instanceof Error && error.name === "TimeoutError") || exhausted()) throw error;
      // Retry one timed-out request inside the original request and time caps.
      // Server responses, robots denials and Retry-After never enter this path.
      rejectPage(diagnostic, isRobots ? "Robots check timed out. Retried once." : "Page timed out. Retried once.");
      nextRequest = Date.now() + (policies.get(url.origin)?.delay ?? 300);
      return get(url, isRobots, diagnostic, false);
    }
    nextRequest = Date.now() + (policies.get(url.origin)?.delay ?? 300);
    if ([401, 403, 429].includes(response.status) || response.status >= 500 || response.headers.has("retry-after")) {
      rejectPage(diagnostic, (isRobots ? "Robots check" : "Page request") + " stopped (HTTP " + response.status + ").");
      blocked.add(url.origin);
      await response.body?.cancel();
      return null;
    }
    return response;
  }

  async function permitted(url: URL, diagnostic?: PageDiagnostic) {
    if (!policies.has(url.origin)) {
      const response = await get(new URL("/robots.txt", url), true, diagnostic);
      if (!response) return false;
      const missing = response.status === 404 || response.status === 410;
      const content = await read(response, true);
      if (!missing && (content === null || /<html|<!doctype/i.test(content))) {
        blocked.add(url.origin);
        return false;
      }
      const policy = robots(content ?? "");
      policies.set(url.origin, policy);
      nextRequest = Date.now() + policy.delay;
    }
    return policies.get(url.origin)!.allows(url.pathname);
  }

  async function visit(href: string) {
    let url = resolve(campus, href);
    let diagnostic: PageDiagnostic | undefined;
    const stop = (reason: string) => {
      if (diagnostic) diagnostic.status = "Skipped";
      rejectPage(diagnostic, reason);
      return null;
    };
    try {
      for (let hop = 0; url && hop <= 2; hop++) {
        if (visited.has(url.href) || blocked.has(url.origin)) return null;
        visited.add(url.href);
        diagnostic = pageDiagnostic(diagnostics, url.href);
        if (!(await permitted(url, diagnostic))) return stop("Robots policy disallowed the page or could not be read.");
        const response = await get(url, false, diagnostic);
        if (!response) return stop(exhausted() ? "Reached crawl limit." : "Site unavailable.");

        if ([301, 302, 303, 307, 308].includes(response.status)) {
          await response.body?.cancel();
          url = resolve(campus, response.headers.get("location") ?? "", url.href);
          if (!url || hop === 2) return stop("Redirect outside allowed pages or too many redirects.");
          if (diagnostic) diagnostic.status = "Redirected";
          continue;
        }
        const html = await read(response, false);
        if (!html) return stop(response.status === 200 ? "Empty, oversized or unsupported page." : "HTTP " + response.status);
        if (restricted.test(response.headers.get("x-robots-tag") ?? "")) return stop("Restricted by site policy.");
        const root = parse(html);
        for (const meta of root.querySelectorAll("meta[name]")) {
          if (/^(?:robots|CounselworksCollegeResearch)$/i.test(meta.getAttribute("name") ?? "") &&
              restricted.test(meta.getAttribute("content") ?? "")) return stop("Restricted by site policy.");
        }
        const title = normalize((root.querySelectorAll("title")[0] ?? root.querySelectorAll("h1")[0])?.text ?? "").slice(0, 200);
        const links = root.querySelectorAll("a[href]:not([download])").slice(0, 500);
        for (const element of root.querySelectorAll("script,style,nav,footer,template,noscript,svg,header")) element.remove();
        const text = normalize(root.structuredText);
        return { page: { html, text, title, url: url.href }, links };
      }
    } catch (error) {
      if (url) blocked.add(url.origin);
      return stop(error instanceof Error && error.name === "TimeoutError" ? "Request timed out." : "Fetch or parsing failed.");
    }
    return null;
  }
  return { visit, exhausted, visited };
}

type Topic = "major" | "entry" | "scholarship" | "campus";
type Link = { url: string; topic: Topic; score: number; depth: number };

function classify(label: string, url: URL, depth: number): Link | null {
  const text = normalize((label + " " + url.hostname.split(".")[0] + " " + url.pathname).toLowerCase().replace(/[-_/]/g, " "));
  if (/\b(?:graduate|postgraduate|masters?|doctoral|phd|mba|alumni|news|events?|online|transfer|jobs?|staff|log in|apply now)\b/.test(text)
    && !/\bundergrad(?:uate)?\b/.test(text)) return null;
  const candidate = (topic: Topic, score: number) => ({ url: url.href, topic, score, depth });
  if (/\b(?:scholarships?|merit aid)\b/.test(text)) return candidate("scholarship", 9);
  if (/\b(?:requirements?|prerequisites?|first year|freshm[ae]n|direct admission|selective majors?)\b/.test(text) &&
      !/\b(?:aid|finaid|financialaid)\b/.test(text)) return candidate("entry", 8);
  if (/\b(?:majors?|bachelor|degrees?|fields? of study|areas? of study|undergraduate programs?|academic programs?)\b/.test(text)) return candidate("major", 10);
  if (/\b(?:clubs?|student organi[sz]ations?|student activities|involvement|extracurriculars?)\b/.test(text)) return candidate("campus", 8);
  if (/\b(?:campus life|student life|campuslife|studentlife|student experience|life at)\b/.test(text)) return candidate("campus", 5);
  if (/\b(?:academics|undergraduate|programs|catalog)\b/.test(text) && !text.includes("admission")) return candidate("major", 3);
  if (/\b(?:aid|financialaid|finaid|affordability)\b/.test(text)) return candidate("scholarship", 2);
  if (/\badmissions?\b/.test(text)) return candidate("entry", 2);
  return null;
}

export async function discoverPages(campus: DiscoveryCampus, request: typeof fetch = fetch, diagnostics?: PageDiagnostic[]): Promise<DiscoveryPage[]> {
  const { visit, exhausted, visited } = crawler(campus, request, publicUrl, diagnostics);
  const links = new Map<string, Link>();
  const results: DiscoveryPage[] = [];
  const covered = new Set<Topic>();
  let target: Link | undefined;
  do {
    const result = await visit(target?.url ?? campus.url);
    if (result) {
      const { page } = result;
      if (!target || target.score < 5) pageDiagnostic(diagnostics, page.url, "Navigation");
      else if (page.text.length < 200) pageDiagnostic(diagnostics, page.url, "Too little text");
      else if (results.some((p) => p.text === page.text)) pageDiagnostic(diagnostics, page.url, "Duplicate page");
      else {
        pageDiagnostic(diagnostics, page.url, "Selected");
        results.push(page);
        covered.add(target.topic);
      }
      const depth = (target?.depth ?? 0) + 1;
      if (depth <= 2) {
        for (const anchor of result.links) {
          if (/\b(?:nofollow|ugc|sponsored)\b/i.test(anchor.getAttribute("rel") ?? "")) continue;
          const url = publicUrl(campus, anchor.getAttribute("href") ?? "", page.url);
          if (!url || visited.has(url.href)) continue;
          const link = classify(anchor.text.slice(0, 160), url, depth);
          if (!link || (depth === 2 && link.score < 5)) continue; // A hub needs another hop.
          if (link.score > (links.get(link.url)?.score ?? 0)) links.set(link.url, link);
        }
      }
    }
    // Prefer a new topic over fetching four variants of the same majors page.
    const rank = (link: Link) => link.score - (covered.has(link.topic) ? 12 : 0);
    target = [...links.values()].sort((a, b) => rank(b) - rank(a))[0];
    if (target) links.delete(target.url);
  } while (target && results.length < maxPages && !exhausted());
  return results;
}

export async function fetchPage(campus: DiscoveryCampus, url: string, request: typeof fetch = fetch): Promise<DiscoveryPage | null> {
  const result = await crawler(campus, request).visit(url);
  return result?.page ?? null;
}
