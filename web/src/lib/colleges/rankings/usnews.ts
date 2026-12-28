import "server-only";
import { createHash } from "node:crypto";
import { inflateSync } from "node:zlib";
import { z } from "zod";
import editions from "./editions.json";

// Digest of the unpacked, reviewed subset. Keep the PDF and actual results out of Git.
const checksum = "deada1e799e3103420cf6a9e3df0f90431d03ec8334c9e806254a2da4b28dc60";
const national = "National Universities";
const liberalArts = "National Liberal Arts Colleges";
const publicNational = "Public National Universities";
const guide = editions.find((e) => e.provider === "U.S. News & World Report" &&
  e.series === "best-colleges" && e.edition === "2027")!;

function interpretation(title: string) {
  if (title === national || title === liberalArts || title === publicNational) {
    const liberal = title === liberalArts;
    const weights: Record<string, number> = {
      "Graduation and retention": 31, "Peer assessment": 20, "Faculty resources": liberal ? 15 : 11,
      "Social mobility": 11, "Earnings": 10, "Financial resources": 8, "Test scores": 5,
    };
    if (!liberal) weights["Faculty research"] = 4;
    return {
      weights,
      explanation: title === publicNational
        ? "This list compares public institutions within National Universities. The overall list also includes private universities."
        : guide.explanation,
      takeaway: "These are the standard weights. When fewer than half of entering students reported test scores in successive years, the graduation rate received the test score weight. Compare schools in the same group and year.",
    };
  }
  if (title.startsWith("Social Mobility / ")) return {
    explanation: "U.S. News considers six-year graduation rates for Pell Grant recipients, how those rates compare with other students at the school, and the share of students who receive Pell Grants.",
    takeaway: "This measures how well the college serves students with financial need. Check your own aid offer to estimate your costs.",
  };
  if (!title.startsWith("Undergraduate ")) throw new Error("Unknown ranking group");
  const specialty = title.includes(" / ");
  const engineering = title.startsWith("Undergraduate Engineering");
  return {
    explanation: specialty
      ? "Deans and senior faculty could nominate up to 15 undergraduate programs in this specialty. U.S. News ranked programs by the number of nominations."
      : "Deans and senior faculty rated the academic quality of undergraduate programs they knew on a scale from 1 to 5. The ranking uses those peer assessments.",
    takeaway: engineering
      ? "Engineering programs are grouped by the highest degree the institution awards in engineering. Both lists evaluate undergraduate study."
      : title === "Undergraduate Nursing"
        ? "The list includes both four-year BSN and RN-to-BSN programs. Check which pathway the college offers."
        : "This measures the program’s reputation among academic peers. Check course offerings and access to the program separately.",
  };
}

const row = z.tuple([z.int().positive(), z.int().positive(), z.boolean(), z.int().min(38).max(85)]);
const snapshot = z.record(z.string().min(1), z.array(row).nonempty());

export function usNewsEditions(encoded: string | undefined) {
  if (!encoded) return [];
  const raw = inflateSync(Buffer.from(encoded, "base64"), { maxOutputLength: 65536 });
  if (createHash("sha256").update(raw).digest("hex") !== checksum) {
    throw new Error("Unreviewed U.S. News snapshot");
  }
  const groups = snapshot.parse(JSON.parse(raw.toString("utf8")));
  return Object.entries(groups).map(([title, rows]) => ({
    ...guide, title, series: "usnews-" + title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-$/, ""),
    verified: "2026-12-28",
    methodology: "https://www.usnews.com/education/best-colleges/articles/rankings-methodologies",
    ...interpretation(title),
    data: {
      rights: "licensed" as const,
      attribution: "U.S. News & World Report, Best Colleges 2027",
      // Only the two complete national lists specify their total population.
      fieldSize: title === national ? 421 : title === liberalArts ? 203 : undefined,
      entries: rows.map(([unitId, rank, tied, printedPage]) => ({ unitId, rank, tied, printedPage })),
    },
  }));
}
