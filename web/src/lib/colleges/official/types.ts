import type { RankingDetail } from "../rankings/claims";

export const categoryLabels = {
  major: "Majors",
  entry: "Entering a major",
  campus: "Campus life",
  scholarship: "Scholarships",
} as const;

// Each claim is bound to one reviewed page on one specific campus. No URL,
// snippet, or campus is assembled from a student answer or a form submission.
export type OfficialSource = {
  id: string;
  unitId: number;
  category: keyof typeof categoryLabels;
  title: string;
  summary: string;
  url: string;
  evidence: string;
  academicYear: string | null;
  field?: string;
};

export type OfficialFact = Omit<OfficialSource, "evidence"> & { checkedAt: string };
export type CheckStatus = "verified" | "review" | "changed" | "unavailable";
export const reviewDecisions = ["approved", "hidden"] as const;
export type ReviewableSource = OfficialSource | (Omit<OfficialSource, "category"> & { category: "ranking" });
export type SourceReviewRow = ReviewableSource & {
  ranking?: RankingDetail;
  discovered?: boolean;
  matchingField?: string;
  college: string;
  status: CheckStatus | "pending" | "expired";
  checkedAt: string | null;
  issue: string;
  revision: string | null;
  reviewId: string | null;
  decision: (typeof reviewDecisions)[number] | null;
  reviewedAt: string | null;
  published: boolean;
  needsReview: boolean;
};
