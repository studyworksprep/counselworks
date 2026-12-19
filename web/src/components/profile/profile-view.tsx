import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { IconTile } from "@/components/ui/icon-tile";
import { StatCard } from "@/components/cards/stat-card";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { SCHOOL_TYPE_LABELS } from "@/lib/constants/students";
import { TONE_TEXT } from "@/components/ui/area-tones";
import { cn, formatDate, humanizeToken } from "@/lib/utils";

/**
 * The read side of a student's profile, shared by the counselor's Profile
 * tab and the student's own Profile page so the two always show the same
 * record the same way. Everything here is display only; the edit forms are
 * in profile-fields.tsx.
 */

export interface ProfileRecord {
  school_name?: string | null;
  school_type: string | null;
  gpa_unweighted: number | string | null;
  gpa_weighted: number | string | null;
  class_rank: number | string | null;
  academic_interests: string | null;
  extracurricular_summary: string | null;
  intended_majors: string[];
  sat_score: number | null;
  act_score: number | null;
  geographic_preferences: string[] | null;
  target_school_type: string | null;
  budget_range: string | null;
  financial_aid_interest: string | null;
  /** Staff only. Pass null on a portal page. */
  financial_aid_needed: boolean | null;
  /** Staff only. Pass null on a portal page. */
  citizenship_status: string | null;
  testing_summary_json: unknown;
  activities_json: unknown;
  awards_json: unknown;
  intake_submitted_at: string | null;
}

/** The JSON record columns arrive as arrays, or as JSON text from older rows. */
export function parseRecordRows(value: unknown): Record<string, unknown>[] {
  let rows: unknown = value;
  if (typeof rows === "string") {
    try {
      rows = JSON.parse(rows);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(rows)) return [];
  return rows.map((item) =>
    item && typeof item === "object" ? (item as Record<string, unknown>) : { name: String(item) }
  );
}

function pick(row: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v != null && String(v).trim() !== "") return String(v);
  }
  return "";
}

const has = (v: unknown) => v != null && String(v).trim() !== "";

export interface ProfileSection {
  id: string;
  label: string;
  done: boolean;
}

/** Which parts of the profile hold anything yet, in page order. */
export function profileSections(p: ProfileRecord): ProfileSection[] {
  return [
    { id: "profile-academics", label: "Academics", done: has(p.gpa_unweighted) || has(p.gpa_weighted) },
    {
      id: "profile-testing",
      label: "Testing",
      done: has(p.sat_score) || has(p.act_score) || parseRecordRows(p.testing_summary_json).length > 0,
    },
    {
      id: "profile-preferences",
      label: "College preferences",
      done: (p.geographic_preferences ?? []).length > 0 || has(p.target_school_type),
    },
    { id: "profile-preferences", label: "Budget and aid", done: has(p.budget_range) || has(p.financial_aid_interest) },
    { id: "profile-activities", label: "Activities", done: parseRecordRows(p.activities_json).length > 0 },
    { id: "profile-awards", label: "Awards", done: parseRecordRows(p.awards_json).length > 0 },
  ];
}

/**
 * The strip that opens the page: how complete the profile is, a chip per
 * section that jumps to it, and the page's edit button (`action`).
 */
