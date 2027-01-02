import { notFound } from "next/navigation";
import { CollegeRankings } from "@/components/colleges/college-rankings";
import {
  getCollegeDetail,
  getCollegeFitAnalysis,
  getCollegeResearchNotes,
  getCollegeScattergram,
} from "@/lib/db/queries";
import { CollegeDetailClient } from "./college-detail-client";

interface Props {
  params: Promise<{ collegeId: string }>;
}

export default async function CollegeDetailPage({ params }: Props) {
  const { collegeId } = await params;

  const [profile, fitAnalysis, researchNotes, scattergram] = await Promise.all([
    getCollegeDetail(collegeId),
    getCollegeFitAnalysis(collegeId),
    getCollegeResearchNotes(collegeId),
    getCollegeScattergram(collegeId),
  ]);

  if (!profile) notFound();
  const { college, rankingLinks } = profile;

  return (
    <CollegeDetailClient
      college={college}
      rankings={<CollegeRankings unitId={college.scorecard_id} links={rankingLinks} />}
      fitStudents={fitAnalysis.students.filter((s): s is NonNullable<typeof s> => s !== null)}
      researchNotes={researchNotes}
      scattergram={scattergram}
    />
  );
}
