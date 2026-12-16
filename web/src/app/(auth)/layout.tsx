import { Wordmark } from "@/components/brand/wordmark";
import { Icon, type IconName } from "@/components/ui/icon";

const HIGHLIGHTS: { icon: IconName; title: string; text: string }[] = [
  { icon: "colleges", title: "College planning", text: "Lists, deadlines and applications in one place." },
  { icon: "essays", title: "Essays", text: "Drafts, feedback and approvals with every version kept." },
  { icon: "messages", title: "Families", text: "Students and parents see their own tasks and messages." },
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
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="auth-panel hidden flex-col justify-between p-12 lg:flex">
        <Wordmark dark />
        <div>
          <p className="font-display text-4xl font-bold leading-tight text-white">
            Every student&apos;s path to college, in one place.
          </p>
          <ul className="mt-10 space-y-5">
            {HIGHLIGHTS.map((h) => (
              <li key={h.title} className="flex items-start gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-inset ring-white/20">
                  <Icon name={h.icon} className="h-5 w-5 text-white" />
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
