"use client";

import { useState } from "react";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { StatCard } from "@/components/cards/stat-card";
import { OpenDocumentRequests } from "@/components/portal/open-document-requests";
import { TONE_TILE } from "@/components/ui/area-tones";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import type { DocumentRequestRow } from "@/lib/db/queries";
import { groupDocuments, sortRequestsByDue, type PortalDocument } from "@/lib/documents/portal-board";
import { cn, formatCalendarDate } from "@/lib/utils";
import { DownloadButton } from "./download-button";

/** With more documents than this, a search box appears. */
const SEARCH_FROM = 8;
/** The pill for documents about the whole household, such as an agreement. */
const HOUSEHOLD = "household";

function DocumentRow({ document, showStudent }: { document: PortalDocument; showStudent: boolean }) {
  const from = document.isMine ? "you" : document.uploaderName;
  return (
    <li id={`document-${document.id}`} className="list-row scroll-mt-24 target:border-primary-400 target:bg-primary-50">
      <span
        aria-hidden="true"
        className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] text-[11px] font-bold ring-1 ring-inset", TONE_TILE.sky)}
      >
        {document.kind}
      </span>
      <div className="min-w-0 flex-1 basis-40">
        <p className="text-sm font-semibold text-gray-900 [overflow-wrap:anywhere]">{document.title}</p>
        <p className="meta mt-0.5">
          {showStudent && <span className="font-medium">{document.studentName ? `For ${document.studentName}` : "Household"} · </span>}
          Added {formatCalendarDate(document.day)}
          {from && ` by ${from}`}
          {document.size && ` · ${document.size}`}
        </p>
      </div>
      <DownloadButton documentId={document.id} title={document.title} className="ml-15 sm:ml-0" />
    </li>
  );
}

/**
 * The student and family Documents pages. Files the counselor is waiting on
 * lead; everything already shared follows, grouped by kind. A parent with
 * several children can narrow the whole page to one.
 */
export function PortalDocumentBoard({
  documents,
  requests,
  todayIso,
  students = [],
}: {
  documents: (PortalDocument & { category: string })[];
  requests: DocumentRequestRow[];
  /** Today on the firm's calendar, for overdue requests. */
  todayIso: string;
  /** The parent's children; the student page omits it. */
  students?: { id: string; name: string }[];
}) {
  const [owner, setOwner] = useState("all");
  const [search, setSearch] = useState("");

  const several = students.length > 1;
  const pills = [
    { id: "all", name: "All children" },
    ...students,
    ...(documents.some((d) => !d.studentId) ? [{ id: HOUSEHOLD, name: "Household" }] : []),
  ];
  // A refresh can remove the pill that was selected.
  const selected = several && pills.some((pill) => pill.id === owner) ? owner : "all";
  const matches = (studentId: string | null) =>
    selected === "all" || (studentId ?? HOUSEHOLD) === selected;

  const shown = documents.filter((d) => matches(d.studentId));
  const open = sortRequestsByDue(requests.filter((r) => matches(r.student_id)));
  const mine = shown.filter((d) => d.isMine);
  const shared = shown.filter((d) => !d.isMine);
  const nextDue = open[0]?.due_at?.slice(0, 10);
  const showStudent = several && selected === "all";

  const searchable = shown.length > SEARCH_FROM;
  const term = searchable ? search.trim().toLowerCase() : "";
  const groups = groupDocuments(term ? shown.filter((d) => d.title.toLowerCase().includes(term)) : shown);

  return (
    <div className="space-y-6">
      {several && (
        <div role="group" aria-label="Show documents for" className="pill-tabs">
          {pills.map(({ id, name }) => (
            <button key={id} type="button" className="pill-tab" aria-pressed={selected === id} onClick={() => setOwner(id)}>
              {name}
            </button>
          ))}
        </div>
      )}

      <div className="grid auto-rows-fr grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="col-span-2 sm:col-span-1">
          <StatCard title="Requested" value={open.length} icon="due" tone={open.length ? "amber" : "slate"}
            subtitle={!open.length ? "Nothing to send right now" : nextDue ? `First due ${formatCalendarDate(nextDue, "MMM d")}` : "Your counselor is waiting on these"} />
        </div>
        <StatCard title="Shared with you" value={shared.length} icon="documents"
          subtitle={shared[0] ? `Latest: ${formatCalendarDate(shared[0].day, "MMM d")}` : "Nothing shared yet"} />
        <StatCard title="Uploaded by you" value={mine.length} icon="upload" tone="emerald"
          subtitle={mine[0] ? `Latest: ${formatCalendarDate(mine[0].day, "MMM d")}` : "Nothing uploaded yet"} />
      </div>

      <OpenDocumentRequests requests={open} todayIso={todayIso} showStudent={showStudent} />

      <SectionCard
        title="All documents"
        icon="documents"
        headingId="all-documents"
        count={shown.length || undefined}
        action={
          searchable && (
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search documents"
              placeholder="Search by title"
              className="control w-full sm:w-64"
            />
          )
        }
      >
        {shown.length === 0 ? (
          <EmptyState
            icon={<Icon name="documents" className="h-6 w-6" />}
            title="No documents yet"
            description="Files you upload, and files your counselor shares with you, will appear here."
          />
        ) : groups.length === 0 ? (
          <SectionEmpty>No document titles match “{search.trim()}”.</SectionEmpty>
        ) : (
          <div className="space-y-5">
            {groups.map(({ category, label, documents: rows }) => (
              <section key={category} aria-labelledby={`documents-${category}`}>
                <h3 id={`documents-${category}`} className="eyebrow mb-2">
                  {label} <span className="tabular-nums">({rows.length})</span>
                </h3>
                <ul className="row-list">
                  {rows.map((document) => (
                    <DocumentRow key={document.id} document={document} showStudent={showStudent} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
