import { notFound } from "next/navigation";
import {
  getStudentByIdCached,
  getRecommendersForStudent,
  getStudentTestSittings,
} from "@/lib/db/queries";
import { TestingPlanCard } from "@/components/testing/testing-plan-card";
import {
  AcademicsCard,
  ActivitiesCard,
  AwardsCard,
  PreferencesCard,
  ProfileProgress,
  ProfileStats,
  TestHistoryCard,
  parseRecordRows,
  type ProfileRecord,
} from "@/components/profile/profile-view";
import { ProfileEditButton } from "../profile-card";
import { RecommendersCard } from "../recommenders-card";

interface Props {
  params: Promise<{ id: string }>;
}

/**
 * Student Profile (fix plan 13.0): the academic record and preferences
 * the scorer/fit analysis reads — intake fields, testing plan, activities
 * and awards, recommenders. Edited here, read everywhere else. The layout
 * is shared with the student's own Profile page (profile-view.tsx).
 */
export default async function StudentProfilePage({ params }: Props) {
  const { id } = await params;
  const [student, recommenders, sittings] = await Promise.all([
    getStudentByIdCached(id),
    getRecommendersForStudent(id),
    getStudentTestSittings(id),
  ]);
  if (!student) return notFound();

  const profile = Array.isArray(student.student_profiles)
    ? student.student_profiles[0]
    : student.student_profiles;

  const record: ProfileRecord = {
    school_name: student.school_name ?? null,
    school_type: student.school_type ?? null,
    gpa_unweighted: student.gpa_unweighted ?? null,
    gpa_weighted: student.gpa_weighted ?? null,
    class_rank: student.class_rank ?? null,
    academic_interests: student.academic_interests ?? null,
    extracurricular_summary: student.extracurricular_summary ?? null,
    intended_majors: parseRecordRows(student.intended_majors_json).map((m) => String(m.name ?? "")).filter(Boolean),
    sat_score: profile?.sat_score ?? null,
    act_score: profile?.act_score ?? null,
    geographic_preferences: profile?.geographic_preferences ?? null,
    target_school_type: profile?.target_school_type ?? null,
    budget_range: profile?.budget_range ?? null,
    financial_aid_interest: profile?.financial_aid_interest ?? null,
    financial_aid_needed: profile?.financial_aid_needed ?? false,
    citizenship_status: profile?.citizenship_status ?? "",
    testing_summary_json: profile?.testing_summary_json ?? null,
    activities_json: profile?.activities_json ?? null,
    awards_json: profile?.awards_json ?? null,
    intake_submitted_at: profile?.intake_submitted_at ?? null,
  };
  const emptyHint = "Nothing recorded yet. Use Edit at the top of the page to add it.";

  return (
    <div className="space-y-6">
      <ProfileProgress
        profile={record}
        title="Profile and preferences"
        hint="College recommendations and fit analysis read from this record."
        action={
          <ProfileEditButton
            studentId={id}
            profile={{
              sat_score: record.sat_score,
              act_score: record.act_score,
              geographic_preferences: record.geographic_preferences,
              target_school_type: record.target_school_type,
              financial_aid_needed: profile?.financial_aid_needed ?? null,
              financial_aid_interest: record.financial_aid_interest,
              budget_range: record.budget_range,
              citizenship_status: profile?.citizenship_status ?? null,
              testing_summary_json: record.testing_summary_json,
              activities_json: record.activities_json,
              awards_json: record.awards_json,
            }}
          />
        }
      />
      <ProfileStats profile={record} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-7">
          <AcademicsCard profile={record} />
          <ActivitiesCard profile={record} emptyHint={emptyHint} />
          <AwardsCard profile={record} emptyHint={emptyHint} />
        </div>
        <div className="min-w-0 space-y-6 lg:col-span-5">
          <PreferencesCard profile={record} />
          <TestHistoryCard profile={record} emptyHint={emptyHint} />
          <TestingPlanCard studentId={id} sittings={sittings} />
          <RecommendersCard studentId={id} recommenders={recommenders} />
        </div>
      </div>
    </div>
  );
}
