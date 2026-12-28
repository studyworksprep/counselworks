# Design system

Living document. Last verified December 27, 2026 (theme refresh, phases 1–2; interview polish; messages; application detail pages; remaining student and family pages).

The look of CounselWorks is defined in three shared places. A page should
name what a thing is and let these decide how it looks. Do not restate a
pattern's classes in a page; if a pattern recurs and has no entry, add one
here rather than copying the classes a second time.

| Layer | Where | Holds |
| --- | --- | --- |
| Tokens | `web/src/app/globals.css` `@theme` | Colors (primary, status scales, ink, canvas), fonts, shadows |
| Element defaults | `globals.css` `@layer base` | Bare `h1`–`h3`, classless form controls, `th`, `summary`, focus rings |
| Shared styles | `globals.css` `@layer components` | The named entries below |
| Components | `web/src/components/ui`, `cards`, `layout`, `tables`, `modals` | Anything with behavior or structure |

The page background is white in every shell and on every public page. Regions are
separated by light border lines (`border-gray-200`): the sidebar edge, the line under the
page header, and card borders. `canvas` is only the soft fill for insets inside a card
(`inset`, `detail-grid`, `stat-strip`); never use it, or a gray, as a page background.

Shared styles sit in Tailwind's components layer, so a utility on the same
element still overrides one (for example `field mt-1 max-w-xs`).

## Color

- **Primary** is the brand color and a firm's white-label color
  (`components/brand/firm-theme.tsx`).
- **Status** uses the tone maps in `components/ui/tones.ts` (`TONE_CHIP`,
  `TONE_SURFACE`, `TONE_FILL`, `TONE_ICON`). Never a raw palette class.
- **Area colors** live in `components/ui/area-tones.ts`. Each part of the
  product has one color, chosen by its area icon, and it is the same in all
  three portals: home indigo, people teal, colleges and applications violet,
  writing rose, planning amber, messages/documents/calendar sky, billing
  emerald, setup slate. Use `IconTile`, `StatCard`, `FeatureBanner` or
  `ShortcutTiles`, or read `TONE_TILE` / `TONE_TEXT` / `TONE_PANEL` /
  `TONE_ACTIVE` / `TONE_BAR` / `TONE_TRACK` / `TONE_STROKE` / `TONE_EDGE` /
  `TONE_SOLID`. The interview colors each stage by the area its answers feed
  (`components/interview/stage-tones.ts`). Raw palette classes are allowed only in that
  file; `tests/unit/design-guards.test.ts` rejects them in `.tsx`.

## Type

Inter for text, Playfair Display (`font-display`) for page titles, card
titles and the wordmark. `h1` and `h2` take the serif by default.

## Shared style entries

