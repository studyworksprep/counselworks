import { redirect } from "next/navigation";
import { PageShell } from "@/components/layout/page-shell";
import { FeatureBanner } from "@/components/cards/feature-banner";
import { getStudentProfile, getMyTestSittings } from "@/lib/db/queries";
import { StudentIntakeForm } from "./intake-form";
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

/**
 * The student's own profile. Same layout as the counselor's Profile tab
 * (profile-view.tsx), without the staff-only fields.
 */
export default async function StudentProfilePage() {
  const [data, sittings] = await Promise.all([
    getStudentProfile(),
    getMyTestSittings(),
  ]);

  if (!data) {
    redirect("/sign-in");
  }

  const profile = data.profile ?? null;

  const record: ProfileRecord = {
    // The school is in the page header.
    school_type: data.school_type ?? null,
    gpa_unweighted: data.gpa_unweighted ?? null,
    gpa_weighted: data.gpa_weighted ?? null,
    class_rank: data.class_rank ?? null,
    academic_interests: data.academic_interests ?? null,
    extracurricular_summary: data.extracurricular_summary ?? null,
    intended_majors: parseRecordRows(data.intended_majors_json).map((m) => String(m.name ?? "")).filter(Boolean),
    sat_score: profile?.sat_score ?? null,
    act_score: profile?.act_score ?? null,
    geographic_preferences: profile?.geographic_preferences ?? null,
    target_school_type: profile?.target_school_type ?? null,
    budget_range: profile?.budget_range ?? null,
    financial_aid_interest: profile?.financial_aid_interest ?? null,
    // Staff-only fields: never shown on the student's page.
    financial_aid_needed: null,
    citizenship_status: null,
    testing_summary_json: profile?.testing_summary_json ?? null,
    activities_json: profile?.activities_json ?? null,
    awards_json: profile?.awards_json ?? null,
    intake_submitted_at: profile?.intake_submitted_at ?? null,
  };
  const updateLabel = record.intake_submitted_at ? "Update my info" : "Complete my profile";
  const emptyHint = `Nothing added yet. Use "${updateLabel}" at the top of the page.`;

  return (
    <PageShell
      title="My Profile"
      description={`${data.school_name ? data.school_name + " \u00b7 " : ""}Class of ${data.graduation_year}`}
    >
      <div className="space-y-6">
        <ProfileProgress
          profile={record}
          title="Keep your profile up to date"
          hint="Your scores, activities and preferences power your counselor's college matching."
          action={
            <StudentIntakeForm
              profile={{
                sat_score: record.sat_score,
                act_score: record.act_score,
                geographic_preferences: record.geographic_preferences,
                target_school_type: record.target_school_type,
                financial_aid_needed: profile?.financial_aid_needed ?? null,
                financial_aid_interest: record.financial_aid_interest,
                budget_range: record.budget_range,
                citizenship_status: null,
                testing_summary_json: record.testing_summary_json,
                activities_json: record.activities_json,
                awards_json: record.awards_json,
              }}
              intakeSubmittedAt={record.intake_submitted_at}
            />
          }
        />
        <ProfileStats profile={record} />
        <FeatureBanner
          icon="interview"
          title="Get started with your interview"
          description="Explore your priorities, capture stories, and review them with your counselor. Return anytime."
          href="/student-interview"
          action="Open interview"
        />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="min-w-0 space-y-6 lg:col-span-7">
            <AcademicsCard profile={record} />
            <ActivitiesCard profile={record} emptyHint={emptyHint} />
            <AwardsCard profile={record} emptyHint={emptyHint} />
          </div>
          <div className="min-w-0 space-y-6 lg:col-span-5">
            <PreferencesCard profile={record} />
            <TestHistoryCard profile={record} emptyHint={emptyHint} />
            {/* Testing plan (fix plan 10.6) — read-only; staff manage it. */}
            <TestingPlanCard studentId="" sittings={sittings} readOnly />
          </div>
        </div>
      </div>
    </PageShell>
  );
}
