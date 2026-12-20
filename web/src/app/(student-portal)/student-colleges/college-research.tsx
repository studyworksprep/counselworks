import Link from "next/link";
import { CompareToggle } from "@/components/colleges/comparison-picker";
import { profileHref } from "@/lib/colleges/research-links";
import { ArrowLink } from "@/components/ui/arrow-link";
import { LinkButton } from "@/components/ui/link-button";
import { IconTile } from "@/components/ui/icon-tile";
import { StatusChip, StatusIcon } from "@/components/ui/status-chip";
import { EarlierSuggestions } from "@/components/colleges/suggestion-history";
import { PrivateCollegeNoteEditor, SaveCollegeButton } from "@/components/colleges/private-college-note";
import { COLLEGE_SUGGESTION_STATUS_LABELS, COLLEGE_SUGGESTION_STATUS_TONES } from "@/lib/constants/colleges";
import type { CollegeSuggestionThread, SavedCollege } from "@/lib/db/queries";
import { formatDate } from "@/lib/utils";
import { SuggestCollegeButton, WithdrawSuggestionButton } from "../student-explore/explore-actions";

const tabs = [
  { id: "saved", label: "Saved" },
  { id: "counselor", label: "With my counselor" },
  { id: "list", label: "On my list" },
] as const;

type Tab = (typeof tabs)[number]["id"];

