import { describe, expect, it } from "vitest";
import type { PageDiagnostic } from "@/lib/colleges/discovery/diagnostics";
import { discoveryCampuses } from "@/lib/colleges/discovery/targets";
import type { DiscoveryPage } from "@/lib/colleges/discovery/types";
import { rankingObservations } from "@/lib/colleges/rankings/extract";
import { recheckRanking } from "@/lib/colleges/rankings/observations";

const campus = discoveryCampuses.get(134130)!;
const now = Date.UTC(2026, 11, 27);
// Synthetic ranks and excerpts. No external calls or provider snapshots.
const page = (path: string, title: string, text: string): DiscoveryPage =>
  ({ url: "https://news.ufl.edu/" + path, title, text, html: "" });
const edition = "2027 U.S. News “Best Colleges” rankings";
const lead = "University of Florida is one of the best public universities, according to the " + edition + ".";
const publicResult = "UF placed No. 6 among public universities";
const paired = lead + " In the current U.S. News rankings, " + publicResult + " and 29th overall.";
const news = (text: string) => page("release", "UF in U.S. News", text);
const timeList = "“America’s Best Colleges of 2026–27” ranking";
const roundup = news(paired + " TIME magazine ranked UF No. 3 among public universities in its " + timeList + ".");
const time = page("time", "UF in TIME", "University of Florida was ranked No. 3 among public universities in the TIME magazine " +
  timeList.replace("–27", "-2027") + ".");
const list = "Forbes’ 2026 “The New Ivies” list";
const forbes = page("ivies", "University of Florida makes the list",
  "University of Florida is among the 12 public universities on " + list + ". " + list + " recognizes selected schools.");
const claim = { page: 0, provider: "usnews", edition: 2027, category: "Best Colleges", group: "Overall",
  value: "#6", tied: null, program: null, attribution: edition, evidence: publicResult };
const read = (pages: DiscoveryPage[], claims: unknown[] = [], log?: PageDiagnostic[]) =>
  rankingObservations(campus, pages, claims, now, log);

describe("ranking releases with several placements, publishers and cohorts", () => {
  it("recovers separate results, prefers the dedicated article and rechecks literal excerpts", () => {
    const pages = [roundup, time, forbes];
    const log: PageDiagnostic[] = [];
    const rows = read(pages, [claim], log);
    expect(rows.map((r) => [r.ranking.provider, r.ranking.edition, r.ranking.group, r.ranking.value])).toEqual([
      ["usnews", 2027, "Public universities", "#6"], ["usnews", 2027, "Overall", "#29"],
      ["time", 2027, "Public universities", "#3"], ["forbes", 2026, "Public universities", "Listed"],
    ]);
    expect(rows[2].source_url).toBe(time.url);
    expect(rows[3].ranking.category).toBe("The New Ivies");
    expect(log[0].rejections).toContain("Duplicate result on another university page.");
    expect(read([time, roundup]).filter((r) => r.ranking.provider === "time").map((r) => r.source_url)).toEqual([time.url]);
    for (const row of rows) {
      const source = pages.find((p) => p.url === row.source_url)!;
      const [anchor, quote] = row.evidence.split("\n");
      expect(source.text).toContain(quote);
      expect(source.text).toContain(anchor);
      const stored = { ...row, revision: "test" };
      expect(recheckRanking(stored, source, now).status).toBe("review");
      expect(recheckRanking(stored, { ...source, text: source.text.replace(quote, "updated") }, now).status).toBe("changed");
    }
  });

  it("rejects ambiguity, past editions, unrelated campuses, and non-placements", () => {
    for (const text of [
      paired.replace("current", "prior"), paired.replace("current", "2025"), paired.replace("current", "Forbes"),
      paired.replace("UF placed", "FSU placed"), paired.replace("University of Florida", "Florida State University"),
      paired.replace("2027", "September 3, 2027"), paired.replace("placed", "tied for"),
      paired.replace("No. 6", "top 6"), paired.replace("29th", "29–35th"), paired + " " + edition,
    ]) expect(read([news(text)]), text).toEqual([]);
    expect(read([{ ...time, text: time.text.replace("2026-2027", "2025-2027") }])).toEqual([]);
    expect(read([{ ...forbes, text: forbes.text.replace("University of Florida", "Another University") }])).toEqual([]);
    const streak = "UF in the top ten for the 7th consecutive year";
    expect(read([news(edition + " " + streak)], [{ ...claim, evidence: streak, value: "#7" }])).toEqual([]);
  });

  it("withholds conflicting cross-page values without losing the two other placements", () => {
    const changed = { ...time, text: time.text.replace("No. 3", "No. 2") };
    expect(read([roundup, changed]).map((r) => r.ranking.value)).toEqual(["#6", "#29"]);
  });

  it("never uses a related headline as an edition or a list size as a placement", () => {
    const evidence = "UF ranked No. 7 among public universities";
    const text = evidence + " in Forbes’ Top Colleges. Related Story " + list;
    const inferred = { ...claim, provider: "forbes", edition: 2026, evidence, attribution: list, value: "#7" };
    const log: PageDiagnostic[] = [];
    expect(read([news(text)], [inferred], log)).toEqual([]);
    expect(log[0].rejections).toEqual(["Publisher and edition quote missing or ambiguous in the supplied text."]);
    expect(read([news(evidence + ". " + list)], [inferred])).toEqual([]);
    const member = { ...inferred, evidence: forbes.text.split(".")[0], value: "#12", attribution: "on " + list };
    expect(read([forbes], [member]).map((r) => r.ranking.value)).toEqual(["Listed"]);
  });

  it("recovers only typographic differences and saves the original source spelling", () => {
    const source = news(edition + ". UF reached No. 6 in the nation’s colleges.");
    const typed = { ...claim, attribution: '2027 U.S. News "Best Colleges" rankings',
      evidence: "UF reached No. 6 in the nation's colleges." };
    expect(read([source], [typed])[0].evidence).toBe(edition + "\nUF reached No. 6 in the nation’s colleges.");
    const log: PageDiagnostic[] = [];
    expect(read([source], [{ ...typed, evidence: "UF reached No. 6 nationally." }], log)).toEqual([]);
    expect(log[0].rejections).toEqual(["Result quote missing or ambiguous in the supplied text."]);
    expect(read([{ ...source, text: source.text + " " + source.text }], [typed])).toEqual([]);
  });
});
