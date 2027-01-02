import { notFound } from "next/navigation";
import type { StaffSearchParams } from "@/lib/colleges/staff-discovery";
import { discoverColleges, getStudentsForSelect } from "@/lib/db/queries";
import { DiscoverClient } from "./discover-client";

interface Props {
  searchParams: Promise<StaffSearchParams>;
}

export default async function CollegeDiscoverPage({ searchParams }: Props) {
  const discovery = await discoverColleges(await searchParams);
  if (!discovery) notFound();
  const students = await getStudentsForSelect();
  return <DiscoverClient {...discovery} students={students} />;
}
