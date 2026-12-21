# Student college discovery

Students open **Find similar colleges** on a research profile or **Similar colleges** on an Explore card. **Compare both** opens the starting college and its alternative in that order. It leaves the student's separate comparison tray intact. The return link preserves the open panel, original results page and filters. Deeper links are deliberately bounded by the return URL allowlist.

## Reading Explore cards

Cards show up to four highlights. The strongest direct comparisons come first, followed by supporting evidence such as past bachelor’s degrees. Known conflicts stay visible in search and exclude schools from recommendations. A single expandable count lists unresolved requirements, including those on similar colleges. The full college profile keeps the remaining questions under **How it fits**. A college’s admission rate provides no evidence of its academic workload.

The page opens with three counts that link into My College List: **Saved** (private saves that are not on the list), **Sent** (suggestions still waiting on the counselor) and **On my list**. Each card then reads top to bottom: name and location, key facts as chips, why it fits, differences, and actions. **Add to my list** adds the college in one press through the same `addCollegeToMyList` action as the Add college dialog (Unclassified until the counselor sets a category; counselor notified). It is hidden while a suggestion for that college is waiting. **Save privately** and **Suggest to my counselor** work as before.

Students and counselors see one reminder per page for an active written deal-breaker. Only a yes/no flag leaves the interview for this reminder. Written answers never filter colleges, count as unresolved requirements or trigger student recommendations by themselves.

## Class sizes and financial aid

The [Common Data Set refresh guide](./CDS_REFRESH.md) explains which class and aid records pass validation and how they affect a preference. Student profiles and comparisons show section sizes and first-year aid separately, each with its own reporting period and source. Shared college workspaces offer the same figures in a disclosure for students, family members and staff. Missing records add no empty panel. Search cards retain the four-highlight cap. Aid figures stay on the profile.

## Official university research

[Official sources and counselor review](COLLEGE_SOURCES.md) describes how checked university pages can fill a program gap. Explore gives a reviewed major the same single share as an IPEDS match and identifies its source. Entry rules and scholarships stay in the research details. No university site is queried during a search.

## Programs and setting

Explore, the college profile and comparisons show bachelor’s programs reported to IPEDS for 2024–25. Search accepts aliases and related subjects and shows the college’s actual program title. Matching applies narrower rules to the student’s structured choices. When a college reports a selected major that triggered the direct admission question, Explore leaves entry policies for application research. The program earns its normal points. Other unconfirmed fields still appear as checks. A program code confirms the field for the reporting year only.

In `ipeds-programs.ts`, a specific preference such as computer science uses 11.0701. General computing (11.0101) remains a lead. The nursing choice requires a registered nursing program (51.3801). Broader choices can match multiple disciplines, such as psychology or neuroscience. Preparatory and adjacent programs such as pre-engineering or art history stay searchable. They cannot satisfy an engineering or studio art requirement. Custom text never supplies a program match.

Each field selection earns its share of a single weighted interview question. Three fields with two matches earn two thirds of the question weight, rounded once. The remaining choice stays open. When no field matches directly, a related historical degree group can add a smaller lead worth four points multiplied by the academic priority factor and divided by the number of selections. No record carries zero points and never excludes a college.

Campus setting uses 12 NCES locale codes. A large city has at least 250,000 residents, a midsize city has 100,000 to 249,999 and a small city has fewer than 100,000. The interview groups small and midsize together. Search supports each size separately and preserves general city searches. A generic city record cannot settle a specific size. Conflicting federal records stay open. A town classification does not establish the role of the college in local life.

See [the IPEDS refresh guide](IPEDS_REFRESH.md) for the annual update, validation and source data.

## List balance guidance

On **My College List → On my list**, only active, counselor-assigned categories count. The chart keeps all five labels. For guidance, Reach includes Far Reach and Likely includes Safety. An unknown category stays visible as Unclassified and prompts a counselor review. Saved schools, requests and removed entries never fill a gap.

Guidance uses the existing balance rules. With at least three classified schools, it flags a missing Likely or Target group or a Reach share above 60%. When the list leans toward reaches, the smaller of the other two groups takes priority. A tie favors exploring broader admission options. The list page never loads the catalog for guidance.

After Stage 1, the link opens **Explore** with published schoolwide admit rates above 60% for the Likely gap or from 25% through 60% for the Target gap. These are research filters. Only the counselor assigns categories and approves additions. No personal admission forecast is shown.

Explore ranks up to 12 new schools in the selected range using the usual fit rules. Each needs a matching Stage 1 choice or a historical degree related to a field the student selected. A test score or graduation rate alone is insufficient. The same exclusions as similar colleges apply, and unresolved requirements stay visible on the cards. Opening a profile or comparison preserves the selected range on return. Regular search and recommendations remain available separately.

## List research summary

**My College List** is where a student manages the pool of colleges they are exploring and researching. The step-by-step work of applying (deadlines, checklists, next steps, writing) is tracked on **Applications**, so the Cards layout does not repeat it.

