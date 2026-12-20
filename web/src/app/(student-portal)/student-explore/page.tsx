import { redirect } from "next/navigation";
import { parseFilters, filterParams } from "@/lib/colleges/student-filters";
import { parseBalanceFocus } from "@/lib/colleges/research-links";
import { getStudentExplore } from "@/lib/db/queries";
import { ExploreView } from "./explore-view";

interface Props {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function StudentExplorePage({ searchParams }: Props) {
  const params = await searchParams;
  const { q, page } = params;
  const filters = parseFilters(params);
  const filtered = Object.keys(filterParams(filters)).length > 0;
  // An empty query can disappear during navigation. A page number also
  // distinguishes browsing the full catalog from the recommendations view.
  const term = Array.isArray(q) ? q[0] : q;
  const search = term ?? (page === undefined && !filtered ? undefined : "");
  const focus = search === undefined ? parseBalanceFocus(params.balance) : undefined;
  const data = await getStudentExplore(search, Number(Array.isArray(page) ? page[0] : page), filters, focus);
  if (!data) redirect("/sign-in");
  return <ExploreView data={data} filters={filters} focus={focus} />;
}
