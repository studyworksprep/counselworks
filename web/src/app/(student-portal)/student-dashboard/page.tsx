import { redirect } from "next/navigation";
import {
  getStudentPortalData,
  getPortalNotesForStudent,
  getStudentEssays,
} from "@/lib/db/queries";
import { StudentDashboardView } from "./student-dashboard-view";

export default async function StudentDashboardPage() {
  const [data, notes, essays] = await Promise.all([
    getStudentPortalData(),
    getPortalNotesForStudent(),
    getStudentEssays(),
  ]);

  if (!data) {
    redirect("/sign-in");
  }

  return <StudentDashboardView data={data} notes={notes} essays={essays} />;
}
