import { redirect } from "next/navigation";
import { familyListEntry, type FamilyCollegeSource } from "@/lib/colleges/family-list";
import { getParentCollegeLists, getParentCollegeOutcomes } from "@/lib/db/queries";
import { FamilyCollegesView } from "./family-colleges-view";

type Props = { searchParams: Promise<{ view?: string | string[] }> };

export default async function FamilyCollegesPage({ searchParams }: Props) {
  const [{ view }, data] = await Promise.all([searchParams, getParentCollegeLists()]);
  if (!data) redirect("/sign-in");

  const items = data.colleges as unknown as FamilyCollegeSource[];
  const lists = data.students.map((student) => {
    const own = items.filter((item) => item.student_id === student.id);
    return { student, items: own, entries: own.flatMap((item) => familyListEntry(item) ?? []) };
  });
  // Anonymized firm history at each listed college (fix plan 13.2).
  const collegeIds = [...new Set(lists.flatMap(({ entries }) => entries.map(({ college }) => college.id)))];
  const outcomes = await getParentCollegeOutcomes(collegeIds);

  return <FamilyCollegesView lists={lists} outcomes={outcomes} cards={view === "cards"} />;
}
