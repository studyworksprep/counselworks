import type { OfficialSource } from "../official/types";

export type DiscoveryCampus = { unitId: number; name: string; url: string; domain: string };
export type DiscoveryPage = { url: string; html: string; text: string; title: string };
export type Candidate = Pick<OfficialSource, "title" | "summary" | "category" | "evidence" | "academicYear"> & {
  page: number;
  field: string | null;
};

export const runStatuses = ["running", "complete", "no_pages", "no_facts", "failed"] as const;
export type RunStatus = typeof runStatuses[number];
export type DiscoverySummary = {
  targetCount: number;
  eligibleCount: number;
  dailyLimit: number;
  attempted: number;
  pages: number;
  candidates: number;
  lastRun: string | null;
  recent: { college: string; startedAt: string; status: RunStatus; pages: number; candidates: number }[];
};

export type DiscoveryCounters = {
  pages_checked: number; candidates: number; input_tokens: number; output_tokens: number;
};
