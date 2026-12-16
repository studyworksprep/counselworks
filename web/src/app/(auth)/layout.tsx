import { Wordmark } from "@/components/brand/wordmark";
import { Icon, type IconName } from "@/components/ui/icon";

const HIGHLIGHTS: { icon: IconName; title: string; text: string }[] = [
  { icon: "students", title: "Students and families", text: "Profiles, households and a portal for each student and parent." },
  { icon: "colleges", title: "College planning", text: "Balanced lists, fit data, recommendations and student suggestions." },
  { icon: "applications", title: "Applications", text: "Deadlines, requirements, decisions and aid offers by college." },
  { icon: "essays", title: "Essays", text: "Drafts, feedback and approvals with every version kept." },
  { icon: "interview", title: "Student interview", text: "A guided interview that builds each student's story bank." },
  { icon: "workflows", title: "Plans and tasks", text: "Grade-by-grade plans, recurring tasks and a review queue." },
  { icon: "calendar", title: "Meetings", text: "A shared calendar and family self-booking." },
  { icon: "messages", title: "Messages and documents", text: "Conversations, requests and files in one secure place." },
  { icon: "billing", title: "Proposals and billing", text: "Proposals, e-signed agreements and invoices." },
  { icon: "reports", title: "Reports", text: "Caseload, progress and outcomes across the firm." },
];

/**
 * Branded auth frame: the Clerk widget sits beside a product panel on wide
 * screens and under the wordmark on phones. The widget's own colors and
 * type come from components/brand/clerk-appearance.ts.
 */
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside className="auth-panel hidden flex-col justify-between gap-10 p-12 lg:flex">
        <Wordmark dark />
        <div>
          <p className="font-display text-4xl font-bold leading-tight text-white">
            Every student&apos;s path to college, in one place.
          </p>
          <p className="mt-4 max-w-xl text-base text-primary-100">
            CounselWorks runs a college counseling firm end to end, for
            counselors, students and parents.
          </p>
          <ul className="mt-10 grid gap-x-8 gap-y-5 xl:grid-cols-2">
            {HIGHLIGHTS.map((h) => (
              <li key={h.title} className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-inset ring-white/20">
                  <Icon name={h.icon} className="h-[18px] w-[18px] text-white" />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-white">{h.title}</span>
                  <span className="block text-sm text-primary-100">{h.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-primary-100">
          The operations platform for college counseling firms
        </p>
      </aside>
      <main className="flex flex-col items-center justify-center bg-canvas px-4 py-10">
        <div className="mb-8 lg:hidden">
          <Wordmark />
        </div>
        <div className="flex w-full max-w-[26rem] justify-center">{children}</div>
        <p className="mt-8 text-center text-sm text-gray-600 lg:hidden">
          The operations platform for college counseling firms
        </p>
      </main>
    </div>
  );
}
