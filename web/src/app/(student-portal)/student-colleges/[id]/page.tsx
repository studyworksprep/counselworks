import { notFound } from "next/navigation";
import { PrivateCollegeNoteEditor } from "@/components/colleges/private-college-note";
import { getCollegeWorkspace, getMyCollegeNote } from "@/lib/db/queries";
import { CollegeWorkspace } from "@/components/colleges/college-workspace";

export default async function StudentCollegeWorkspacePage({ params }: { params: Promise<{ id: string }> }) {
  const data = await getCollegeWorkspace((await params).id);
  if (!data || data.surface !== "student") notFound();
  const saved = await getMyCollegeNote(data.college.id);
  return (
    <CollegeWorkspace data={data}>
      <PrivateCollegeNoteEditor collegeId={data.college.id} collegeName={data.college.name} saved={saved} />
    </CollegeWorkspace>
  );
}
