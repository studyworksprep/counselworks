import { redirect } from "next/navigation";
import {
  getStudentPortalData,
  getPortalNotesForStudent,
  getStudentEssays,
  getStudentListStageFinished,
} from "@/lib/db/queries";
import { StudentDashboardView } from "./student-dashboard-view";

export default async function StudentDashboardPage() {
  const [data, notes, essays, listStageFinished] = await Promise.all([
    getStudentPortalData(),
    getPortalNotesForStudent(),
    getStudentEssays(),
    getStudentListStageFinished(),
  ]);

  if (!data) {
    redirect("/sign-in");
  }

  return <StudentDashboardView data={data} notes={notes} essays={essays} listStageFinished={listStageFinished} />;
}
