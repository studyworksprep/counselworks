# Student essay writing workspace

December 5, 2026. Follow-up to a walkthrough of the student essay pages as a
student writing college essays. It changes how a student finds, writes, submits
and revises an essay; the counselor and parent surfaces change only where they
share a component or need to stay consistent.

## What a student sees

**My Essays** groups essays by what they need: *Needs your revision*, *In
progress*, *With your counselor*, *Finished*. A card says which college the essay
is for, shows the question without its stored source footer, counts words (or
says "Not started"), and counts feedback threads that are waiting on the
student. The whole card opens the essay. The student dashboard has a matching
**My essays** card listing essays with a requested revision or a waiting comment.

**The writing view** keeps the draft and the feedback side by side on wide
screens (feedback first, then AI help, plan, material and outline in a side panel
that stays in view) and stacks them draft, feedback, plan, history on a phone.

- The draft grows with the essay instead of scrolling inside a fixed box, and
  uses 16px text so phones do not zoom the page on focus.
- A bar at the bottom of the draft stays on screen with the word count and limit,
  character count where a limit applies, save state, an optional note for the
  version being saved, **Save Draft** and **Submit for review**.
- The prompt sits at the top of the draft card with its source as a caption. On a
  phone a long prompt collapses to three lines. If the counselor has saved a
  prompt analysis, "What this prompt is really asking" opens under the prompt.
- Open comments that quote the draft are highlighted in the text. Choosing a
  quote in the thread scrolls to and selects its passage; putting the caret in a
  highlighted passage marks its comment. A quote whose passage has been rewritten
  says so instead of pointing at the wrong text.
- Either side can **reply** to a comment. Resolving a comment resolves its
  replies. The list and dashboard count a thread only while its latest message
  came from someone else.
- Commenting on unsaved writing takes one click: **Save and comment** saves the
  version the comment refers to and posts it. Staff keep the explicit
  save-then-comment rule.
- **Compare saved versions** shows each version's date, who saved it and the
  saver's own note, and can **restore** an earlier version into the editor as
  unsaved writing. Saved history is never rewritten.
- An approved or final essay offers **Copy essay text** with word and character
  counts. It no longer offers AI planning help, and shows no planning panel when
  nothing was ever planned. If a plan exists (a counselor can still add one), the
  student can review it and outline as before.

### By college, and the family list

My Essays has a second layout, **By college** (`/student-essays?view=college`), for students writing twenty or more supplements: one section per college (general essays first) with a finished count, each essay on one line with status, word count against its limit and waiting comments, and a link to that college on the planning board. `groupEssaysByCollege` in `web/src/lib/essays/student-list.ts` builds it from the same `getStudentEssays` rows; the shared `EssayRowList` component draws the lines.

Parents have **Shared Essays** (`/family-essays`, in the family navigation): the same compact list, per linked student and college, of the essays a counselor has shared with the family, each opening the read-only essay page. It adds no query: the rows come from `getApplicationReadiness`, which returns only family-visible essays to a parent, so private drafts are neither listed nor counted. Parents see status only, not word counts or comments.

## Submission state

The counselor's review is bound to the submitted version, so any change to an
essay in review withdraws that submission. That rule is unchanged. What changed
is how it is shown:

1. Submitting confirms itself: the essay opens read-only with "Submitted for
   review", the version and the date, and the Submit button is gone. Submit is
   disabled while the draft is empty.
2. Editing a submitted essay is a deliberate step. **Edit essay** explains that a
   change withdraws the submission and asks for confirmation.
3. A student's own edit returns the essay to **Draft** (migration 00072), with a
   "Not submitted yet" note naming the withdrawn version. Before, it became
   "Revision requested", which told the student and the counselor that the
   counselor had asked for changes. A staff edit of a submitted essay still
   becomes "Revision requested".
4. The staff editor's Status card says when the draft changed after its last
   submission, so a refused review is explained before it is attempted.

## Notifications

A posted comment or reply, and a review decision made in the staff essay editor
(changes requested, approved, final), emit `essay/feedback.posted` or
`essay/status.changed`. `send-essay-activity-notification` tells the other side:
the student for staff activity, the student's assigned counseling team for a
student's comment. The bell notice links to the essay and comment. Email follows
the new **Essay comments and review decisions by email** preference (on by
default). Parents are never recipients. A decision on an essay that has a review
task is announced by that task's existing notices and is not repeated.

## Data and security

Migration **00072_essay_feedback_replies_and_withdrawal.sql**:

- `essay_feedback.parent_feedback_id` (nullable, cascades with its comment). The
  existing guard now also requires a reply to answer a top-level, unresolved
  comment on the same essay and version, to carry no quote or coaching citation,
  and never to move. A trigger resolves replies with their comment. The table's
  existing tenant, coaching and AI-citation policies cover the new column; no
  policy changed.
- `write_essay` differs only in the status a withdrawn submission takes when the
  student made the change.

No new table, role or service-role call site outside the allowlisted Inngest job
module. The new job re-reads the essay, feedback and actor inside the event's
firm, checks that the essay is shared with the student before telling them, and
notifies only active members on the correct side of the essay. The prompt
analysis shown to students describes the prompt only; the staff card that
produces it says the student sees it.

## Not included

- Students cannot run prompt analysis themselves. It needs a decision on AI cost
  per student and a student write path for the result.
- Feedback published from saved-version coaching ("Add reviewed feedback") does
  not send a notice. A student may not be able to read AI-cited feedback until
  its sources are available to them, so announcing it needs its own rule.
- Submitting right after Save Draft still records two identical versions.
- The shared page header still wraps its bell and avatar under the actions on a
  phone; the essay page avoids the worst of it by moving Save and Submit out of
  the header.

## Verification

Unit: `essay-workspace.test.ts` (list grouping, prompt text, quote location,
notices, email escaping), plus additions to the planning and notification
suites. Database: `supabase/tests/essay-drafting.sql` covers replies (wrong
essay, wrong version, reply to a reply, quote, another author, parent, other
firm, resolved thread, cascade) and both withdrawal outcomes. Browser:
`tests/e2e/essay-workspace.spec.ts` runs the student, counselor and parent
journeys against the preserved local review identities, including phone width
and accessibility checks.

Release order: apply migration 00072 before deploying the application code. The
new Inngest function registers on deploy.

Migration 00072 was applied to production and the application deployed on
December 6, 2026. The rollout record, including what was not verified, is in
[FIX_PLAN.md](FIX_PLAN.md) under "Student essay writing workspace".

## Editor layout (December 2026)

The student editor, the staff editor and the parent's read-only essay page
open the writing card the same way, through `EssayStatusHeader`
(`components/essays/essay-status-header.tsx`): the essay tile and the card's
top edge take the status color (`ESSAY_STATUS_AREA_TONES`), followed by the
status, the limits and a four-step stage track (`ESSAY_PATH`: draft, review,
approved, final). A requested revision sits on the review step in the warning
color. Side panels (Feedback, Writing plan, Connected material, Essay outline,
Compare saved versions) share `PanelHeading`. In the staff editor the page
header names the student and links back to their essays, and the Status card
leads the side column because it is the counselor's main action.
