"use client";

import { useState } from "react";
import { SectionCard, SectionEmpty } from "@/components/cards/section-card";
import { StatusChip } from "@/components/ui/status-chip";
import { DateTile } from "@/components/ui/date-tile";
import { Icon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { formatDateTime, humanizeToken } from "@/lib/utils";
import { MEETING_TYPE_LABELS } from "@/lib/constants/meetings";
import {
  CreateMeetingModal,
  MeetingDetailModal,
  type ClientsByStudent,
  type Meeting,
} from "@/app/(dashboard)/calendar/calendar-client";

/**
 * Upcoming/past meeting list for the student and family workspaces (fix
 * plan 13.0). Reuses the calendar's schedule and detail/edit modals so
 * behaviour (timezone handling, attendees, portal visibility,
 * useWriteRefresh repaint) is identical. Captured-object rule: the open
 * meeting is held by id and derived from current props, so a repaint
 * after an edit shows the new values.
 */
export function MeetingsListClient({
  students,
  defaultStudentId,
  nowIso,
  meetings,
  staff,
  clientsByStudent,
}: {
  /** Students the schedule modal may pick from (one for a student page). */
  students: { id: string; name: string }[];
  defaultStudentId?: string;
  /** Request-time boundary between upcoming and past (render must stay pure). */
  nowIso: string;
  meetings: Meeting[];
  staff: { id: string; name: string }[];
  clientsByStudent: ClientsByStudent;
}) {
  const [showCreate, setShowCreate] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const openMeeting = meetings.find((m) => m.id === openId) ?? null;
  const showStudent = students.length > 1;

  const now = new Date(nowIso).getTime();
  const upcoming = meetings
    .filter((m) => m.scheduled_start_at && new Date(m.scheduled_start_at).getTime() >= now)
    .sort((a, b) => a.scheduled_start_at!.localeCompare(b.scheduled_start_at!));
  const past = meetings
    .filter((m) => !m.scheduled_start_at || new Date(m.scheduled_start_at).getTime() < now)
    .sort((a, b) => (b.scheduled_start_at ?? "").localeCompare(a.scheduled_start_at ?? ""));

  return (
    <div>
      <div className="mb-4 flex justify-end">
        <Button icon="schedule" onClick={() => setShowCreate(true)}>Schedule Meeting</Button>
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SectionCard title="Upcoming" icon="calendar" headingId="upcoming-meetings" count={upcoming.length || undefined}>
          <MeetingList items={upcoming} empty="No meetings scheduled." showStudent={showStudent} onOpen={setOpenId} />
        </SectionCard>
        <SectionCard title="Past" icon="calendar" tone="slate" headingId="past-meetings" count={past.length || undefined}>
          <MeetingList items={past} empty="No past meetings yet." showStudent={showStudent} onOpen={setOpenId} />
        </SectionCard>
      </div>

      <CreateMeetingModal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        students={students}
        staff={staff}
        clientsByStudent={clientsByStudent}
        defaultStudentId={defaultStudentId}
      />
      <MeetingDetailModal
        meeting={openMeeting}
        onClose={() => setOpenId(null)}
        students={students}
        staff={staff}
        clientsByStudent={clientsByStudent}
      />
    </div>
  );
}

function MeetingList({
  items,
  empty,
  showStudent,
  onOpen,
}: {
  items: Meeting[];
  empty: string;
  showStudent: boolean;
  onOpen: (id: string) => void;
}) {
  if (items.length === 0) return <SectionEmpty>{empty}</SectionEmpty>;
  return (
    <ul className="row-list">
      {items.map((m) => (
        <li key={m.id}>
          <button type="button" onClick={() => onOpen(m.id)} className="row-link w-full text-left">
            {m.scheduled_start_at && <DateTile date={m.scheduled_start_at} />}
            <span className="min-w-0 flex-1 basis-40">
              <span className="block text-sm font-semibold text-gray-900">{m.title}</span>
              <span className="meta block">
                {[
                  m.scheduled_start_at ? formatDateTime(m.scheduled_start_at) : "Unscheduled",
                  MEETING_TYPE_LABELS[m.meeting_type] ?? humanizeToken(m.meeting_type),
                  showStudent && m.student_name,
                  m.location_text,
                  m.attendees.length > 0 && `${m.attendees.length} attendee${m.attendees.length === 1 ? "" : "s"}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
            {m.booking_source === "portal" && (
              <StatusChip tone="active" icon="person">
                Booked by family
              </StatusChip>
            )}
            {m.summary && <StatusChip tone="done">Summary</StatusChip>}
            <Icon name="next" className="row-arrow max-sm:hidden" />
          </button>
        </li>
      ))}
    </ul>
  );
}
