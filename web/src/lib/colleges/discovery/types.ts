import type { PageDiagnostic } from "./diagnostics";
import type { OfficialSource } from "../official/types";

export type DiscoveryCampus = { unitId: number; name: string; url: string; domain: string };
export type DiscoveryPage = { url: string; html: string; text: string; title: string };
export type Candidate = Pick<OfficialSource, "title" | "summary" | "category" | "evidence" | "academicYear"> & {
  page: number;
  field: string | null;
};

export const runStatuses = ["running", "complete", "no_pages", "no_facts", "failed"] as const;
export type RunStatus = typeof runStatuses[number];
export const discoveryFeeds = ["general", "rankings"] as const;
export type DiscoveryFeed = typeof discoveryFeeds[number];
export type DiscoveryOrigin = "manual" | "scheduled" | "retry";

export type DiscoverySummary = {
  scheduleUtc: string;
  canManage: boolean;
  campuses: { unitId: number; name: string }[];
  pending: { college: string; requestedAt: string }[];
  targetCount: number;
  eligibleCount: number;
  dailyLimit: number;
  attempted: number;
  pages: number;
  candidates: number;
  lastRun: string | null;
  recent: {
    trigger: DiscoveryOrigin; diagnostics: PageDiagnostic[]; retryOn: string | null;
    college: string; startedAt: string; status: RunStatus; pages: number; candidates: number }[];
};

export type DiscoveryCounters = {
  pages_checked: number; candidates: number; input_tokens: number; output_tokens: number;
};
