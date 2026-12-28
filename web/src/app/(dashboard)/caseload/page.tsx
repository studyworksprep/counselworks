import { notFound } from "next/navigation";
import type { CaseloadFilters } from "@/lib/applications/caseload";
import { getCounselorCaseload } from "@/lib/db/queries";
import { CaseloadView } from "./caseload-view";

const FILTER_KEYS = ["search", "counselor", "year", "college", "attention", "page"] as const;

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function CaseloadPage({ searchParams }: Props) {
  const raw = await searchParams;
  const filters: CaseloadFilters = Object.fromEntries(
    FILTER_KEYS.map((key) => [key, typeof raw[key] === "string" ? raw[key] : undefined])
  );
  const data = await getCounselorCaseload(filters);
  if (!data) return notFound();
  return <CaseloadView data={data} filters={filters} />;
}
