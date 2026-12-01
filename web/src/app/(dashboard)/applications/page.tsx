import { getApplications, getFirmTodayIso, getStudentsForSelect } from "@/lib/db/queries";
import { ApplicationsClient } from "./applications-client";

interface Props {
  searchParams: Promise<{
    search?: string;
    student_id?: string;
    round?: string;
  }>;
}

export default async function ApplicationsPage({ searchParams }: Props) {
  const params = await searchParams;
  const [applications, students, today] = await Promise.all([
    // Stage and deadline (`due`) filter client-side so the season overview
    // counts the whole season within the other filters.
    getApplications({
      search: params.search,
      studentId: params.student_id,
      round: params.round,
    }),
    getStudentsForSelect(),
    getFirmTodayIso(),
  ]);

  return <ApplicationsClient applications={applications} students={students} today={today} />;
}
