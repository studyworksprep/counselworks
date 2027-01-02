import { notFound } from "next/navigation";
import {
  getStudentByIdCached,
  getStudentColleges,
  getCollegesForSelect,
  getPerCollegeWorkflowTemplates,
  getAidComparison,
  getStudentCollegeSuggestions,
} from "@/lib/db/queries";
import { StudentCollegeListClient } from "./student-college-list-client";
import { planningRanks } from "@/lib/colleges/rankings/discovery";
import { NetCostComparison } from "@/components/aid/net-cost-comparison";
import { StudentSuggestionsCard } from "@/components/colleges/student-suggestions-card";

interface Props {
  params: Promise<{ id: string }>;
}

export default async function StudentCollegesPage({ params }: Props) {
  const { id } = await params;
  const [student, collegeList, allColleges, perCollegeTemplates, aidRows, suggestions] =
    await Promise.all([
      getStudentByIdCached(id),
      getStudentColleges(id),
      getCollegesForSelect(),
      getPerCollegeWorkflowTemplates(),
      getAidComparison(id),
      getStudentCollegeSuggestions(id),
    ]);

  if (!student) return notFound();

  // Normalize Supabase join: colleges may come as object or array
  const normalized = collegeList.map((sc) => {
    const raw = sc as Record<string, unknown>;
    const college = Array.isArray(raw.colleges) ? raw.colleges[0] : raw.colleges;
    return {
      ...sc,
      colleges: college ? { ...college, ranks: planningRanks(college.scorecard_id) } : null,
    };
  });

  return (
    <>
      {suggestions.suggestions.length > 0 && (
        <div className="mb-6">
          <StudentSuggestionsCard studentId={student.id} suggestions={suggestions.suggestions} canDecide={suggestions.canDecide} />
        </div>
      )}
      <StudentCollegeListClient
        studentId={student.id}
        studentName={`${student.first_name} ${student.last_name}`}
        graduationYear={student.graduation_year}
        collegeList={normalized as Parameters<typeof StudentCollegeListClient>[0]["collegeList"]}
        allColleges={allColleges}
        perCollegeTemplates={perCollegeTemplates}
      />
      {aidRows.length > 0 && (
        <div className="mt-6">
          <NetCostComparison rows={aidRows} linkBase="/applications" />
        </div>
      )}
    </>
  );
}