export function CollegeListTabs({ active, counts }: { active: Tab; counts: Record<Tab, number> }) {
  return (
    <nav aria-label="College list views" className="tab-bar grid grid-cols-[1fr_1.5fr_1fr] sm:flex sm:gap-3">
      {tabs.map(({ id, label }) => (
        <Link key={id} className="tab min-w-0 flex-col justify-center px-1 text-center sm:flex-row sm:px-3"
          href={`/student-colleges?tab=${id}`} prefetch={false}
          aria-current={active === id ? "page" : undefined}>
          <span className="whitespace-normal text-balance">{label}</span>
          <span className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${active === id ? "bg-primary-100 text-primary-800" : "bg-gray-100 text-gray-600"}`}>
            {counts[id]}
          </span>
        </Link>
      ))}
    </nav>
  );
}

function ResearchEmpty({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="surface px-5 py-10 text-center">
      <IconTile icon="colleges" size="lg" className="mb-3" />
      <h2 className="section-title">{title}</h2>
      <p className="mx-auto mb-5 mt-2 max-w-md text-sm text-gray-600">{children}</p>
      <LinkButton href="/student-explore" icon="search" variant="outline">Explore colleges</LinkButton>
    </div>
  );
}

// A school can leave the active list via removal or deletion. Keep the
// student's own plan readable in either destination, outside the active rows.
export function SavedPlanSummary({ entry }: { entry?: SavedCollege }) {
  if (!entry?.private_interest && !entry?.open_questions) return null;
  return (
    <details className="my-2 text-sm [overflow-wrap:anywhere]">
      <summary className="cursor-pointer font-medium text-gray-700">Private interest and open questions</summary>
      {entry.private_interest && <p className="mt-2">My interest · {entry.private_interest}/5</p>}
      {entry.open_questions && <p className="mt-2 whitespace-pre-wrap">{entry.open_questions}</p>}
    </details>
  );
}

export function SavedColleges({ saved, suggestions, unlocked }: {
  saved: SavedCollege[];
  suggestions: CollegeSuggestionThread[];
  unlocked: boolean;
}) {
  if (!saved.length) return (
    <ResearchEmpty title="Save a college to research later">
      Choose “Save privately” in Explore. Only you can see your saved schools and notes. You can decide later which schools to send to your counselor.
    </ResearchEmpty>
  );
  const requests = new Map(suggestions.map((s) => [s.college_id, s]));
  return (
    <section className="space-y-4" aria-labelledby="saved-heading">
      <h2 className="sr-only" id="saved-heading">Saved colleges</h2>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-start gap-2 text-sm text-gray-700">
          <StatusIcon name="lock" className="mt-0.5 h-4 w-4 shrink-0 text-primary-700" />
          Only you can see your saves and notes. When a school joins your list, your note moves with it.
        </p>
        {!unlocked && <ArrowLink href="/student-interview">Finish stage 1 to suggest schools</ArrowLink>}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {saved.map((entry) => {
          const c = entry.college;
          const request = requests.get(c.id);
          const facts = [
            [c.city, c.state_region].filter(Boolean).join(", "),
            c.institution_type,
            c.undergraduate_size ? `${c.undergraduate_size.toLocaleString("en-US")} undergraduates` : "",
            c.net_price_avg != null ? `$${c.net_price_avg.toLocaleString("en-US")} average net price` : "",
          ].filter(Boolean);
          return (
            <article key={c.id} id={`saved-${c.id}`} aria-labelledby={`school-${c.id}`}
              className="surface flex min-w-0 scroll-mt-24 flex-col gap-4 p-5 [overflow-wrap:anywhere]">
              <div>
                <h3 className="subsection-title" id={`school-${c.id}`}>
                  <Link prefetch={false} href={profileHref(c.id, "/student-colleges?tab=saved")} className="text-primary-700 underline underline-offset-4">{c.name}</Link>
                </h3>
                <p className="meta mt-1">{facts.join(" · ")}</p>
              </div>
              <SavedPlanSummary entry={entry} />
              <PrivateCollegeNoteEditor saved={entry} collegeId={c.id} collegeName={c.name} removable />
              <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-gray-100 pt-3">
                <CompareToggle collegeId={c.id} collegeName={c.name} />
                {c.website_url?.startsWith("https://") && (
                  <ArrowLink external href={c.website_url} aria-label={`Visit ${c.name} website (opens in a new tab)`}>College website</ArrowLink>
                )}
                {request && (
                  <ArrowLink href={`/student-colleges?tab=counselor#suggestion-${request.id}`}>
                    {request.status === "pending" ? "With my counselor" : "View response history"}
                  </ArrowLink>
                )}
                {unlocked && (!request || request.status === "declined" || request.status === "withdrawn") && (
                  <SuggestCollegeButton collegeId={c.id} collegeName={c.name} />
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

export function CounselorRequests({ suggestions, savedIds, listIds, unlocked }: {
  suggestions: CollegeSuggestionThread[];
  savedIds: Set<string>;
  listIds: Map<string, string>;
  unlocked: boolean;
}) {
  if (!suggestions.length) return (
    <ResearchEmpty title="No suggestions yet">
      {unlocked
        ? "Choose “Suggest to my counselor” from Saved or Explore. Your message and your counselor’s reply will appear here."
        : "You can save schools now. Finish stage 1 of the interview to start sending suggestions to your counselor."}
    </ResearchEmpty>
  );
  const groups = [
    { label: "Waiting for your counselor", items: suggestions.filter((s) => s.status === "pending") },
    { label: "Decisions and withdrawals", items: suggestions.filter((s) => s.status !== "pending") },
  ];
  return (
    <div className="space-y-6">
      {groups.map(({ label, items }) => items.length > 0 && (
        <section className="space-y-3" key={label}>
          <h2 className="section-title">{label}</h2>
          {items.map((s) => {
            const listId = listIds.get(s.college_id);
            const name = s.college?.name ?? "College suggestion";
            return (
              <article className="surface scroll-mt-24 space-y-3 p-5 [overflow-wrap:anywhere]" key={s.id}
                id={`suggestion-${s.id}`} aria-labelledby={`request-${s.id}`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="subsection-title" id={`request-${s.id}`}>
                      <Link prefetch={false} href={profileHref(s.college_id, "/student-colleges?tab=counselor")} className="text-primary-700 underline underline-offset-4">{name}</Link>
                    </h3>
                    <p className="meta mt-1">
                      Sent {formatDate(s.submitted_at)}
                      {s.decided_at && ` · Answered ${formatDate(s.decided_at)}`}
                    </p>
                  </div>
                  <StatusChip tone={COLLEGE_SUGGESTION_STATUS_TONES[s.status]}>
                    {COLLEGE_SUGGESTION_STATUS_LABELS[s.status]}
                  </StatusChip>
                </div>
                {s.note && <p className="whitespace-pre-wrap text-sm text-gray-700"><strong>Your message</strong> · {s.note}</p>}
                {s.decision_note && <p className="inset whitespace-pre-wrap text-sm"><strong>Your counselor</strong> · {s.decision_note}</p>}
                <EarlierSuggestions history={s.history} />
                <div className="flex flex-wrap items-center gap-3">
                  {s.college && <CompareToggle collegeId={s.college_id} collegeName={name} />}
                  {listId ? (
                    <ArrowLink href={`/student-applications/college/${listId}`} icon="colleges">Open college</ArrowLink>
                  ) : (
                    <SaveCollegeButton collegeId={s.college_id} saved={savedIds.has(s.college_id)} />
                  )}
                  {s.status === "pending" && <WithdrawSuggestionButton id={s.id} submittedAt={s.submitted_at} />}
                  {!listId && unlocked && (s.status === "declined" || s.status === "withdrawn") && (
                    <SuggestCollegeButton collegeId={s.college_id} collegeName={name} />
                  )}
                </div>
              </article>
            );
          })}
        </section>
      ))}
    </div>
  );
}
