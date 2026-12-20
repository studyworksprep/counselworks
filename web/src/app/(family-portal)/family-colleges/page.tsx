import { redirect } from "next/navigation";
import { PageShell } from "@/components/layout/page-shell";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Avatar } from "@/components/ui/avatar";
import { getParentCollegeLists, getParentCollegeOutcomes } from "@/lib/db/queries";
import { CollegeOutcomeHistory } from "@/components/colleges/college-outcome-history";
import {
  CollegeBalance,
  CollegeCategoryHeading,
  PortalCollegeCard,
} from "@/components/colleges/portal-college-card";
import { COLLEGE_BALANCE_CATEGORIES } from "@/lib/constants/colleges";
import { displayCategory } from "@/lib/colleges/list-guidance";

interface CollegeType {
  id: string;
  name: string;
  slug: string;
  acceptance_rate: number | null;
  sat_avg: number | null;
  tuition_out_state: number | null;
  net_price_avg: number | null;
  graduation_rate: number | null;
  usnews_national_rank: number | null;
}

// Includes "unclassified": a college the student added themself shows to the
// family before the counselor gives it a category.
const categoryOrder: string[] = COLLEGE_BALANCE_CATEGORIES.map((c) => c.value);

export default async function FamilyCollegesPage() {
  const data = await getParentCollegeLists();

  if (!data) {
    redirect("/sign-in");
  }

  const { students, colleges } = data;

  // Anonymized firm history at each listed college (fix plan 13.2).
  const collegeIds = colleges
    .map((item) => {
      const c = (item as Record<string, unknown>).colleges as
        | { id: string }
        | { id: string }[]
        | null;
      return Array.isArray(c) ? c[0]?.id : c?.id;
    })
    .filter((id): id is string => Boolean(id));
  const outcomes = await getParentCollegeOutcomes(collegeIds);

  // Build a map of student_id -> student info
  const studentMap: Record<string, { first_name: string; last_name: string; graduation_year: number | null }> = {};
  for (const s of students) {
    studentMap[s.id] = {
      first_name: s.first_name,
      last_name: s.last_name,
      graduation_year: s.graduation_year,
    };
  }

  // Group colleges by student_id
  const byStudent: Record<string, typeof colleges> = {};
  for (const item of colleges) {
    const sid = item.student_id;
    if (!byStudent[sid]) byStudent[sid] = [];
    byStudent[sid].push(item);
  }

  const hasColleges = colleges.length > 0;

  return (
    <PageShell
      title="College Lists"
      description="View your family's college research and planning"
    >
      {!hasColleges ? (
        <EmptyState
          icon={<Icon name="colleges" />}
          title="No colleges on any student's list yet"
          description="College lists will appear here as your students build them with their counselor."
        />
      ) : (
        <div className="space-y-10">
          {students.map((student) => {
            const studentColleges = byStudent[student.id];
            if (!studentColleges || studentColleges.length === 0) return null;

            // Group this student's colleges by category
            const grouped: Record<string, typeof studentColleges> = {};
            for (const item of studentColleges) {
              const cat = displayCategory(item.category);
              if (!grouped[cat]) grouped[cat] = [];
              grouped[cat].push(item);
            }

            const sortedCategories = categoryOrder.filter(
              (cat) => grouped[cat]?.length
            );
            const counts = Object.fromEntries(
              sortedCategories.map((cat) => [cat, grouped[cat].length])
            );

            return (
              <section key={student.id}>
                <div className="mb-4 flex items-center gap-3">
                  <Avatar firstName={student.first_name} lastName={student.last_name} />
                  <div className="min-w-0">
                    <h2 className="section-title">
                      {student.first_name} {student.last_name}
                    </h2>
                    {student.graduation_year && (
                      <p className="meta">Class of {student.graduation_year}</p>
                    )}
                  </div>
                </div>

                <div className="space-y-6">
                  <CollegeBalance counts={counts} />
                  {sortedCategories.map((category) => {
                    const items = grouped[category];
                    return (
                      <div key={category}>
                        <CollegeCategoryHeading
                          as="h3"
                          category={category}
                          count={items.length}
                        />
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                          {items.map((item) => {
                            const collegeRaw = (
                              item as Record<string, unknown>
                            ).colleges as CollegeType | CollegeType[] | null;
                            const c = collegeRaw
                              ? Array.isArray(collegeRaw)
                                ? collegeRaw[0]
                                : collegeRaw
                              : null;

                            if (!c) return null;

                            return (
                              <PortalCollegeCard
                                key={item.id}
                                headingLevel="h4"
                                href={`/family-applications/college/${item.id}`}
                                name={c.name}
                                category={item.category}
                                subtitle={
                                  item.round_type
                                    ? `Round: ${item.round_type.toUpperCase()}`
                                    : null
                                }
                                stats={c}
                                rank={
                                  c.usnews_national_rank
                                    ? `#${c.usnews_national_rank}`
                                    : null
                                }
                              >
                                <CollegeOutcomeHistory
                                  collegeName={c.name}
                                  outcomes={outcomes.byCollege[c.id]}
                                  self={
                                    outcomes.self[student.id]
                                      ? {
                                          label: student.first_name,
                                          ...outcomes.self[student.id],
                                        }
                                      : null
                                  }
                                />
                              </PortalCollegeCard>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </PageShell>
  );
}
