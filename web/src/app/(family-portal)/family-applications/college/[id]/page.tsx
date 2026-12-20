import { notFound } from "next/navigation";
import { getCollegeWorkspace } from "@/lib/db/queries";
import { CollegeWorkspace } from "@/components/colleges/college-workspace";

/** A family's view of one college. It sits under Applications, like the student's. */
export default async function FamilyApplicationCollegePage({ params }: { params: Promise<{ id: string }> }) {
  const data = await getCollegeWorkspace((await params).id);
  if (!data || data.surface !== "family") notFound();
  return <CollegeWorkspace data={data} />;
}
