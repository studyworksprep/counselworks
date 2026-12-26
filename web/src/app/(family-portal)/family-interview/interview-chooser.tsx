import { SectionCard } from "@/components/cards/section-card";
import { ProgressBar } from "@/components/structure/progress-bar";
import { TONE_EDGE } from "@/components/ui/area-tones";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon, type IconName } from "@/components/ui/icon";
import { LinkButton } from "@/components/ui/link-button";
import type { ParentInterviewSummary } from "@/lib/db/queries";
import { cn } from "@/lib/utils";

const PRIVACY: { icon: IconName; text: string }[] = [
  { icon: "profile", text: "Each parent has their own responses. They begin with you and the counseling team." },
  { icon: "families", text: "You choose which responses to share with your student and family." },
  { icon: "students", text: "Student responses and stories appear only when shared with family." },
];

function StudentInterviewCard({ student }: { student: ParentInterviewSummary }) {
  const name = `${student.first_name} ${student.last_name}`;
  const finished = student.total > 0 && student.done === student.total;
  const facts = [student.school_name, student.graduation_year && `Class of ${student.graduation_year}`].filter(Boolean);
  return (
    <li className={cn("accent-card space-y-5 p-5 sm:p-6", TONE_EDGE.rose)}>
      <div className="flex items-center gap-4">
        <span aria-hidden="true"><Avatar firstName={student.first_name} lastName={student.last_name} size="lg" /></span>
        <div className="min-w-0">
          <h2 className="section-title [overflow-wrap:anywhere]">{name}</h2>
          {facts.length > 0 && <p className="text-sm text-gray-600">{facts.join(" · ")}</p>}
        </div>
      </div>
      <ProgressBar
        label="Your answers"
        value={student.done}
        max={student.total}
        caption={`${student.done} of ${student.total} questions`}
        tone={finished ? "done" : "active"}
      />
      <LinkButton
        href={`/family-interview/${student.id}`}
        icon="interview"
        trailingIcon="next"
        variant={finished ? "outline" : "primary"}
        aria-label={`${finished ? "Review" : student.done ? "Continue" : "Start"} interview for ${name}`}
      >
        {finished ? "Review interview" : student.done ? "Continue interview" : "Start interview"}
      </LinkButton>
    </li>
  );
}

/** Which child's parent interview to open, and who sees what is written there. */
export function InterviewChooser({ students }: { students: ParentInterviewSummary[] }) {
  return (
    <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-3">
      <div className="min-w-0 xl:col-span-2">
        {students.length > 0 ? (
          <ul className={cn("grid grid-cols-1 gap-6", students.length > 1 && "md:grid-cols-2")}>
            {students.map((student) => <StudentInterviewCard key={student.id} student={student} />)}
          </ul>
        ) : (
          <div className="surface">
            <EmptyState
              icon={<Icon name="interview" className="h-6 w-6" />}
              title="No student linked yet"
              description="No student is linked to this account yet. Your counselor can connect you."
              actionLabel="Message your counselor"
              actionHref="/family-messages"
            />
          </div>
        )}
      </div>
      <SectionCard title="Who sees your answers" icon="families" headingId="interview-privacy">
        <ul className="space-y-4">
          {PRIVACY.map(({ icon, text }) => (
            <li key={icon} className="flex items-start gap-3 text-sm leading-6 text-gray-700">
              <Icon name={icon} className="mt-0.5 h-5 w-5 text-gray-500" />
              {text}
            </li>
          ))}
        </ul>
      </SectionCard>
    </div>
  );
}