export function ProfileProgress({
  profile,
  title,
  hint,
  action,
}: {
  profile: ProfileRecord;
  title: string;
  hint: string;
  action: React.ReactNode;
}) {
  const sections = profileSections(profile);
  const done = sections.filter((s) => s.done).length;
  const percent = Math.round((done / sections.length) * 100);
  return (
    <section aria-label="Profile completeness" className="surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <IconTile icon="profile" size="lg" />
        <div className="min-w-0 flex-1 basis-56">
          <h2 className="text-lg font-bold leading-snug text-ink-900">{title}</h2>
          <p className="text-sm text-gray-600">{hint}</p>
        </div>
        {profile.intake_submitted_at ? (
          <Badge variant="success">Updated {formatDate(profile.intake_submitted_at)}</Badge>
        ) : (
          <Badge variant="warning">Intake not yet submitted</Badge>
        )}
        {action}
      </div>
      <div className="mt-4 flex items-center gap-3">
        <span
          className="meter flex-1"
          role="progressbar"
          aria-label="Profile sections filled in"
          aria-valuemin={0}
          aria-valuemax={sections.length}
          aria-valuenow={done}
        >
          <span className={done === sections.length ? "bg-success-600" : "bg-primary-600"} style={{ width: `${percent}%` }} />
        </span>
        <span className="shrink-0 text-sm font-semibold text-gray-700">
          {done} of {sections.length} sections
        </span>
      </div>
      <ul className="mt-3 flex flex-wrap gap-2">
        {sections.map((s) => (
          <li key={s.label}>
            <a href={`#${s.id}`} className="progress-chip" data-done={s.done}>
              <Icon name={s.done ? "check" : "add"} className="h-3.5 w-3.5" />
              {s.label}
              <span className="sr-only">{s.done ? " (filled in)" : " (not added yet)"}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The four numbers a counselor reads first. */
export function ProfileStats({ profile }: { profile: ProfileRecord }) {
  const gpa = has(profile.gpa_unweighted) ? profile.gpa_unweighted : profile.gpa_weighted;
  return (
    <div className="grid auto-rows-fr grid-cols-2 gap-4 lg:grid-cols-4">
      <StatCard
        title={has(profile.gpa_unweighted) || !has(profile.gpa_weighted) ? "GPA (unweighted)" : "GPA (weighted)"}
        value={has(gpa) ? String(gpa) : "—"}
        subtitle={
          has(profile.gpa_unweighted) && has(profile.gpa_weighted)
            ? `Weighted ${profile.gpa_weighted}`
            : has(gpa)
              ? undefined
              : "Not added yet"
        }
        icon="reports"
      />
      <StatCard
        title="Best SAT"
        value={profile.sat_score ?? "—"}
        subtitle={profile.sat_score == null ? "Not added yet" : "Composite, out of 1600"}
        icon="readiness"
      />
      <StatCard
        title="Best ACT"
        value={profile.act_score ?? "—"}
        subtitle={profile.act_score == null ? "Not added yet" : "Composite, out of 36"}
        icon="readiness"
        tone="sky"
      />
      <StatCard
        title="Class rank"
        value={has(profile.class_rank) ? String(profile.class_rank) : "—"}
        subtitle={has(profile.class_rank) ? undefined : "Not added yet"}
        icon="caseload"
        tone="amber"
      />
    </div>
  );
}

function Fact({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

const missing = <span className="font-normal text-gray-500">Not added yet</span>;

export function AcademicsCard({ profile }: { profile: ProfileRecord }) {
  return (
    <SectionCard title="Academics" icon="reports" headingId="profile-academics">
      <dl className="detail-grid">
        {profile.school_name !== undefined && <Fact label="School">{profile.school_name || missing}</Fact>}
        <Fact label="School type">
          {profile.school_type
            ? (SCHOOL_TYPE_LABELS[profile.school_type] ?? humanizeToken(profile.school_type))
            : missing}
        </Fact>
        <Fact label="Intended majors" wide>
          {profile.intended_majors.length > 0 ? (
            <span className="flex flex-wrap gap-1.5">
              {profile.intended_majors.map((m) => (
                <Badge key={m} variant="primary">{m}</Badge>
              ))}
            </span>
          ) : (
            missing
          )}
        </Fact>
        <Fact label="Academic interests" wide>
          {profile.academic_interests || missing}
        </Fact>
        {profile.extracurricular_summary && (
          <Fact label="Extracurricular summary" wide>
            <span className="font-normal">{profile.extracurricular_summary}</span>
          </Fact>
        )}
      </dl>
    </SectionCard>
  );
}

export function PreferencesCard({ profile }: { profile: ProfileRecord }) {
  const geo = profile.geographic_preferences ?? [];
  return (
    <SectionCard title="College preferences" icon="colleges" headingId="profile-preferences">
      <dl className="detail-grid">
        <Fact label="Where" wide>
          {geo.length > 0 ? (
            <span className="flex flex-wrap gap-1.5">
              {geo.map((g) => (
                <Badge key={g} variant="primary">{g}</Badge>
              ))}
            </span>
          ) : (
            missing
          )}
        </Fact>
        <Fact label="School type">
          {profile.target_school_type ? <span className="capitalize">{profile.target_school_type}</span> : "No preference"}
        </Fact>
        <Fact label="Budget">{profile.budget_range || missing}</Fact>
        <Fact label="Financial aid interest">
          {profile.financial_aid_interest ? (
            <span className="capitalize">{profile.financial_aid_interest}</span>
          ) : (
            missing
          )}
          {profile.financial_aid_needed && (
            <span className="mt-1 block">
              <Badge variant="warning">Need-based aid required</Badge>
            </span>
          )}
        </Fact>
        {profile.citizenship_status !== null && (
          <Fact label="Citizenship">{profile.citizenship_status || missing}</Fact>
        )}
      </dl>
    </SectionCard>
  );
}

export function TestHistoryCard({ profile, emptyHint }: { profile: ProfileRecord; emptyHint: string }) {
  const rows = parseRecordRows(profile.testing_summary_json);
  return (
    <SectionCard
      title="Test history"
      icon="readiness"
      count={rows.length || undefined}
      headingId="profile-testing"
     
    >
      {rows.length === 0 ? (
        <SectionEmpty>{emptyHint}</SectionEmpty>
      ) : (
        <ul className="row-list">
          {rows.map((row, i) => (
            <li key={i} className="list-row text-sm">
              <span className="font-medium text-gray-900">{pick(row, "test_name", "name", "test") || "Test"}</span>
              <span className={cn("font-bold tabular-nums", TONE_TEXT.violet)}>{pick(row, "score", "value")}</span>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

export function ActivitiesCard({ profile, emptyHint }: { profile: ProfileRecord; emptyHint: string }) {
  const rows = parseRecordRows(profile.activities_json);
  return (
    <SectionCard
      title="Activities"
      icon="students"
      tone="rose"
      count={rows.length || undefined}
      headingId="profile-activities"
     
    >
      {rows.length === 0 ? (
        <SectionEmpty>{emptyHint}</SectionEmpty>
      ) : (
        <ul className="row-list">
          {rows.map((row, i) => {
            const role = pick(row, "role", "position");
            const description = pick(row, "description", "details");
            return (
              <li key={i} className="list-row text-sm">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-medium text-gray-900">
                    {pick(row, "name", "activity", "title") || "Activity"}
                    {role && <Badge variant="primary">{role}</Badge>}
                  </p>
                  {description && <p className="mt-0.5 text-gray-600">{description}</p>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}

export function AwardsCard({ profile, emptyHint }: { profile: ProfileRecord; emptyHint: string }) {
  const rows = parseRecordRows(profile.awards_json);
  return (
    <SectionCard
      title="Awards and honors"
      icon="approve"
      tone="amber"
      count={rows.length || undefined}
      headingId="profile-awards"
     
    >
      {rows.length === 0 ? (
        <SectionEmpty>{emptyHint}</SectionEmpty>
      ) : (
        <ul className="row-list">
          {rows.map((row, i) => {
            const level = pick(row, "level");
            const year = pick(row, "year", "grade");
            return (
              <li key={i} className="list-row text-sm">
                <span className="font-medium text-gray-900">{pick(row, "name", "title", "award") || "Award"}</span>
                <span className="flex items-center gap-2">
                  {level && <Badge variant="warning">{level}</Badge>}
                  {year && <span className="text-xs text-gray-600">{year}</span>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}
