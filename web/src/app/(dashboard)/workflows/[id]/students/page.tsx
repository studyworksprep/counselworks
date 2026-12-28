import { getActivePlanStudents } from "@/lib/db/queries";
import { PlanStudentsView } from "./plan-students-view";

export default async function ActivePlanStudents({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PlanStudentsView templateId={id} plans={await getActivePlanStudents(id)} />;
}
