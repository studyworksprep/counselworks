import { CompareToggle } from "@/components/colleges/comparison-picker";
import { ArrowLink } from "@/components/ui/arrow-link";
import { profileHref } from "@/lib/colleges/research-links";
import { notFound } from "next/navigation";
import { PrivateCollegeNoteEditor } from "@/components/colleges/private-college-note";
import { getCollegeWorkspace, getMyCollegeNote } from "@/lib/db/queries";
import { CollegeWorkspace } from "@/components/colleges/college-workspace";

export default async function StudentApplicationCollegePage({ params }: { params: Promise<{ id: string }> }) {
  const data = await getCollegeWorkspace((await params).id);
  if (!data || data.surface !== "student") notFound();
  const saved = await getMyCollegeNote(data.college.id);
  return (
    <CollegeWorkspace data={data}>
      <div className="flex flex-wrap items-center gap-3">
        <ArrowLink prefetch={false} href={profileHref(data.college.id, `/student-applications/college/${data.list.id}`)}>Research profile</ArrowLink>
        <CompareToggle collegeId={data.college.id} collegeName={data.college.name} />
      </div>
      <PrivateCollegeNoteEditor collegeId={data.college.id} collegeName={data.college.name} saved={saved} />
    </CollegeWorkspace>
  );
}
