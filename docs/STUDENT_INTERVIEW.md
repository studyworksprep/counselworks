# Conversational student interview, stories and narratives

The interview takes one question at a time through **priorities**, **experiences** and **review together**. It works without generated questions. Existing optional AI assistance is retained; new AI guidance development is paused while this feature is completed.

Students start with a short introduction, confirm known identity/school details, and explore short topics. Single/multiple choices, ranked priorities and a concrete tradeoff reduce writing; short notes remain for memories, personal reflection and story discovery. Every original category and all 58 original question identifiers remain available. The new flow adds 14 direct preference/scenario/follow-up questions. Topics and question navigation are collapsed until needed; nobody needs to read the questionnaire first.

Back, save, save-and-continue and save-and-exit have explicit pending/error states. Unsaved changes block topic/stage/view navigation and browser unload. Failed/stale saves retain inputs. The device retains only an account/student-scoped question identifier, never answer text. Returning on that device resumes that question. Without a saved cursor, the first unvisited question is offered; saved answers are available on every device. Revisiting an answer and changing its audience increments its revision.

## Responses and sharing

Before responding, students see the current audience and two independent controls:

- **Allow my parents or guardians to see this response**: checked for a new student response.
- **I’d like to discuss this further with my counselor**: unchecked for a new response.

Changing the discussion flag never changes audience or turns an answer into an incomplete state. The counselor summary links requests to the exact response. A counselor can start one discussion follow-up per response; the existing reply/close/reopen workflow tracks its status separately. The database prevents duplicate discussion follow-ups, including simultaneous creation. Ordinary counselor follow-ups remain independent.

**Come back to this** records `deferred`. A discreet decline action records `declined`; `unsure` records uncertainty. Missing rows are unanswered. Flexible choices are explicit answers, with no ranking weight. These states never become inferred preferences. New v2 responses cannot use the old `skip`/`discuss` answer states.

Migration 00065 performs **no answer or audience backfill**. Existing v1 answers retain text, audience, state and context boundaries. Their original prompts remain available. The historical editor can save them as v1; **Review and use the new format** explicitly converts them. No options are guessed from writing. Conversion retains the current audience and requires a revision check. Like any deliberate answer edit, it replaces the current response; protected story snapshots remain unchanged.

Parent interviews use the same presentation with eight separate written prompts. New parent answers remain private to that parent and the counseling team unless that parent widens sharing. Two parents never edit each other's answers. Parent observations are clearly attributed and never affect student rankings.

Stories, narratives, strategy sections, plans and essays keep their independent consent/review controls. Sharing a response never publishes a derived item. Withdrawing response access invalidates dependent source access under the existing revision/permission rules. Shared story text does not expose its protected original snapshot.

## Interview v3: a college-list stage 1 (migration 00073)

Every question now has one job. **Stage 1 builds the college list**; stage 2 gathers essay material; stage 3 reviews and sets boundaries. The approved proposal is the "Counselworks interview rewrite proposal" doc (December 13, 2026).

- `web/src/lib/interview/definitions-v3.json` holds 27 new `LIST_*` stage 1 questions and 29 reworded stage 2/3 questions (same keys, new version); `parent-definitions-v3.json` adds parent R9 (cost) and R10 (distance). `STUDENT_KEYS` in `template.ts` is the current interview, in order. Unchanged questions keep their v2 definition, so saved answers to them stay current.
- **Retired** (definitions kept, answers kept and shown read-only under "Earlier answers"): all v2 stage 1 questions, plus B1, B2, B3 (now profile data), C6 and G6. I2 moved to stage 2.
- A saved answer to an older wording of a current key is shown read-only with its original prompt. **Review and use the new format** converts it up a version; the database refuses any downgrade.
- New formats and rules: `colleges` (catalog college ids, rendered as names, at most 15) and `maxChoices` on multi-select questions, enforced in the action and the database guard. v3 importance reads Nice to have / Important / Deal-breaker; v2 answer text keeps its original labels.
- Stage 2 questions carry essay tags (`ESSAY_TAGS`), shown to the student as "Useful for".

### How stage 1 answers build the list

