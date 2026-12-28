"use client";
import { ArrowLink } from "@/components/ui/arrow-link";
import { LinkButton } from "@/components/ui/link-button";

import { useState } from "react";
import { PageShell } from "@/components/layout/page-shell";
import { SectionCard } from "@/components/cards/section-card";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { StatusChip } from "@/components/ui/status-chip";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { CollegePromptSetRow } from "@/lib/db/queries";
import { PROMPT_COVERAGE_LABELS, PROMPT_COVERAGE_TONES } from "@/lib/colleges/workspace";
import { formatCalendarDate } from "@/lib/utils";

export function CollegePromptLibrary({ sets }: { sets: CollegePromptSetRow[] }) {
  const [search, setSearch] = useState("");
  const years = [...new Set(sets.map(s => s.entry_year))].sort((a, b) => b - a);
  const [year, setYear] = useState(String(years[0] ?? new Date().getFullYear()));
  const filtered = sets.filter(s => String(s.entry_year) === year && s.college_name.toLowerCase().includes(search.toLowerCase()));
  return (
    <PageShell title="College prompt library" description="Shared supplemental essay requirements by entry year">
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <ArrowLink back href="/essays">All essays</ArrowLink>
        <LinkButton size="sm" variant="outline" icon="refresh" href="/essays/library/review" className="sm:ml-auto">
          Review and update annual prompts
        </LinkButton>
      </div>
      <div className="callout callout-info mb-5 space-y-2 text-sm">
        <p>
          Adding a college to a student&apos;s list creates drafts for its verified required prompts, for the year they
          start college. Work already there is kept. Optional and program-specific prompts need your review.
        </p>
        <p>
          Prompt summaries link to the official wording, so check the application before writing. A college or year
          missing here is not covered. Colleges already on a list are not updated automatically.
        </p>
      </div>
      <div className="surface mb-5 flex flex-wrap items-center gap-3 px-5 py-3.5 sm:px-6">
        <Input
          aria-label="Search library colleges"
          placeholder="Search colleges..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="sm:max-w-xs"
        />
        <Select
          aria-label="College entry year"
          value={year}
          onChange={(e) => setYear(e.target.value)}
          options={years.map((y) => ({ value: String(y), label: `Fall ${y} entry` }))}
          className="w-44"
        />
        <p className="meta ml-auto">{filtered.length} college{filtered.length !== 1 && "s"}</p>
      </div>
      {filtered.length === 0 && (
        <Card>
          <EmptyState
            icon={<Icon name="search" className="h-6 w-6" />}
            title="No verified library coverage found"
            description="Use your firm’s prompt bank to add college-specific assignments."
          />
        </Card>
      )}
      <div className="space-y-5">
        {filtered.map((set) => (
          <SectionCard
            key={set.id}
            title={`${set.college_name} · Fall ${set.entry_year}`}
            icon="colleges"
            headingId={`prompts-${set.id}`}
            action={<StatusChip className="whitespace-normal" tone={PROMPT_COVERAGE_TONES[set.coverage]}>{PROMPT_COVERAGE_LABELS[set.coverage]}</StatusChip>}
          >
            <div className="space-y-3">
              {set.notes && <p className="text-sm text-gray-700">{set.notes}</p>}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <ArrowLink external href={set.source_url}>Official admissions source</ArrowLink>
                <span className="meta">
                  {[
                    set.verified_on && `Checked ${formatCalendarDate(set.verified_on)}`,
                    set.firm_id && `Published by your firm, revision ${set.revision}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </div>
              {[...set.college_library_prompts].sort((a, b) => a.sort_order - b.sort_order).map((prompt) => (
                <details key={prompt.id} className="inset">
                  <summary className="cursor-pointer text-sm font-semibold text-gray-900">
                    {[
                      prompt.title,
                      prompt.requirement,
                      prompt.word_limit && `${prompt.word_limit} words`,
                      prompt.character_limit && `${prompt.character_limit} characters`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </summary>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-gray-700">{prompt.prompt_text}</p>
                  <p className="meta mt-2">
                    {prompt.text_kind === "summary" ? "Summary — see the official source for the exact prompt." : "Official prompt wording."}
                    {prompt.requirement === "required" && set.coverage === "verified"
                      ? " Automatically assigned when the college is added for this entry year."
                      : " Not automatically assigned; review with the student."}
                  </p>
                </details>
              ))}
            </div>
          </SectionCard>
        ))}
      </div>
    </PageShell>
  );
}
