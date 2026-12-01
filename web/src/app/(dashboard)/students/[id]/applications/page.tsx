import { notFound } from "next/navigation";
import { getApplications, getFirmTodayIso, getStudentByIdCached } from "@/lib/db/queries";
import { ApplicationsClient } from "@/app/(dashboard)/applications/applications-client";

interface Props {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ search?: string; round?: string }>;
}

/**
 * Student Applications (fix plan 13.0): the firm-wide Applications list,
 * pinned to this student — same component, same actions, the student
 * filter fixed and hidden. No second implementation to drift.
 */
export default async function StudentApplicationsPage({ params, searchParams }: Props) {
  const [{ id }, filters] = await Promise.all([params, searchParams]);
  const [student, applications, today] = await Promise.all([
    getStudentByIdCached(id),
    // Stage and deadline filter client-side so the overview counts the season.
    getApplications({
      search: filters.search,
      round: filters.round,
      studentId: id,
    }),
    getFirmTodayIso(),
  ]);
  if (!student) return notFound();

  return (
    <ApplicationsClient
      applications={applications}
      students={[]}
      today={today}
      embed={{ studentId: id, basePath: `/students/${id}/applications` }}
    />
  );
}
