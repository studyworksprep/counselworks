# Student college discovery

Students open **Find similar colleges** on a research profile or **Similar colleges** on an Explore card. **Compare both** opens the starting college and its alternative in that order. It leaves the student's separate comparison tray intact. The return link preserves the open panel, original results page and filters. Deeper links are deliberately bounded by the return URL allowlist.

## Searching the catalog in Phases 14 and 15

Both **Explore colleges** and staff **Discover** start with the complete catalog. Name searches recognize abbreviations like UF and FSU. Filters combine, then the chosen order applies before results split into pages of 20. Browse without filters to include campuses outside the rankings and schools with missing measurements.

Try **Computer science**, **Exact major only**, **5,000–20,000** undergraduates and a minimum for median earnings. Choose **Best fit** to order the results using your current stage 1 answers. The usual name search and alphabetical browsing remain available. Best fit keeps known conflicts and schools you ruled out at the end. A pending check carries no penalty. The shorter recommendations panel still leaves out known conflicts and schools already on the list.

- **Exact major only** requires a matching reported bachelor’s program or a reviewed major from the college. The default includes related programs under their actual names. The field and exact setting carry through to similar colleges when the starting school matches.
- **My stage 1 requirements** separates confirmed matches, open checks and known conflicts. A conflict takes precedence when a school also has open checks. A confirmed match requires evidence for every active structured requirement. Written notes stay separate.
- **Class sections under 20** uses the share of undergraduate sections before rounding. **First-year need met** uses the average for first-year recipients of need-based aid. **Academic merit aid** requires both academic criteria and reported non-need awards in the Common Data Set, or a reviewed campus scholarship tagged for merit. These filters describe the campus. Students still need to check their own eligibility.
- **U.S. News** filters use the [verified edition](./COLLEGE_RANKINGS.md#using-ranks-in-search-and-lists). Select a particular overall or program list, enter a maximum position, or sort by rank. Rankings never affect Best fit.

## Reading Explore cards

Cards show up to four highlights. The strongest direct comparisons come first, followed by supporting evidence such as past bachelor’s degrees. Known conflicts stay visible in search and exclude schools from recommendations. A single expandable count lists unresolved requirements, including those on similar colleges. The full college profile keeps the remaining questions under **How it fits**. A college’s admission rate provides no evidence of its academic workload.

**How we choose these colleges** explains the order on Explore. On a full profile, **How it fits → How your priorities shaped this match** shows each ranked priority, the net points it contributed and what Explore can compare. Counselors see the corresponding explanation on Recommend. Those adjustments are already included in the score. **No adjustment** can mean that no evidence qualified or that opposing effects canceled out.

The page opens with three counts that link into My College List: **Saved** (private saves that are not on the list), **Sent** (suggestions still waiting on the counselor) and **On my list**. Each card then reads top to bottom: name and location, key facts as chips, why it fits, differences, and actions. **Add to my list** adds the college in one press through the same `addCollegeToMyList` action as the Add college dialog (Unclassified until the counselor sets a category; counselor notified). It is hidden while a suggestion for that college is waiting. **Save privately** and **Suggest to my counselor** work as before.

Students and counselors see one reminder per page for an active written deal-breaker. Only a yes/no flag leaves the interview for this reminder. Written answers never filter colleges, count as unresolved requirements or trigger student recommendations by themselves.

## Class sizes and financial aid

The [Common Data Set refresh guide](./CDS_REFRESH.md) explains which class and aid records pass validation and how they affect a preference. Student profiles and comparisons show section sizes and first-year aid separately, each with its own reporting period and source. Shared college workspaces offer the same figures in a disclosure for students, family members and staff. Missing records add no empty panel. Search cards retain the four-highlight cap. Detailed aid figures stay on the profile.

For Stage 1 scoring, a public college’s average net price counts only when the college and the family have the same known state. The published figure remains available for research even when residency is unknown or the student lives elsewhere. A comparable price under $20,000 or a reported 100% average of demonstrated need met can support a need-based aid preference. Neither establishes affordability for a particular family. When aid is a deal-breaker, it stays open for review.

## Official university research

[Official sources and counselor review](COLLEGE_SOURCES.md) describes how checked university pages can fill a program gap. Explore gives a reviewed major the same single share as an IPEDS match and identifies its source. A published campus event, activity or merit scholarship tied to a specific choice can support a preference at half weight. Each question counts once. Stronger Common Data Set evidence for merit takes precedence. An example alone cannot satisfy a requirement or establish campus culture, award eligibility or access. No university site is queried during a search.

## Programs and setting

Explore, the college profile and comparisons show bachelor’s programs reported to IPEDS for 2024–25. Search accepts aliases and related subjects and shows the college’s actual program title. Matching applies narrower rules to the student’s structured choices. Explore checks each selected field for availability. It leaves entry policies for application research and never adds a separate direct-admission check or score. A program code confirms the field for the reporting year only.

In `ipeds-programs.ts`, a specific preference such as computer science uses 11.0701. General computing (11.0101) remains a lead. The nursing choice requires a registered nursing program (51.3801). Broader choices can match multiple disciplines, such as psychology or neuroscience. Preparatory and adjacent programs such as pre-engineering or art history stay searchable. They cannot satisfy an engineering or studio art requirement. Custom text never supplies a program match.

Each field selection earns its share of a single weighted interview question. Three fields with two matches earn two thirds of the question weight, rounded once. The remaining choice stays open. When no field matches directly, a related historical degree group can add one lead worth four points divided by the number of selections, rounded to the nearest whole point. Priorities never multiply this lead. The field still needs verification. Missing evidence adds zero points and never excludes a college.

Campus setting uses 12 NCES locale codes. A large city has at least 250,000 residents, a midsize city has 100,000 to 249,999 and a small city has fewer than 100,000. The interview groups small and midsize together. Search supports each size separately and preserves general city searches. A generic city record cannot settle a specific size. Conflicting federal records stay open. A town classification does not establish the role of the college in local life.

See [the IPEDS refresh guide](IPEDS_REFRESH.md) for the annual update, validation and source data.

## List balance guidance

On **My College List → On my list**, only active, counselor-assigned categories count. The chart keeps all five labels. For guidance, Reach includes Far Reach and Likely includes Safety. An unknown category stays visible as Unclassified and prompts a counselor review. Saved schools, requests and removed entries never fill a gap.

Guidance uses the existing balance rules. With at least three classified schools, it flags a missing Likely or Target group or a Reach share above 60%. When the list leans toward reaches, the smaller of the other two groups takes priority. A tie favors exploring broader admission options. The list page never loads the catalog for guidance.

After Stage 1, the link opens **Explore** with published schoolwide admit rates above 60% for the Likely gap or from 25% through 60% for the Target gap. These are research filters. The counselor assigns categories. A student can add an Unclassified college directly or submit a suggestion for review. No personal admission forecast is shown.

Explore ranks up to 12 new schools in the selected range using the usual fit rules. Each needs a matching Stage 1 comparison or evidence related to a field the student selected. Career outcomes qualify only when the student ranked that priority. Test scores and saved profile preferences alone cannot qualify a college. The same exclusions as similar colleges apply, and unresolved requirements stay visible on the cards. Opening a profile or comparison preserves the selected range on return. Regular search and recommendations remain available separately.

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

A campus needs five similarity points before the interview can affect its position. The personal adjustment is one eighth of the fit score, limited to four points in either direction. The selector considers peers at most three points below the third strongest, favors a mix of contrasts and returns up to three schools in descending order of adjusted similarity. Ties break by college name and ID. Open checks affect neither selection nor order.

## How personal fit works in Phase 11

Explore and counselor recommendations use the same [Stage 1 answers](./STUDENT_INTERVIEW.md#how-stage-1-answers-build-the-list). Both consider synced colleges outside the student’s list. They remove explicit rule-outs and known deal-breaker conflicts, then show eligible named schools first. Within each group, higher scores come first. Explore includes up to 12 additional schools and counselors see up to 20. Missing information earns zero points. The number of open requirements never changes the order, including in list balance and similar college results.

A full match adds 8 points for **Nice to have**, 14 for **Important** or 20 for **Deal-breaker**. A known difference subtracts the corresponding amount. Avoiding a region can only subtract points. Approximate state climate can inform a preference but leaves a weather requirement open. Selecting a weekend in a city or outdoors never turns a campus setting into evidence of social life.

The first, second and third priorities add 50%, 25% and 10% respectively to the strongest match and the strongest difference in each ranked area. Each adjustment is rounded to whole points and keeps its sign. Other answers keep their base points. For example, a first priority of academics adds 7 points to a 14-point program match. An 8-point class-size match still earns 8. The combined score for those two answers is 29.

- **Career** counts only when ranked. Median earnings ten years after entry add 3 points from $60,000 to $74,999 or 6 from $75,000 upward. A graduation rate above 80% adds 2. Apply the priority multiplier to the sum and round once. These are campus-wide outcomes.
- **Reputation** guides research. [Publisher rankings](./COLLEGE_RANKINGS.md), research spending and legacy U.S. News fields contribute no points.
- **Saved profile preferences** can fill gaps. A preferred state or institution type adds 4 points each when the corresponding interview questions are unanswered. When cost is unanswered, a saved need for aid can add 4 points for a comparable net price below $20,000 or 2 from $20,000 to $29,999. The strongest SAT or ACT proximity adds at most 6 points once. These supporting signals receive no priority multiplier.

See [list-fit.ts](../web/src/lib/colleges/list-fit.ts) for comparisons and priority adjustments, [list-signals.ts](../web/src/lib/colleges/list-signals.ts) for supporting evidence and [similar.ts](../web/src/lib/colleges/similar.ts) for alternatives. Scores describe personal fit. Admission odds and counselor-assigned list categories are separate.
