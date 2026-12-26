"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SectionCard } from "@/components/cards/section-card";
import { SummaryPanel } from "@/components/cards/summary-panel";
import { ProcessSteps, type ProcessStep } from "@/components/structure/process-steps";
import { Alert } from "@/components/ui/alert";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { DateTile } from "@/components/ui/date-tile";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { LinkButton } from "@/components/ui/link-button";
import { bookMeeting } from "@/lib/actions/booking";
import { groupSlotsByDay, groupSlotsByPart, slotDay } from "@/lib/booking/days";
import type { Slot } from "@/lib/booking/slots";
import type { BookableCounselor } from "@/lib/db/queries";
import { useViewerTimezone } from "@/lib/hooks/use-viewer-timezone";
import { formatCalendarDate, formatTimeZone } from "@/lib/utils";

interface StudentOption {
  id: string;
  first_name: string;
  last_name: string;
}

/** Days offered before "Show more days". */
const DAY_TILES = 10;

const longDay = (day: string) => formatCalendarDate(day, "EEEE, MMMM d");

function formatTime(iso: string, tz: string) {
  return new Date(iso).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: tz,
    timeZoneName: "short",
  });
}

/** One student or counselor to choose from; the chosen one is highlighted. */
function PersonOption({
  name,
  detail,
  active,
  disabled,
  onSelect,
}: {
  name: string;
  detail?: string;
  active: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  const [first, ...rest] = name.split(" ");
  return (
    <button
      type="button"
      className="option-card w-full text-left disabled:opacity-60"
      aria-current={active ? "true" : undefined}
      disabled={disabled}
      onClick={onSelect}
    >
      <span aria-hidden="true"><Avatar firstName={first} lastName={rest.join(" ")} size="sm" /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold [overflow-wrap:anywhere]">{name}</span>
        {detail && <span className="meta block font-normal">{detail}</span>}
      </span>
      {active && <Icon name="check" className="h-4 w-4 text-primary-700" />}
    </button>
  );
}

/**
 * Slot picker + confirmation. Slots arrive as UTC instants and are rendered
 * in the parent's browser timezone (labelled), so a family in Denver and a
 * counselor in Boston both see the right wall-clock.
 */
export function BookingClient({
  students,
  counselorsByStudent,
  studentId,
  staffUserId,
  slots,
  slotMinutes,
  counselorName,
  studentHasPortal,
  firmTimezone,
}: {
  students: StudentOption[];
  counselorsByStudent: Record<string, BookableCounselor[]>;
  studentId: string | null;
  staffUserId: string | null;
  slots: Slot[];
  slotMinutes: number | null;
  counselorName: string | null;
  studentHasPortal: boolean;
  /** Times show in this zone until the browser's own is known. */
  firmTimezone: string;
}) {
  const router = useRouter();
  const tz = useViewerTimezone(firmTimezone);
  const context = `${studentId ?? ""}:${staffUserId ?? ""}`;
  const [selection, setSelection] = useState<{ slot: Slot; context: string } | null>(null);
  const selected =
    selection?.context === context ? (slots.find((slot) => slot.start === selection.slot.start) ?? null) : null;
  const [dayChoice, setDayChoice] = useState<{ day: string; context: string } | null>(null);
  const [allDays, setAllDays] = useState(false);
  const [note, setNote] = useState("");
  const [includeStudent, setIncludeStudent] = useState(true);
  const confirmRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [booked, setBooked] = useState<{ start: string; end: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  const student = students.find((s) => s.id === studentId) ?? null;
  const counselors = studentId ? (counselorsByStudent[studentId] ?? []) : [];

  const days = useMemo(() => groupSlotsByDay(slots, tz), [slots, tz]);
  const active =
    (dayChoice?.context === context && days.find(({ day }) => day === dayChoice.day)) || days[0] || null;
  const shownDays = allDays ? days : days.filter(({ day }, index) => index < DAY_TILES || day === active?.day);
  const unavailableSelection = !!selection && !selected;

  function chooseDay(day: string) {
    setDayChoice({ day, context });
    if (selected && slotDay(selected.start, tz) !== day) {
      setSelection(null);
      setError("Day changed. Choose a time on this day; your note is saved.");
    }
  }

  function navigate(next: { student: string; staff: string | null }) {
    if (next.student === studentId && next.staff === staffUserId) return;
    const q = new URLSearchParams({ student: next.student });
    if (next.staff) q.set("staff", next.staff);
    setSelection(null);
    // Only a time already picked is lost by the change.
    setError(selection ? "Meeting details changed. Choose a new time; your note is saved." : null);
    router.push(`/family-booking?${q}`);
  }

  function handleConfirm(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!selected) return;
    setError(null);
    const formData = new FormData(e.currentTarget);
    startTransition(async () => {
      try {
        const result = await bookMeeting(formData);
        if (result.error) {
          setError(result.error);
          router.refresh(); // stale slot list — repaint with current openings
          return;
        }
        setBooked({ start: result.start!, end: result.end! });
        router.refresh();
      } catch {
        setError("Booking could not be confirmed. Your note is saved; check your dashboard before retrying.");
      }
    });
  }

  if (booked) {
    const day = slotDay(booked.start, tz);
    return (
      <SummaryPanel
        headingId="booked"
        icon="approve"
        tone="done"
        label="You're booked"
        title={longDay(day)}
        detail={`${formatTime(booked.start, tz)} – ${formatTime(booked.end, tz)}`}
        facts={[
          ...(counselorName ? [{ label: "With", value: counselorName }] : []),
          ...(student ? [{ label: "About", value: student.first_name }] : []),
          { label: "Times shown in", value: formatTimeZone(tz, booked.start) },
        ]}
      >
        <p className="text-sm text-gray-700">
          The meeting is saved on your dashboard. To reschedule, message your counselor.
        </p>
        <div className="flex flex-wrap gap-3">
          <LinkButton href="/family-dashboard" icon="dashboard">
            Back to dashboard
          </LinkButton>
          <Button
            type="button"
            onClick={() => {
              setBooked(null);
              setSelection(null);
              setNote("");
              setError(null);
            }}
            variant="outline"
            icon="add"
          >
            Book another
          </Button>
        </div>
      </SummaryPanel>
    );
  }

  const ready = !!studentId && !!staffUserId;
  const steps: ProcessStep[] = [
    {
      key: "who",
      title: "Who it's for",
      detail: ready ? [student?.first_name, counselorName].filter(Boolean).join(" with ") : "Choose a student and counselor",
      state: ready ? "done" : "current",
    },
    {
      key: "time",
      title: "Day and time",
      detail: selected
        ? `${formatCalendarDate(slotDay(selected.start, tz), "EEE, MMM d")} at ${formatTime(selected.start, tz)}`
        : "Pick an open time",
      state: selected ? "done" : ready ? "current" : "upcoming",
    },
    { key: "confirm", title: "Confirm", detail: "Add a note and book", state: selected ? "current" : "upcoming" },
  ];

  return (
    <div className="space-y-6">
      <div className="surface p-5 sm:p-6">
        <ProcessSteps label="Booking steps" steps={steps} />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <SectionCard title="Who is this meeting for?" icon="families" headingId="booking-who">
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div role="group" aria-labelledby="booking-student">
                <p id="booking-student" className="field-label">Student</p>
                <div className="row-list">
                  {students.map((s) => (
                    <PersonOption
                      key={s.id}
                      name={`${s.first_name} ${s.last_name}`}
                      active={s.id === studentId}
                      disabled={isPending}
                      onSelect={() => navigate({ student: s.id, staff: s.id === studentId ? staffUserId : null })}
                    />
                  ))}
                </div>
              </div>
              <div role="group" aria-labelledby="booking-counselor">
                <p id="booking-counselor" className="field-label">Counselor</p>
                {student ? (
                  <div className="row-list">
                    {counselors.map((c) => (
                      <PersonOption
                        key={c.user_id}
                        name={c.name}
                        detail={c.is_primary ? "Primary counselor" : undefined}
                        active={c.user_id === staffUserId}
                        disabled={isPending}
                        onSelect={() => navigate({ student: student.id, staff: c.user_id })}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="inset text-sm text-gray-600">Choose a student first.</p>
                )}
              </div>
            </div>
          </SectionCard>

          {ready && (
            <SectionCard title="Open times" icon="schedule" headingId="booking-times">
              {!active ? (
                <EmptyState
                  icon={<Icon name="schedule" className="h-6 w-6" />}
                  title="No open times right now"
                  description="Check back soon, or message your counselor to set up a time."
                  actionLabel="Message your counselor"
                  actionHref="/family-messages"
                />
              ) : (
                <div className="space-y-5">
                  <p className="meta -mt-2">
                    {slotMinutes ? `${slotMinutes}-minute meetings · ` : ""}
                    Times in {formatTimeZone(tz, active.slots[0].start)}, local at each appointment
                  </p>
                  <fieldset>
                    <legend className="field-label">Choose a day</legend>
                    <div className="grid grid-cols-[repeat(auto-fill,minmax(4.75rem,1fr))] gap-2">
                      {shownDays.map(({ day, slots: open }) => (
                        <label key={day} className="option-card relative flex-col justify-center gap-0.5 px-2 text-center">
                          <input
                            type="radio"
                            name="booking-day"
                            value={day}
                            checked={day === active.day}
                            disabled={isPending}
                            onChange={() => chooseDay(day)}
                            aria-label={`${longDay(day)}, ${open.length} open time${open.length === 1 ? "" : "s"}`}
                            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                          />
                          <span className="text-xs font-medium">{formatCalendarDate(day, "EEE")}</span>
                          <span className="text-lg font-bold leading-tight">{formatCalendarDate(day, "d")}</span>
                          <span className="text-xs">{formatCalendarDate(day, "MMM")}</span>
                        </label>
                      ))}
                    </div>
                    {shownDays.length < days.length && (
                      <Button type="button" size="sm" variant="outline" className="mt-3" onClick={() => setAllDays(true)}>
                        Show {days.length - shownDays.length} more days
                      </Button>
                    )}
                  </fieldset>
                  <div role="group" aria-label={`Open times for ${longDay(active.day)}`} className="space-y-4">
                    <h3 className="subsection-title">{longDay(active.day)}</h3>
                    {groupSlotsByPart(active.slots, tz).map((part) => (
                      <div key={part.label}>
                        <p className="eyebrow mb-2">{part.label}</p>
                        <div className="grid grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2">
                          {part.slots.map((slot) => (
                            <button
                              key={slot.start}
                              type="button"
                              className="choice"
                              disabled={isPending}
                              aria-pressed={selected?.start === slot.start}
                              onClick={() => {
                                setSelection({ slot, context });
                                setError(null);
                              }}
                            >
                              {formatTime(slot.start, tz)}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                  {selected && (
                    <div className="callout callout-info flex flex-wrap items-center justify-between gap-3">
                      <p>
                        Selected: <span className="font-semibold">{longDay(slotDay(selected.start, tz))} at {formatTime(selected.start, tz)}</span>
                      </p>
                      <Button
                        type="button"
                        trailingIcon="next"
                        onClick={() => {
                          confirmRef.current?.scrollIntoView({ block: "nearest" });
                          confirmRef.current?.focus({ preventScroll: true });
                        }}
                      >
                        Continue
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </SectionCard>
          )}
        </div>

        <div
          ref={confirmRef}
          tabIndex={-1}
          className="min-w-0 scroll-mb-20 scroll-mt-16 rounded-xl focus-visible:outline-2 focus-visible:outline-primary-600 lg:sticky lg:top-4 lg:scroll-my-4"
        >
          <SectionCard title="Confirm your meeting" icon="approve" headingId="booking-confirm">
            <form onSubmit={handleConfirm} className="space-y-4">
              {error && <Alert>{error}</Alert>}
              {unavailableSelection && (
                <Alert variant="warning">That selection is no longer available. Choose another time; your note is saved.</Alert>
              )}
              <input type="hidden" name="student_id" value={studentId ?? ""} />
              <input type="hidden" name="staff_user_id" value={staffUserId ?? ""} />
              <input type="hidden" name="start" value={selected?.start ?? ""} />
              {selected ? (
                <div className="inset flex items-center gap-3">
                  <DateTile date={slotDay(selected.start, tz)} />
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold text-gray-900">{longDay(slotDay(selected.start, tz))}</p>
                    <p className="text-gray-700">
                      {formatTime(selected.start, tz)} – {formatTime(selected.end, tz)}
                    </p>
                    {counselorName && (
                      <p className="meta mt-0.5">
                        With {counselorName}
                        {student && ` · about ${student.first_name}`}
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <p className="inset text-sm text-gray-600">Pick a time to continue.</p>
              )}
              {studentHasPortal && student && (
                <label className="check-row">
                  <input
                    type="checkbox"
                    name="include_student"
                    disabled={isPending}
                    checked={includeStudent}
                    onChange={(event) => setIncludeStudent(event.target.checked)}
                  />
                  Invite {student.first_name} too
                </label>
              )}
              <div>
                <label htmlFor="booking-note" className="field-label">
                  Anything your counselor should know? (optional)
                </label>
                <textarea
                  id="booking-note"
                  name="note"
                  disabled={isPending}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  rows={3}
                  maxLength={1000}
                  className="field"
                />
              </div>
              <Button type="submit" disabled={!selected} loading={isPending} className="w-full">
                Confirm booking
              </Button>
            </form>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