**On my list** opens with four cards built from the student-facing plan rows (`buildCollegePlan`, summarized by `summarizeCollegePlan` in `web/src/lib/colleges/plan.ts`): colleges on the list (with how many are still being researched), how many the student has rated for interest, how many have open questions, and how many have an application. The old Planning view is gone: its deadline, application and writing columns are the list on **My Applications** (`docs/APPLICATION_READINESS.md`), and interest and open questions are edited on each college's card here. `/student-colleges?tab=list&view=plan` and `/student-applications?view=plan` redirect to My Applications. The last card is the handoff to **My Applications**.

**On my list** has two layouts. **List** (the default) is one compact row per college so a list of 15 to 25 schools reads at a glance (`CollegeListBoard`, `web/src/components/colleges/college-list-board.tsx`):

- **Columns.** Category, round, admit rate, average net price, my interest and status show by default. The Columns menu adds location, intended major, school type, setting, undergraduates, SAT and ACT averages, graduation and retention rates, median earnings, tuition and US News rank. The catalog of columns is `COLLEGE_LIST_COLUMNS` in `web/src/lib/colleges/list-columns.ts`; no counselor-private field is a column.
- **Sort.** By the student's own order, college name or any column, in either direction, with missing values last. "Group by category" bands the rows by category.
- **My order.** The student drags rows or uses the arrow buttons. The order is saved by `saveCollegeOrder` to `student_saved_colleges.list_position` (migration 00079), the student's private row, so it never changes the counselor's `sort_order` and nobody else can read it. Colleges the student has not placed follow in the counselor's order. "Make this my order" keeps any sorted view as the student's order.
- **Details.** A row opens a side panel with the same card the Cards layout shows.
- **Compare.** The checkbox on each row feeds the existing comparison tray.

- **Add a college.** "Add college" in the page header opens a catalog search (the same matcher as Explore, `searchCollegesToAdd`) and adds a school without leaving the page (`addCollegeToMyList`). The college joins the list at once as **Unclassified**; the counselor is notified, sees it marked "Added by student" on the staff list, and must choose a category when editing it. The family list shows it under Unclassified. A college the counselor removed, or one waiting in **With my counselor**, cannot be added this way.
- **Start application.** A college without an application offers "Start application" in its row and on its card. The student picks the round; the application is created with that round's estimated deadline (`startMyApplication`), the list entry moves to Applying, the counselor is notified, and the student lands on it in **Applications**. Writing for it is assigned by the counselor.

The sort, grouping and column choices are a per-browser preference (local storage, keyed by firm and user), like the staff planning table's columns. **Cards** (`?view=cards`) shows the full cards grouped by category.

On a card, each college shows the student's private interest rating and open questions (`CollegeCardResearch`), both edited in place with the shared `PrivatePlanForm`. A college with a linked application adds one link to it on Applications, labeled with its stage. Nothing else about the application appears on the card.

## How alternatives are chosen

Ordinary profiles read one catalog record. Comparisons read two to four. Only opening the similar panel loads a full, paginated catalog for that profile. Selection runs on the server. The browser receives the displayed results, never the whole catalog or a list of raw interview answers.

Before Stage 1 is complete, the panel compares campus facts without personal fit. After completion, it uses the same current student answers as Explore. It omits the starting college, unsynced schools, saved and listed schools (including removed ones), prior counselor requests when available, schools the student already named or ruled out, and known conflicts with requirements. A search for a field carries through if the starting college has matching program records. Other search filters stay on the return link so students can explore different settings. Unknown requirements remain visible.

Each alternative needs at least two shared features and a clear difference. The differences are at least $1,000 less in reported average annual net price, a different known campus setting, or an overall admit rate at least five percentage points higher. For the price comparison, a public college must be in the student's known home state or, if unknown, the starting college's state. Average net prices cannot estimate an individual family's aid. Admit rates describe the whole school.

The following weights are product choices. They are intended to give students useful leads and have no interpretation as probabilities.

| Shared feature | Weight |
| --- | --- |
| Reported programs matching the search or the same program related to the interview | 4 |
| Otherwise, at least five shared program titles covering at least 40% of the union | 3 |
| Smaller enrollment at least 70% of larger enrollment | 3 |
| Same state or, failing that, same region | 2 or 1 |
| Same campus setting | 2 |
| Same institution type | 2 |
| Graduation rates within five or ten percentage points | 4 or 2 |
| Admit rates less than five percentage points apart | 2 |

A campus needs five similarity points before the interview can affect its position. The personal adjustment is one eighth of the fit score, limited to four points in either direction. Fewer unresolved requirements come first. The selector looks for different contrasts within three points of the third-best peer, without introducing more unresolved requirements to fill a category. When evidence is sparse it can return fewer than three schools.

## How personal fit works

Students and counselors use the same Stage 1 scoring rules for the current interview. A student's top priorities give extra weight to the related answers. The strongest SAT or ACT proximity contributes at most six points once. Reputation only contributes when it is a top-three priority. Older interview scoring, reach/target/likely categories and counselor list approvals are unchanged.

The selection logic is in `web/src/lib/colleges/similar.ts`. Interview weights and catalog evidence are in `list-fit.ts` and `list-signals.ts`. The offerings snapshot and the historical completions snapshot are kept separate. No migration, new API, external request or background job is needed.
