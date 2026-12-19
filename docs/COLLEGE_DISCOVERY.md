# Student college discovery

Students open **Find similar colleges** on a research profile or **Similar colleges** on an Explore card. **Compare both** opens the starting college and its alternative in that order. It leaves the student's separate comparison tray intact. The return link preserves the open panel, original results page and filters. Deeper links are deliberately bounded by the return URL allowlist.

## Reading Explore cards

Cards show up to four highlights. The strongest direct comparisons come first, followed by supporting evidence such as past bachelor’s degrees. Known conflicts stay visible in search and exclude schools from recommendations. A single expandable count lists unresolved requirements, including those on similar colleges. The full college profile keeps the remaining questions under **How it fits**. A college’s admission rate provides no evidence of its academic workload.

Students and counselors see one reminder per page for an active written deal-breaker. Only a yes/no flag leaves the interview for this reminder. Written answers never filter colleges, count as unresolved requirements or trigger student recommendations by themselves.

## List balance guidance

On **My College List → On my list**, only active, counselor-assigned categories count. The chart keeps all five labels. For guidance, Reach includes Far Reach and Likely includes Safety. An unknown category stays visible as Unclassified and prompts a counselor review. Saved schools, requests and removed entries never fill a gap.

Guidance uses the existing balance rules. With at least three classified schools, it flags a missing Likely or Target group or a Reach share above 60%. When the list leans toward reaches, the smaller of the other two groups takes priority. A tie favors exploring broader admission options. The list page never loads the catalog for guidance.

After Stage 1, the link opens **Explore** with published schoolwide admit rates above 60% for the Likely gap or from 25% through 60% for the Target gap. These are research filters. Only the counselor assigns categories and approves additions. No personal admission forecast is shown.

Explore ranks up to 12 new schools in the selected range using the usual fit rules. Each needs a matching Stage 1 choice or a historical degree related to a field the student selected. A test score or graduation rate alone is insufficient. The same exclusions as similar colleges apply, and unresolved requirements stay visible on the cards. Opening a profile or comparison preserves the selected range on return. Regular search and recommendations remain available separately.

## List research summary

**My College List** is where a student manages the pool of colleges they are exploring and researching. The step-by-step work of applying (deadlines, checklists, next steps, writing) is tracked on **Applications**, so the Cards layout does not repeat it.

**On my list** opens with four cards built from the same student-facing rows as the Planning view (`buildCollegePlan`, summarized by `summarizeCollegePlan` in `web/src/lib/colleges/plan.ts`): colleges on the list (with how many are still being researched), how many the student has rated for interest, how many have open questions, and how many have an application. The interest and questions cards open the Planning view, where both are edited. The Planning view (sortable rows with interest, round, deadline, application and writing progress) lives on the student **Applications** page at `/student-applications?view=plan`; the old `/student-colleges?tab=list&view=plan` address redirects there. The last card is the handoff to **Applications**.

In the Cards layout, each college shows the student's private interest rating and open questions (`CollegeCardResearch`), with a link to rate or edit them in the Planning view. A college with a linked application adds one link to it on Applications, labeled with its stage. Nothing else about the application appears on the card.

## How alternatives are chosen

Ordinary profiles read one catalog record. Comparisons read two to four. Only opening the similar panel loads a full, paginated catalog for that profile. Selection runs on the server. The browser receives the displayed results, never the whole catalog or a list of raw interview answers.

Before Stage 1 is complete, the panel compares campus facts without personal fit. After completion, it uses the same current student answers as Explore. It omits the starting college, unsynced schools, saved and listed schools (including removed ones), prior counselor requests when available, schools the student already named or ruled out, and known conflicts with requirements. A search for a field carries through if the starting college has matching degree records. Other search filters stay on the return link so students can explore different settings. Unknown requirements remain visible.

Each alternative needs at least two shared features and a clear difference. The differences are at least $1,000 less in reported average annual net price, a different known campus setting, or an overall admit rate at least five percentage points higher. For the price comparison, a public college must be in the student's known home state or, if unknown, the starting college's state. Average net prices cannot estimate an individual family's aid. Admit rates describe the whole school.

The following weights are product choices. They are intended to give students useful leads and have no interpretation as probabilities.

| Shared feature | Weight |
| --- | --- |
| Historical evidence for the searched field or the same interview field | 4 |
| Otherwise, at least five shared degree fields covering at least 40% of the union | 3 |
| Smaller enrollment at least 70% of larger enrollment | 3 |
| Same state or, failing that, same region | 2 or 1 |
| Same campus setting | 2 |
| Same institution type | 2 |
| Graduation rates within five or ten percentage points | 4 or 2 |
| Admit rates less than five percentage points apart | 2 |

A campus needs five similarity points before the interview can affect its position. The personal adjustment is one eighth of the fit score, limited to four points in either direction. Fewer unresolved requirements come first. The selector looks for different contrasts within three points of the third-best peer, without introducing more unresolved requirements to fill a category. When evidence is sparse it can return fewer than three schools.

## How personal fit works

Students and counselors use the same Stage 1 scoring rules for the current interview. A student's top priorities give extra weight to the related answers. The strongest SAT or ACT proximity contributes at most six points once. Reputation only contributes when it is a top-three priority. A related historical degree group can add four to six points once, using structured field choices only. A past degree cannot confirm current availability or direct admission. A missing degree record is neutral. Older interview scoring, reach/target/likely categories and counselor list approvals are unchanged.

The selection logic is in `web/src/lib/colleges/similar.ts`. Interview weights and catalog evidence are in `list-fit.ts` and `list-signals.ts`. The historical data comes from the same IPEDS snapshot as the student profile. No migration, new API, external request or background job is needed.
