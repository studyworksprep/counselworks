"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  format,
  parseISO,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  isToday,
} from "date-fns";
import { PageShell } from "@/components/layout/page-shell";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Modal } from "@/components/modals/modal";
import { MeetingSummaryEditor } from "@/components/meetings/meeting-summary-editor";
import { useWriteRefresh } from "@/lib/hooks/use-write-refresh";
import {
  MEETING_TYPE_COLORS,
  MEETING_TYPE_LABELS,
  MEETING_TYPE_OPTIONS,
} from "@/lib/constants/meetings";
import { formatCalendarDate, humanizeToken } from "@/lib/utils";
import { createMeeting, updateMeeting, deleteMeeting } from "@/lib/actions/meetings";
import { localTzOffsetMinutes } from "@/lib/meetings/logic";

/**
 * Meeting times are stored in UTC. The server never guesses a timezone
 * (fix plan 7.2) — attach the browser's UTC offset for the chosen date
 * (DST-correct) so the wall-clock the counselor typed is what everyone sees.
 */
function attachTzOffset(formData: FormData) {
  const startDate = formData.get("start_date") as string;
  const startTime = formData.get("start_time") as string;
  if (startDate && startTime) {
    formData.set(
      "tz_offset_minutes",
      String(localTzOffsetMinutes(startDate, startTime))
    );
  }
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
export interface Meeting {
  id: string;
  title: string;
  meeting_type: string;
  scheduled_start_at: string | null;
  scheduled_end_at: string | null;
  location_text: string | null;
  agenda: string | null;
  summary: string | null;
  canPolishSummary: boolean;
  visibility_scope: string;
  student_id: string | null;
  student_name: string | null;
  /** "portal" when a family self-booked it (fix plan 13.1). */
  booking_source: string;
  attendees: { user_id: string; name: string; status: string | null }[];
}

export type ClientsByStudent = Record<
  string,
  { id: string; name: string; role: "student" | "parent" }[]
>;


/**
 * Attendee picker: staff plus the selected student's portal clients.
 * Client attendees make the meeting visible in the matching portal.
 */
function AttendeePicker({
  staff,
  clients,
  selected,
  onToggle,
}: {
  staff: { id: string; name: string }[];
  clients: { id: string; name: string; role: "student" | "parent" }[];
  selected: Set<string>;
  onToggle: (id: string) => void;
}) {
  const hasParent = clients.some(
    (c) => selected.has(c.id) && c.role === "parent"
  );
  const hasStudent = clients.some((c) => selected.has(c.id));
  const audience = hasParent
    ? "Visible in the family portal"
    : hasStudent
      ? "Visible in the student portal"
      : "Staff only";

  // Attendees selected but not renderable (e.g. the related student was
  // changed, so the old household no longer appears) have no checkbox and
  // will be dropped on save — say so instead of dropping them silently.
  const visibleIds = new Set([
    ...clients.map((c) => c.id),
    ...staff.map((s) => s.id),
  ]);
  const hiddenCount = [...selected].filter((id) => !visibleIds.has(id)).length;

  return (
    <div>
      <label className="field-label">
        Attendees
      </label>
      <div className="max-h-40 space-y-1.5 overflow-y-auto panel p-3">
        {clients.length > 0 && (
          <p className="eyebrow">
            Student &amp; family
          </p>
        )}
        {clients.map((c) => (
          <label
            key={c.id} className="check-row"
          >
            <input
              type="checkbox"
              name="attendee_ids"
              value={c.id}
              checked={selected.has(c.id)}
              onChange={() => onToggle(c.id)}
            />
            {c.name}
            <Badge variant="default">{c.role}</Badge>
          </label>
        ))}
        <p className="pt-1 eyebrow">
          Staff
        </p>
        {staff.map((s) => (
          <label
            key={s.id} className="check-row"
          >
            <input
              type="checkbox"
              name="attendee_ids"
              value={s.id}
              checked={selected.has(s.id)}
              onChange={() => onToggle(s.id)}
            />
            {s.name}
          </label>
        ))}
      </div>
      <p className="mt-1.5 text-xs text-gray-500">
        Audience after save: <span className="font-medium">{audience}</span>
      </p>
      {hiddenCount > 0 && (
        <p className="mt-1 text-xs text-warning-700">
          {hiddenCount} previously invited attendee
          {hiddenCount > 1 ? "s are" : " is"} no longer in the list above and
          will be removed when you save.
        </p>
      )}
    </div>
  );
}

interface UpcomingMeeting {
  id: string;
  title: string;
  meeting_type: string;
  scheduled_start_at: string | null;
  scheduled_end_at: string | null;
  location_text: string | null;
  student_name: string | null;
}

interface Deadline {
  id: string;
  stage: string;
  deadline_at: string | null;
  student_name: string | null;
  college_name: string;
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const meetingTypeColor = MEETING_TYPE_COLORS;

// ---------------------------------------------------------------------------
// Create Meeting Modal
// ---------------------------------------------------------------------------
export function CreateMeetingModal({
  open,
  onClose,
  students,
  staff,
  clientsByStudent,
  defaultStudentId,
}: {
  open: boolean;
  onClose: () => void;
  students: { id: string; name: string }[];
  staff: { id: string; name: string }[];
  clientsByStudent: ClientsByStudent;
  /** Pre-selected student (the student workspace's Meetings page, 13.0). */
  defaultStudentId?: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const commitWrite = useWriteRefresh();
  const [studentId, setStudentId] = useState(defaultStudentId ?? "");
  const [selectedAttendees, setSelectedAttendees] = useState<Set<string>>(
    new Set()
  );

  function toggleAttendee(id: string) {
    setSelectedAttendees((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    attachTzOffset(formData);
    startTransition(async () => {
      const result = await createMeeting(formData);
      if (result.error) {
        setError(result.error);
      } else {
        // Repaint via useWriteRefresh: the action's own revalidation payload
        // is intermittently discarded client-side (PR #17).
        commitWrite(onClose);
      }
    });
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Schedule Meeting"
      description="Create a new meeting or appointment"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <Alert>{error}</Alert>
        )}

        <Input name="title" label="Title" required placeholder="e.g. Initial consultation with Smith family" />

        <Select
          name="meeting_type"
          label="Type"
          options={[...MEETING_TYPE_OPTIONS]}
        />

        <div className="grid grid-cols-3 gap-4">
          <Input name="start_date" label="Date" type="date" required />
          <Input name="start_time" label="Start Time" type="time" required />
          <Input name="end_time" label="End Time" type="time" />
        </div>

        <Input name="location_text" label="Location" placeholder="e.g. Office, Zoom, etc." />

        <Select
          name="student_id"
          label="Related Student"
          placeholder="None"
          defaultValue={defaultStudentId}
          options={students.map((s) => ({ value: s.id, label: s.name }))}
          onChange={(e) => setStudentId(e.target.value)}
        />

        <AttendeePicker
          staff={staff}
          clients={studentId ? (clientsByStudent[studentId] ?? []) : []}
          selected={selectedAttendees}
          onToggle={toggleAttendee}
        />

        <div>
          <label className="field-label">
            Agenda
          </label>
          <textarea
            name="agenda"
            rows={2}
            placeholder="Meeting agenda..." className="field"
          />
        </div>

        <div className="form-actions">
          <Button icon="schedule" type="submit" loading={isPending}>
            Schedule Meeting
          </Button>
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Meeting Detail Modal (with edit support)
// ---------------------------------------------------------------------------
export function MeetingDetailModal({
  meeting,
  onClose,
  students,
  staff,
  clientsByStudent,
}: {
  meeting: Meeting | null;
  onClose: () => void;
  students: { id: string; name: string }[];
  staff: { id: string; name: string }[];
  clientsByStudent: ClientsByStudent;
}) {
  const confirmDialog = useConfirm();
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const commitWrite = useWriteRefresh();
  const [studentId, setStudentId] = useState<string>("");
  const [selectedAttendees, setSelectedAttendees] = useState<Set<string>>(
    new Set()
  );

  if (!meeting) return null;

  function startEditing() {
    // Initialize edit state from the current meeting so saving without
    // touching a field never silently clears it.
    setStudentId(meeting!.student_id ?? "");
    setSelectedAttendees(new Set(meeting!.attendees.map((a) => a.user_id)));
    setEditing(true);
  }

  function toggleAttendee(id: string) {
    setSelectedAttendees((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleDelete() {
    if (!(await confirmDialog({ title: "Delete this meeting?", body: "This cannot be undone.", destructive: true, confirmLabel: "Delete" }))) return;
    startTransition(async () => {
      await deleteMeeting(meeting!.id);
      commitWrite(onClose);
    });
  }

  function handleUpdate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const formData = new FormData(e.currentTarget);
    attachTzOffset(formData);
    startTransition(async () => {
      const result = await updateMeeting(meeting!.id, formData);
      if (result.error) {
        setError(result.error);
      } else {
        commitWrite(() => {
          setEditing(false);
          onClose();
        });
      }
    });
  }

  function handleClose() {
    setEditing(false);
    setError(null);
    onClose();
  }

  if (editing) {
    const startDate = meeting.scheduled_start_at
      ? format(parseISO(meeting.scheduled_start_at), "yyyy-MM-dd")
      : "";
    const startTime = meeting.scheduled_start_at
      ? format(parseISO(meeting.scheduled_start_at), "HH:mm")
      : "";
    const endTime = meeting.scheduled_end_at
      ? format(parseISO(meeting.scheduled_end_at), "HH:mm")
      : "";

    return (
      <Modal open={!!meeting} onClose={handleClose} title="Edit Meeting" size="lg">
        <form onSubmit={handleUpdate} className="space-y-4">
          {error && (
            <Alert>{error}</Alert>
          )}

          <Input name="title" label="Title" required defaultValue={meeting.title} />

          <Select
            name="meeting_type"
            label="Type"
            defaultValue={meeting.meeting_type}
            options={[...MEETING_TYPE_OPTIONS]}
          />

          <div className="grid grid-cols-3 gap-4">
            <Input name="start_date" label="Date" type="date" required defaultValue={startDate} />
            <Input name="start_time" label="Start Time" type="time" required defaultValue={startTime} />
            <Input name="end_time" label="End Time" type="time" defaultValue={endTime} />
          </div>

          <Input name="location_text" label="Location" defaultValue={meeting.location_text ?? ""} />

          <Select
            name="student_id"
            label="Related Student"
            placeholder="None"
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
            options={students.map((s) => ({ value: s.id, label: s.name }))}
          />

          <AttendeePicker
            staff={staff}
            clients={studentId ? (clientsByStudent[studentId] ?? []) : []}
            selected={selectedAttendees}
            onToggle={toggleAttendee}
          />

          <div>
            <label className="field-label">
              Agenda
            </label>
            <textarea
              name="agenda"
              rows={2}
              defaultValue={meeting.agenda ?? ""} className="field"
            />
          </div>

          <MeetingSummaryEditor
            key={meeting.id}
            meetingId={meeting.id}
            initialSummary={meeting.summary ?? ""}
            canPolish={meeting.canPolishSummary}
          />

          <div className="form-actions">
            <Button type="submit" loading={isPending}>
              Save Changes
            </Button>
            <Button type="button" variant="outline" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      </Modal>
    );
  }

  return (
    <Modal open={!!meeting} onClose={handleClose} title={meeting.title}>
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <span
            className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
              meetingTypeColor[meeting.meeting_type] ?? meetingTypeColor.general
            }`}
          >
            {MEETING_TYPE_LABELS[meeting.meeting_type] ??
              humanizeToken(meeting.meeting_type)}
          </span>
          {meeting.booking_source === "portal" && (
            <Badge variant="primary">Booked by family</Badge>
          )}
        </div>

        <dl className="detail-grid">
          {meeting.scheduled_start_at && (
            <div className="sm:col-span-2">
              <dt>When</dt>
              <dd>
                {format(parseISO(meeting.scheduled_start_at), "EEEE, MMM d, yyyy 'at' h:mm a")}
                {meeting.scheduled_end_at && (
                  <> &ndash; {format(parseISO(meeting.scheduled_end_at), "h:mm a")}</>
                )}
              </dd>
            </div>
          )}
          {meeting.location_text && (
            <div>
              <dt>Location</dt>
              <dd>{meeting.location_text}</dd>
            </div>
          )}
          {meeting.student_name && (
            <div>
              <dt>Student</dt>
              <dd>{meeting.student_name}</dd>
            </div>
          )}
          {meeting.attendees.length > 0 && (
            <div className="sm:col-span-2">
              <dt>Attendees</dt>
              <dd>
                <ul className="space-y-0.5">
                  {meeting.attendees.map((a, i) => (
                    <li key={i}>
                      {a.name}
                      {a.status && (
                        <span className="ml-1 text-xs font-normal text-gray-600">({a.status})</span>
                      )}
                    </li>
                  ))}
                </ul>
              </dd>
            </div>
          )}
        </dl>

        {meeting.agenda && (
          <div>
            <p className="eyebrow mb-1">Agenda</p>
            <p className="text-sm text-gray-900 whitespace-pre-wrap">{meeting.agenda}</p>
          </div>
        )}

        {meeting.summary && (
          <div>
            <p className="eyebrow mb-1">Summary</p>
            <p className="text-sm text-gray-900 whitespace-pre-wrap">{meeting.summary}</p>
          </div>
        )}

        <div className="flex flex-wrap gap-3 border-t border-gray-200 pt-3">
          <Button icon="edit" variant="outline" onClick={startEditing}>Edit</Button>
          <Button variant="outline" onClick={handleClose}>Close</Button>
          <Button icon="delete" variant="ghost" className="ml-auto" onClick={handleDelete}>
            Delete Meeting
          </Button>
        </div>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Calendar Grid
// ---------------------------------------------------------------------------
function CalendarGrid({
  month,
  year,
  meetings,
  onSelectMeeting,
  onSelectDay,
}: {
  month: number;
  year: number;
  meetings: Meeting[];
  onSelectMeeting: (m: Meeting) => void;
  onSelectDay: (day: Date) => void;
}) {
  const monthStart = startOfMonth(new Date(year, month));
  const monthEnd = endOfMonth(monthStart);
  const calStart = startOfWeek(monthStart, { weekStartsOn: 0 });
  const calEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });
  const days = eachDayOfInterval({ start: calStart, end: calEnd });

  function getMeetingsForDay(day: Date) {
    return meetings.filter(
      (m) =>
        m.scheduled_start_at &&
        isSameDay(parseISO(m.scheduled_start_at), day)
    );
  }

  return (
    <div>
      <div className="grid grid-cols-7 border-b border-gray-200">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
          <div
            key={d}
            className="eyebrow px-2 py-2 text-center"
          >
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((day) => {
          const dayMeetings = getMeetingsForDay(day);
          const inMonth = isSameMonth(day, monthStart);
          const today = isToday(day);

          return (
            <div
              key={day.toISOString()}
              className={`min-h-[100px] border-b border-r border-gray-100 p-1 ${
                !inMonth ? "bg-gray-50" : ""
              }`}
            >
              <span
                className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs ${
                  today
                    ? "bg-primary-600 text-white font-bold"
                    : inMonth
                      ? "text-gray-900"
                      // Adjacent-month days are deliberately de-emphasised, but
                      // gray-300 on the gray-50 cell is 1.4:1 — unreadable, not
                      // subtle (axe, tests/e2e/a11y.spec.ts). gray-500 is ~4.6:1
                      // and still clearly recedes against gray-900 in-month days.
                      : "text-gray-500"
                }`}
              >
                {format(day, "d")}
              </span>
              <div className="mt-0.5 space-y-0.5">
                {dayMeetings.slice(0, 3).map((m) => (
                  <button
                    key={m.id}
                    onClick={() => onSelectMeeting(m)}
                    className={`block w-full truncate rounded px-1 py-0.5 text-left text-[10px] font-medium ${
                      meetingTypeColor[m.meeting_type] ?? meetingTypeColor.general
                    }`}
                  >
                    {m.scheduled_start_at &&
                      format(parseISO(m.scheduled_start_at), "h:mm")}{" "}
                    {m.title}
                  </button>
                ))}
                {dayMeetings.length > 3 && (
                  <button
                    type="button"
                    onClick={() => onSelectDay(day)}
                    className="block w-full px-1 text-left text-[10px] font-medium text-primary-600 hover:text-primary-700"
                  >
                    +{dayMeetings.length - 3} more
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Week grid (fix plan 10.7)
// ---------------------------------------------------------------------------
function WeekGrid({
  anchor,
  meetings,
  onSelectMeeting,
}: {
  anchor: Date;
  meetings: Meeting[];
  onSelectMeeting: (m: Meeting) => void;
}) {
  const weekStart = startOfWeek(anchor, { weekStartsOn: 0 });
  const days = eachDayOfInterval({
    start: weekStart,
    end: endOfWeek(anchor, { weekStartsOn: 0 }),
  });

  return (
    <div className="grid grid-cols-7 divide-x divide-gray-100 overflow-x-auto">
      {days.map((day) => {
        const dayMeetings = meetings
          .filter(
            (m) =>
              m.scheduled_start_at &&
              isSameDay(parseISO(m.scheduled_start_at), day)
          )
          .sort((a, b) =>
            (a.scheduled_start_at ?? "").localeCompare(
              b.scheduled_start_at ?? ""
            )
          );
        const today = isToday(day);
        return (
          <div key={day.toISOString()} className="min-h-[320px] min-w-[7rem]">
            <div
              className={`border-b border-gray-200 px-2 py-2 text-center text-xs font-medium ${
                today ? "bg-primary-50 text-primary-700" : "text-gray-500"
              }`}
            >
              {format(day, "EEE d")}
            </div>
            <div className="space-y-1 p-1.5">
              {dayMeetings.map((m) => (
                <button
                  key={m.id}
                  onClick={() => onSelectMeeting(m)}
                  className={`block w-full rounded px-1.5 py-1 text-left text-[11px] font-medium ${
                    meetingTypeColor[m.meeting_type] ?? meetingTypeColor.general
                  }`}
                >
                  <span className="block tabular-nums opacity-70">
                    {m.scheduled_start_at &&
                      format(parseISO(m.scheduled_start_at), "h:mm a")}
                  </span>
                  <span className="block truncate">{m.title}</span>
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Day view (fix plan 10.7)
// ---------------------------------------------------------------------------
function DayView({
  anchor,
  meetings,
  onSelectMeeting,
}: {
  anchor: Date;
  meetings: Meeting[];
  onSelectMeeting: (m: Meeting) => void;
}) {
  const dayMeetings = meetings
    .filter(
      (m) =>
        m.scheduled_start_at &&
        isSameDay(parseISO(m.scheduled_start_at), anchor)
    )
    .sort((a, b) =>
      (a.scheduled_start_at ?? "").localeCompare(b.scheduled_start_at ?? "")
    );

  if (dayMeetings.length === 0) {
    return (
      <p className="px-6 py-10 text-center text-sm text-gray-500">
        Nothing scheduled on {format(anchor, "EEEE, MMM d")}.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-gray-100">
      {dayMeetings.map((m) => (
        <li key={m.id}>
          <button
            type="button"
            onClick={() => onSelectMeeting(m)}
            className="flex w-full items-start gap-4 px-6 py-3 text-left hover:bg-gray-50"
          >
            <span className="w-24 shrink-0 pt-0.5 tabular-nums text-sm text-gray-500">
              {m.scheduled_start_at &&
                format(parseISO(m.scheduled_start_at), "h:mm a")}
              {m.scheduled_end_at && (
                <span className="block text-xs text-gray-500">
                  – {format(parseISO(m.scheduled_end_at), "h:mm a")}
                </span>
              )}
            </span>
            <span>
              <span className="block text-sm font-medium text-gray-900">
                {m.title}
              </span>
              <span className="block text-xs text-gray-500">
                {MEETING_TYPE_LABELS[m.meeting_type] ?? humanizeToken(m.meeting_type)}
                {m.student_name && ` · ${m.student_name}`}
                {m.location_text && ` · ${m.location_text}`}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export type CalendarView = "month" | "week" | "day" | "agenda";

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------
export function CalendarClient({
  meetings,
  upcoming,
  deadlines,
  students,
  staff,
  clientsByStudent,
  month,
  year,
  view,
  anchorDate,
}: {
  meetings: Meeting[];
  upcoming: UpcomingMeeting[];
  deadlines: Deadline[];
  students: { id: string; name: string }[];
  staff: { id: string; name: string }[];
  clientsByStudent: ClientsByStudent;
  month: number;
  year: number;
  view: CalendarView;
  anchorDate: string;
}) {
  const router = useRouter();
  const [showCreateModal, setShowCreateModal] = useState(false);
  // Store the selected meeting's id, not the object: the detail modal must
  // derive from the CURRENT meetings prop so it repaints when a write's
  // refresh lands — a captured object showed pre-edit data forever
  // (golden-path step 4, "Main office" never appearing in the reopened
  // detail modal).
  const [selectedMeetingId, setSelectedMeetingId] = useState<string | null>(
    null,
  );
  const selectedMeeting =
    meetings.find((m) => m.id === selectedMeetingId) ?? null;
  const setSelectedMeeting = (m: Meeting | null) =>
    setSelectedMeetingId(m?.id ?? null);
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);
  const anchor = parseISO(`${anchorDate}T12:00:00`);

  const dayMeetings = selectedDay
    ? meetings
        .filter(
          (m) =>
            m.scheduled_start_at &&
            isSameDay(parseISO(m.scheduled_start_at), selectedDay)
        )
        .sort((a, b) =>
          (a.scheduled_start_at ?? "").localeCompare(b.scheduled_start_at ?? "")
        )
    : [];

  const agendaDays = (() => {
    const byDay = new Map<string, Meeting[]>();
    for (const m of meetings) {
      if (!m.scheduled_start_at) continue;
      const key = format(parseISO(m.scheduled_start_at), "yyyy-MM-dd");
      byDay.set(key, [...(byDay.get(key) ?? []), m]);
    }
    return [...byDay.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, list]) => ({
        key,
        list: list.sort((a, b) =>
          (a.scheduled_start_at ?? "").localeCompare(b.scheduled_start_at ?? "")
        ),
      }));
  })();

  function go(date: Date, nextView: CalendarView = view) {
    router.push(
      `/calendar?view=${nextView}&date=${format(date, "yyyy-MM-dd")}`
    );
  }

  /** Step by the current view's unit: month, week, or day. */
  function navigate(delta: number) {
    const next = new Date(anchor);
    if (view === "week") next.setDate(next.getDate() + delta * 7);
    else if (view === "day") next.setDate(next.getDate() + delta);
    else next.setMonth(next.getMonth() + delta, 1);
    go(next);
  }

  const headerLabel =
    view === "week"
      ? `Week of ${format(startOfWeek(anchor, { weekStartsOn: 0 }), "MMM d, yyyy")}`
      : view === "day"
        ? format(anchor, "EEEE, MMM d, yyyy")
        : `${MONTH_NAMES[month]} ${year}`;

  return (
    <PageShell
      title="Calendar"
      description="View meetings, deadlines, and important dates"
      actions={
        <Button icon="schedule" onClick={() => setShowCreateModal(true)}>
          Schedule Meeting
        </Button>
      }
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="section-title">
                  {headerLabel}
                </h2>
                <div className="flex flex-wrap gap-1">
                  {(["month", "week", "day", "agenda"] as const).map((v) => (
                    <Button
                      key={v}
                      variant={view === v ? "outline" : "ghost"}
                      size="sm"
                      onClick={() => go(anchor, v)}
                      className="capitalize"
                    >
                      {v}
                    </Button>
                  ))}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => navigate(-1)}
                    aria-label="Previous"
                  >
                    &larr;
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => go(new Date())}
                  >
                    Today
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => navigate(1)}
                    aria-label="Next"
                  >
                    &rarr;
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {view === "month" ? (
                <CalendarGrid
                  month={month}
                  year={year}
                  meetings={meetings}
                  onSelectMeeting={setSelectedMeeting}
                  onSelectDay={setSelectedDay}
                />
              ) : view === "week" ? (
                <WeekGrid
                  anchor={anchor}
                  meetings={meetings}
                  onSelectMeeting={setSelectedMeeting}
                />
              ) : view === "day" ? (
                <DayView
                  anchor={anchor}
                  meetings={meetings}
                  onSelectMeeting={setSelectedMeeting}
                />
              ) : agendaDays.length === 0 ? (
                <p className="px-6 py-10 text-center text-sm text-gray-500">
                  No meetings this month.
                </p>
              ) : (
                <div className="divide-y divide-gray-100">
                  {agendaDays.map(({ key, list }) => (
                    <div key={key} className="px-6 py-3">
                      <p className="eyebrow">
                        {format(parseISO(`${key}T00:00`), "EEEE, MMM d")}
                      </p>
                      <ul className="mt-1 space-y-1">
                        {list.map((m) => (
                          <li key={m.id}>
                            <button
                              type="button"
                              onClick={() => setSelectedMeeting(m)}
                              className="flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left text-sm hover:bg-gray-50"
                            >
                              <span className="w-16 shrink-0 tabular-nums text-xs text-gray-500">
                                {m.scheduled_start_at
                                  ? format(parseISO(m.scheduled_start_at), "h:mm a")
                                  : ""}
                              </span>
                              <span className="font-medium text-gray-900">
                                {m.title}
                              </span>
                              {m.student_name && (
                                <span className="text-xs text-gray-500">
                                  {m.student_name}
                                </span>
                              )}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          {/* Upcoming Meetings */}
          <Card>
            <CardHeader icon="schedule">
              <h2>Upcoming</h2>
            </CardHeader>
            <CardContent>
              {upcoming.length === 0 ? (
                <p className="meta">No upcoming meetings.</p>
              ) : (
                <ul className="row-list">
                  {upcoming.map((m) => (
                    <li key={m.id} className="list-row justify-start">
                        {m.scheduled_start_at && (
                          <span className="date-tile" aria-hidden="true">
                            <span>{format(parseISO(m.scheduled_start_at), "MMM")}</span>
                            <span>{format(parseISO(m.scheduled_start_at), "d")}</span>
                          </span>
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-gray-900">
                            {m.title}
                          </span>
                          {m.scheduled_start_at && (
                            <span className="meta block">
                              {format(
                                parseISO(m.scheduled_start_at),
                                "EEE, MMM d 'at' h:mm a"
                              )}
                            </span>
                          )}
                          <span className="meta block">
                            {MEETING_TYPE_LABELS[m.meeting_type] ?? humanizeToken(m.meeting_type)}
                            {m.student_name && ` · ${m.student_name}`}
                          </span>
                        </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Application Deadlines */}
          <Card>
            <CardHeader icon="due">
              <h2>Application Deadlines</h2>
            </CardHeader>
            <CardContent>
              {deadlines.length === 0 ? (
                <p className="text-sm text-gray-500">
                  No upcoming deadlines.
                </p>
              ) : (
                <ul className="row-list">
                  {deadlines.map((d) => (
                    <li key={d.id} className="list-row justify-start">
                      {d.deadline_at && (
                        <span className="date-tile" data-tone="warning" aria-hidden="true">
                          <span>{formatCalendarDate(d.deadline_at, "MMM")}</span>
                          <span>{formatCalendarDate(d.deadline_at, "d")}</span>
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-gray-900">
                          {d.college_name}
                        </p>
                        {d.deadline_at && (
                          <p className="meta">
                            {formatCalendarDate(d.deadline_at, "EEE, MMM d, yyyy")}
                          </p>
                        )}
                        {d.student_name && <p className="meta">{d.student_name}</p>}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <CreateMeetingModal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        students={students}
        staff={staff}
        clientsByStudent={clientsByStudent}
      />

      <Modal
        open={!!selectedDay}
        onClose={() => setSelectedDay(null)}
        title={selectedDay ? format(selectedDay, "EEEE, MMM d") : ""}
      >
        <ul className="space-y-1">
          {dayMeetings.map((m) => (
            <li key={m.id}>
              <button
                type="button"
                onClick={() => {
                  setSelectedDay(null);
                  setSelectedMeeting(m);
                }}
                className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left text-sm hover:bg-gray-50"
              >
                <span className="w-16 shrink-0 tabular-nums text-xs text-gray-500">
                  {m.scheduled_start_at
                    ? format(parseISO(m.scheduled_start_at), "h:mm a")
                    : ""}
                </span>
                <span className="font-medium text-gray-900">{m.title}</span>
              </button>
            </li>
          ))}
        </ul>
      </Modal>

      <MeetingDetailModal
        meeting={selectedMeeting}
        onClose={() => setSelectedMeeting(null)}
        students={students}
        staff={staff}
        clientsByStudent={clientsByStudent}
      />
    </PageShell>
  );
}