| Entry | Use for |
| --- | --- |
| `section-title` | A card or dialog title (bare `h2` already matches) |
| `subsection-title` | A heading inside a card |
| `eyebrow` | Small uppercase label above a value or group |
| `meta` | Secondary line under a title |
| `surface` | A white card when `Card` cannot be used |
| `inset` | A tinted panel inside a card: notes, facts, empty messages |
| `tile-box` | A plain bordered box |
| `card-head` | Applied by `CardHeader` when it is given an `icon`: icon tile, then the title row |
| `thread-item` | A conversation in a message list (`data-active` marks the open one) |
| `bubble` | A message bubble (`data-mine` for the sender's own) |
| `day-divider` | The date between two days of messages |
| `unread-count` | The unread count on a list row, matching the sidebar's |
| `pane-empty` | A centered placeholder in an empty pane |
| `stat-strip` | A row of small label-over-value figures inside a card (a `dl` of `div > dt + dd`) |
| `detail-grid` | Facts about one record, label over value on soft insets (a `dl` of `div > dt + dd`); used by the task page and the meeting dialog |
| `date-tile` | A calendar-page date, month over day (two spans); `data-tone="warning"` for deadlines, `"danger"` once overdue |
| `callout` (+ `callout-warning` / `-info` / `-danger` / `-success`) | A short in-page note that is not live feedback; use `Alert` for feedback after an action |
| `progress-chip` (+`data-done`) | One part of a record on a completeness strip: green with a check once it holds something, amber until then, and a link to that part of the page. Used by `ProfileProgress` (`components/profile/profile-view.tsx`), the shared read side of the staff Profile tab and the student Profile page |
| `auth-panel` | The dark brand panel on the landing page and in `BrandFrame` (`components/brand/brand-frame.tsx`), the frame around sign-in, sign-up and the welcome page. Its feature list is `FeatureHighlights`. The Clerk widgets themselves are themed in `components/brand/clerk-appearance.ts`, which restates the theme tokens as plain colors |
| `panel` | An outlined group nested inside a card (no fill, no shadow) |
| `row-link` + `row-arrow` | A list row that is itself a link (add `group`) |
| `list-row`, `row-list` | A list row holding its own controls; `data-done="true"` mutes it |
| `link` | A link inside a sentence. Stand-alone links are `ArrowLink` or `LinkButton` |
| `field` | A full-width input, select or textarea |
| `control` | The field look without the full width (inline filters) |
| `field-label`, `field-hint` | Label above and hint below a field |
| `check-row` | A checkbox or radio with its label |
| `form-actions` | The Save / Cancel row of a form |
| `data-table` | A table; rows with `data-clickable="true"` highlight on hover |
| `toolbar` | The filter strip at the top of a list card |
| `pager-button` | Previous / Next under a table |
| `tab-bar`, `tab` | Section tabs; the current tab carries `aria-current="page"` |
| `pill-tabs`, `pill-tab` | Segmented filters; current one by `aria-selected`, `aria-pressed`, `aria-current` or `data-active` |
| `choice` | One option in a set of pickable buttons; current one by `data-active` or `aria-pressed` |
| `option-card` | A pickable answer: a whole-row `label` around its checkbox or radio; the checked row highlights itself. On a button, `aria-current="true"` marks the chosen one |
| `meter` | A slim progress bar: the track with one child as the fill; color from `TONE_TRACK` / `TONE_BAR` |
| `step-badge` | A numbered step marker; tint from `TONE_TILE`, finished from `TONE_SOLID` |
| `accent-card` | A white card with a colored top edge (pair with `TONE_EDGE`) |
| `outline-row` | A row in an outline or step list that is itself a button; current one by `aria-current`, tinted with `TONE_ACTIVE` |
| `dialog`, `dialog-header`, `dialog-footer` | Modal chrome (`components/modals/modal.tsx`) |

A form control written with no `class` at all gets the field look from the
element defaults. A control with classes opts in with `field` or `control`.
Field errors are styled from `aria-invalid="true"`, which `Input`, `Select`
and `Textarea` set from their `error` prop.

## Components to reach for first

- Page frame: `PageShell` (header with section eyebrow, area icon tile and
  serif title). Navigation and area icons: `components/layout/nav-config.ts`.
- Portal documents pages: `PortalDocumentBoard` (`components/documents/portal-document-board.tsx`), shared by
  My Documents and Family Documents; `lib/documents/portal-board.ts` groups the files by category.
- Cards: `Card`, `SectionCard` (icon tile, title, one action), `StatCard`,
  `FeatureBanner`, `ShortcutTiles`. `SummaryPanel` opens a page about one record: its state,
  one action and the facts behind it (decision, agreement, balance due).
- Dates: `DateTile` (`components/ui/date-tile.tsx`) draws the `date-tile` entry.
- Actions: `Button`, `LinkButton`, `ArrowLink`, `QuickLinks`.
- Status: `StatusChip`, `Badge`.
- Lists: `DataTable`, `EmptyState`. Link the name in each row with `RowLink`. In a narrow list, hide the
  lesser columns (`hidden @2xl:table-cell` inside an `@container`) and repeat their facts under the name,
  as the Students and Families lists do. Separate "nothing yet" from "nothing matches" in the empty state.
- Add forms: a `SectionCard` holding labeled `Input`/`Select` fields, beside `NextStepsCard`
  (`components/cards/next-steps-card.tsx`).
- Messages pages: `MessageCenter` (`components/messages/message-center.tsx`) with
  `useConversation`, shared by staff, students and families; `lib/messages/threads.ts` groups a
  conversation by day and sender. Clock times use the viewer's own time zone (`useViewerTimezone`).
  A parent of several children picks who a new conversation is about in `PortalMessages`;
  `lib/messages/family-subjects.ts` decides which counselors it reaches.
- The single-task page, for all three roles: `TaskDetailView` (`components/tasks/task-detail-view.tsx`).
  `lib/tasks/detail.ts` decides the headline and which actions show; the main action sits in the
  `SummaryPanel`, except a review, which sits beside the submission.
- Staff task list: `TasksClient` (`app/(dashboard)/tasks`), shared with the student and family workspaces;
  `lib/tasks/staff-list.ts` decides due timing, counts and order (finished work last, never "overdue").
  The review queue and counselor caseload are `review-queue-view.tsx` and `caseload-view.tsx`.
- The staff application page opens with a `SummaryPanel` (stage or decision, deadline, aid, deposit). A deadline
  is late only from the day after it, on the firm's calendar.
- Workflow templates: `templates-view.tsx` groups them by grade; the template page numbers its steps with
  `step-badge` and says who, when and who can see each one in plain words.
- Documents and proposals: `DocumentsClient` (also embedded in the student and family workspaces),
  `DocumentRequestsPanel`, `ProposalsClient`, `ProposalForm` and `ProposalActions`. Proposal status colors
  come from `PROPOSAL_DISPLAY_TONES` in `lib/constants/proposals.ts`.
- College planning (staff): student lists, discover, compare, recommendations, data sync, the college page and the
  catalog review. `CategoryLabel` (`components/colleges/category-label.tsx`) is the one way to show a list category in a row.
- Essays (staff): the list, the editor and its earlier AI results, the prompt bank, the college prompt library and
  annual prompt reviews. Prompt coverage colors come from `PROMPT_COVERAGE_TONES` in `lib/colleges/workspace.ts`.
- Family and student workspaces (staff): every section is a `SectionCard`; the student's college list stays a table until
  phone width (`phone-table-container`), and `RowActions` (`components/ui/row-actions.tsx`) is the "more" button on a row.
  Agreement and portal-account words and colors live in `lib/constants/billing.ts` and `lib/constants/families.ts`.
- Calendar, reports and settings (staff): report tables become cards on a phone (`ReportTable`/`Cell` in
  `reports-client.tsx`); a phone's month grid shows a count per day that opens the day; each setting is a `SectionCard`.
- Student interview: staff, students and parents share one `tab-bar`; answers, stories, brief
  sections and follow-ups carry a `StatusChip`.
- College lists: `CollegeListBoard` (`components/colleges/college-list-board.tsx`), shared by My College
  List and, with `readOnly`, family College Lists (`lib/colleges/family-list.ts`).
- Portal task pages: `PortalTaskBoard` (`components/tasks/portal-task-board.tsx`), shared by
  My Tasks and Family Tasks; `buildPortalTaskBoard` (`lib/tasks/portal-board.ts`) groups the
  rows by due date on the firm's calendar.
- Portal plan pages: `PortalPlanBoard` (`components/workflows/portal-plan-board.tsx`), shared by
  My Workflows and the family Workflows page; `lib/workflows/portal-plans.ts` decides which steps
  are the viewer's to do now.
- Portal settings: `PortalSettings` (`components/notifications/portal-settings.tsx`) around
  `NotificationPrefsCard`, which lists only the emails that person can receive.
- Family billing: `InvoicesCard`, shared with staff and the secure signing link.
  `lib/agreements/family-status.ts` holds the household's wording for each agreement state.
- Agreements: `AgreementView` (`components/agreements/agreement-view.tsx`), shared by the family portal
  and the emailed signing link. Each page binds its own sign action.
- Pages opened from an emailed link: `PublicPageHeader` and `publicFirmBrand`
  (`components/brand/public-page-header.tsx`) for the firm's logo and color.
- Application detail pages (final review, follow-through, decision and enrollment):
  `ApplicationWorkspaceTabs` across the top, then `workspace-parts.tsx` in
  `components/applications` for what they share: `WorkspaceNotices`, `SharingNote`
  and `FollowUps` (the tasks on one record and the form to schedule one).
  `lib/applications/workspace-summary.ts` counts what is confirmed, open and overdue.

## Rules

1. Navigation that goes somewhere is a button, pill or whole-row link, not
   bare underlined text. Links inside a sentence use `link`.
2. Icons support labels; they do not replace them, except in the collapsed
   sidebar and phone tab bar, where the label is still read to assistive
   technology.
3. Small text stays at 4.5:1 or better: gray-500 or darker on white.
4. A dashboard page is a data-loading `page.tsx` plus a presentational
   `*-view.tsx`, so the view can be rendered with sample data.
