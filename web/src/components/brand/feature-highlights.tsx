import { Icon, type IconName } from "@/components/ui/icon";
import { IconTile } from "@/components/ui/icon-tile";
import { cn } from "@/lib/utils";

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
 * The product's feature areas. One list, so the landing page and the
 * sign-in frame cannot drift. `tone="dark"` is for the dark brand panel
 * (`auth-panel`); `tone="light"` draws each area as a bordered tile with
 * its area color (area-tones.ts), the way the app's own pages do.
 * `className` sets the grid columns.
 */
export function FeatureHighlights({
  className,
  tone = "dark",
}: {
  className?: string;
  tone?: "dark" | "light";
}) {
  if (tone === "light") {
    return (
      <ul className={cn("grid gap-4", className)}>
        {HIGHLIGHTS.map((h) => (
          <li key={h.title} className="tile-box flex items-start gap-3 p-4">
            <IconTile icon={h.icon} />
            <span>
              <span className="block text-sm font-semibold text-ink-900">{h.title}</span>
              <span className="block text-sm text-gray-600">{h.text}</span>
            </span>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className={cn("grid gap-x-8 gap-y-5", className)}>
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
  );
}