Phase 11 adds examples and guidance alongside the existing questions. Students can choose up to three priorities in order, move a choice up or clear it. The remaining choices close any gaps. Each choice explains how Explore can use it. The saved order uses the existing answer format.

`list-profile.ts` reads current, active student `LIST_*` answers. Parent responses, older wordings, inactive branches, deferred and declined answers supply no preferences. An unsure answer contributes no choices. Free text can clarify a research question, but it never generates points or exclusions.

`colleges/list-fit.ts` records each comparison against the answer ID, version and revision. A **match** or **mismatch** carries points according to the answer’s importance and the strength of the evidence. **Verify**, **unknown** and **flexible** carry zero points. Missing evidence never lowers the score or moves a college to a later group. See [personal fit in Phase 11](./COLLEGE_DISCOVERY.md#how-personal-fit-works-in-phase-11) for weights, partial credit and examples.

| Evidence that can influence fit | What still needs research |
| --- | --- |
| Reported bachelor’s programs and reviewed university majors, with partial credit across several fields | Unconfirmed fields. Entry policies remain application research even when major availability is unknown. |
| Enrollment, setting and city size, regions, public or private status and in-state public status | Travel time, college-town life and local climate. State climate estimates can support a preference only. |
| [CDS section sizes and first-year aid](./CDS_REFRESH.md), comparable average net price and specific merit awards | Discussion formats, faculty access, academic workload, award eligibility and personal cost. Public net prices require matching known home and campus states. |
| [Published university evidence](./COLLEGE_SOURCES.md) of a selected activity or event | Campus culture, housing, Greek life, varsity teams, student body, services and special programs. A single example cannot settle a requirement. |

The priority adjustment applies once to the strongest match and once to the strongest difference in a ranked area. Ranking career can add points for graduation and earnings. Reputation and unsupported preferences guide research only. Students and counselors can expand the priority breakdown for a college to see the adjustment already included in its score.

A rule-out or known deal-breaker conflict excludes a college from recommendations. Counselors can review the reasons, all named exclusions and up to ten other high-scoring exclusions. Students who have only v2 answers retain the earlier staff scoring path described below.

## Interview v4: essay material, boundaries and the parent interview (migration 00074)

Stage 1 is unchanged (v3). This version finishes the rewrite for stages 2 and 3 and the parent interview. The approved proposal is the "Interview stages 2 and 3 and parent questions: proposed revision" doc (December 13, 2026).

- `definitions-v4.json` holds 24 student definitions and `parent-definitions-v4.json` holds 12 parent definitions. `STUDENT_KEYS` and `PARENT_KEYS` in `template.ts` are the current interviews, in order; each key uses its newest released definition.
- **Stage 2 (36 questions, all open text)** gathers essay material. Every question has an entry in `ESSAY_TAGS`. New: B8 (what started the student's interest in their field; asked only when stage 1 names a field) and C7 (a conversation with someone who disagreed). I3 moved here from stage 3. **Retired**: B4, B6, E2, E6, G5, H3 (definitions and answers kept, shown read-only under "Earlier answers").
- **Stage 3 (6 questions)** covers review and boundaries: A5, I4, J5 (off-limits essay topics, a checklist), J7 (how involved parents should be in essays), J8 (who makes the final decision) and J6. These questions have no importance scale; only stage 1 does.
- **Parent interview (14 questions)**: stage 1 R1 (ranked priorities), R9, R11 (yearly budget), R10, R12 (support), R2, R3; stage 2 R4, R6, R5; stage 3 R7, R13, R14 (off-limits topics), R8. New parent answers stay private to that parent and the counseling team unless the parent widens sharing.

### Parent and student comparison

`PARENT_STUDENT_PAIRS` in `list-profile.ts` lists the parent questions that mirror a student question; the summary's "Where a parent and the student differ" panel shows each difference for anyone who can read both answers.

| Parent | Student | Compared as |
| --- | --- | --- |
| R1 priorities | LIST_PRIORITIES | The three picks, in any order |
| R9 cost | LIST_COST | The single pick |
| R10 distance | LIST_DISTANCE | The single pick |
| R12 support | LIST_SUPPORT | The picked options |
| R7 essay involvement | J7 | The single pick |
| R13 final decision | J8 | The single pick |
| R14 off-limits topics | J5 | Only topics the parent adds beyond the student's |

Only current-wording, answered choices are compared; nothing is inferred from an earlier free-text answer. Parent answers never change college scores or the student's own choices. R11 (budget) is a counselor reference and is not compared.

### Off-limits essay topics

`interview/boundaries.ts` reads J5 and R14. The essay planning board shows an "Off limits for essays" panel: staff see the student's list and each parent's; a student or parent sees only their own. Essay planning AI assistance receives the **student's** list as `offLimitTopics` and is instructed not to propose angles, sections or questions that rely on those topics; the request form tells the user these topics are sent. Parent answers are never sent to AI. "Nothing is off limits", undecided, deferred and declined answers produce no boundary.

## Finishing stage 1 and student college suggestions (migration 00075)

Finishing stage 1 is a milestone. When a student saves the last stage 1
question with "Save and continue" and has not finished the stage before, the
conversation shows "Your college list profile is ready" instead of moving on.
Either finish button calls `reviewInterviewStage` for stage 1, which records the
student's stage-1 checkpoint. For a student's stage 1 that action now:

- requires at least one current stage 1 answer that is answered or still
  exploring (every question stays optional);
- on the first finish only, sends a bell notice to the student's assigned
  counselors (firm owners when none is assigned) linking to Recommend.

"Mark this stage reviewed" on stage 1 goes through the same action, so it is the
same milestone. Stage 2 is not required.

Students can search or browse **Explore colleges** (`/student-explore`) before
the checkpoint. Finishing stage 1 adds personalized recommendations, notes and
the option to suggest a school to the counselor. The server checks the milestone
again on submission. Parent and staff routes do not expose this student view.

Explore, the interview picker, and staff recommendations read all pages of
the catalog with a unique ordering. Search includes unsynced schools and uses
the same aliases in Explore and the interview. Explore pages results 20 at a
time after sorting. Both recommendation views use synced colleges, structured stage 1 choices
and supporting academic profile data. Publisher rankings, parent responses,
staff notes and admission odds do not affect fit.

A known requirement conflict or explicit rule-out removes a school from the
suggestions but remains visible on direct search. Reported bachelor’s programs
can resolve matching fields for the stated year. Explore leaves direct admission to
application research and never creates a second check for entry policy.
A [reviewed university source](COLLEGE_SOURCES.md) can fill a missing major.
Related subjects and historical degrees alone leave the check open. Explore groups unresolved
requirements in one disclosure. A page-level reminder covers written deal-breakers.
No filters are inferred from written text.
Eligible named schools appear first, followed by other suggestions in score order.

From a college card the student can suggest the college to their counselor with
an optional note. Suggestions live in `student_college_suggestions`:

- **Student:** inserts (only after the stage-1 checkpoint, only a college not on
  the list), withdraws a pending one, or suggests again after a decline.
- **Owner, admin or assigned counselor:** adds it from "Suggested by the
  student" on the student's college list page (choosing a category, which
  creates the normal `student_colleges` row through `insertStudentCollege`) or
  declines with a note. Adding the same college through the normal add form also
  marks a pending suggestion added. The student gets a bell notice either way.
- **Parents:** no access. A suggestion reaches the family only once it is added,
  through the college list. This is a deliberate visibility decision.

The database guard `guard_college_suggestion` enforces these transitions.
`supabase/tests/college-suggestions.sql` covers the unlock, the transitions,
parent denial and two-firm isolation.

## Versioned structured answers and provenance

`web/src/lib/interview/definitions-v2.json` is the released v2 student definition manifest. Stable question keys, stable option IDs, format, stage/topic, source reference, optional criterion and optional branch condition live together. `template.ts` retains v1 student prompts and parent definitions. `interview_question_definitions` stores the released definitions in the database; authenticated users can only read them. Meaning/wording changes require a new definition version rather than editing released definitions.

V2 rows store `template_version=2` and `structured_response={version:2, optionIds:[], text:"", importance:"preference"|"important"|"requirement"}`. `discussion_requested` is independent. Existing `answer` is a readable, database-validated representation for stories, strategy references, essay planning and shared AI context. References continue to use answer ID and revision; fit explanations additionally retain question key and definition version. Invalid options, duplicate IDs, contradictory open choices, invalid formats and old alternative discussion states are rejected in actions and database guards.

Predictable branches:

| Trigger | Follow-up |
| --- | --- |
| A3: `focused` | FIT_PROGRAM_DETAIL |
| P3: any concrete support option | FIT_SUPPORT_DETAIL |
| J2: any practical requirement | FIT_REQUIREMENT_DETAIL |
| P2: `compare` or `depends` | FIT_TRADEOFF_DETAIL |

An earlier follow-up stays readable/editable in review if the trigger changes. It does not affect current matching/context while inactive. Deferred/declined and legacy skipped/discussion topics stay out of AI sources and suggested questionnaire topics. An answered preference with the **new** discussion checkbox remains available under its existing source permissions.

## Earlier v2 matching and historical data gaps

The November 17, 2026 production audit found size, normalized setting and institution type on all 250 colleges in that snapshot. Only 25 had a state. The other 225 stayed unknown for state comparisons. Browser fixtures supply explicit college attributes because seed coverage differs.

When no current Stage 1 list answers exist, staff recommendations fall back to `scoreCollegeWithInterview` and the earlier profile rules. The table below describes that fallback. Interview values never overwrite manually maintained profiles.

| Question / options | College field and rule | Ranking effect |
| --- | --- | --- |
| FIT_SIZE: `small`, `medium`, `large` | `undergraduate_size`: <5,000; 5,000–15,000; >15,000 | Direct comparison |
| FIT_SETTING: `city`, `suburb`, `town`, `rural` | Exact normalized `locale_type` | Direct comparison |
| FIT_STATES: two-letter state IDs, including DC | `state_region` | Direct comparison |
| FIT_TYPE: `public`, `private` | Public / Private nonprofit `institution_type` | Direct comparison |
| P1 ranked option IDs | Ordered priorities in counseling summary | No unsupported weighting inferred |
| FIT_DISTANCE; FIT_FRIDAY; FIT_COMMUNITY; FIT_LEARNING; FIT_ACTIVITIES | Travel, social life, belonging, teaching and activities need research | No ranking effect |
| FIT_AID; P3; A3; J2; P2 and their short follow-ups | Costs/aid, services, programs, practical limits and tradeoffs need direct verification | No ranking effect |

For a supported direct preference, an available matching attribute adds 8 points for a flexible preference, 14 for important, or 20 for a requirement; a mismatch subtracts the same amount. Multi-select means any selected option can match. An explicit no-preference choice adds no weight. Unknown attributes add/subtract nothing and requirements remain unverified. This fallback orders candidates by fewest known requirement mismatches, then by score. Academic and graduation signals remain. The older U.S. News fields no longer add points. Average net price is a campus aggregate.

An answered interview state/type choice supplies that criterion during scoring so it is not counted twice with the old profile. A disjoint manual profile value is flagged for confirmation, and the profile is unchanged. Uncertain/deferred/declined choices supply no preference. Scenarios do not imply personality, campus setting or a firm requirement. The counselor summary exposes priorities, requirements, flexibility, uncertainty, separate parent observations and research gaps. Parent-facing summaries receive only their currently authorized sources; the full ranking interface remains staff-only.

## Authorization and verification

Assignment, firm, student ownership and household checks remain in shared authorization helpers. Existing RLS applies to the added answer/follow-up columns. New global definition rows are read-only to authenticated users and unavailable to anonymous users. No new privileged client, model provider, package, queue or email is added.

The conversational interview is deployed, with production migration **00065_conversational_interview.sql** applied. Shared-context essay planning and saved-version coaching subsequently shipped in [PR #71](https://github.com/studyworksprep/counselworks/pull/71) and [PR #75](https://github.com/studyworksprep/counselworks/pull/75). Verification covers a fresh complete migration/seed run; existing isolation/downstream SQL suites; the new `supabase/tests/conversational-interview.sql`; pure validation/branching/matching tests; and real student, assigned counselor and two-parent browser journeys with saved records, privacy withdrawal, legacy editing, stale saves, mobile layout and accessibility checks. The optional AI contract-fixture suite checks compatibility with existing assistance, not live model quality.
