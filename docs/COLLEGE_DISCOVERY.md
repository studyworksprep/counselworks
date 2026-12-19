# Student college discovery

Students open **Find similar colleges** on a research profile or **Similar colleges** on an Explore card. **Compare both** opens the starting college and its alternative in that order. It leaves the student's separate comparison tray intact. The return link preserves the open panel, original results page and filters. Deeper links are deliberately bounded by the return URL allowlist.

## Reading Explore cards

Cards show up to four highlights. The strongest direct comparisons come first, followed by supporting evidence such as past bachelor’s degrees. Known conflicts stay visible in search and exclude schools from recommendations. A single expandable count lists unresolved requirements, including those on similar colleges. The full college profile keeps the remaining questions under **How it fits**. A college’s admission rate provides no evidence of its academic workload.

Students and counselors see one reminder per page for an active written deal-breaker. Only a yes/no flag leaves the interview for this reminder. Written answers never filter colleges, count as unresolved requirements or trigger student recommendations by themselves.

## Programs and setting

Explore, the college profile and comparisons show bachelor’s programs reported to IPEDS for 2024–25. Search accepts aliases and related subjects and shows the college’s actual program title. Matching applies narrower rules to the student’s structured choices. A program code can confirm the field for the reporting year. Direct admission, availability for a future entering class, class size and workload remain independent questions.

In `ipeds-programs.ts`, a specific preference such as computer science uses 11.0701. General computing (11.0101) remains a lead. The nursing choice requires a registered nursing program (51.3801). Broader choices can match multiple disciplines, such as psychology or neuroscience. Preparatory and adjacent programs such as pre-engineering or art history stay searchable. They cannot satisfy an engineering or studio art requirement. Custom text never supplies a program match.

Each field selection earns its share of a single weighted interview question. Three fields with two matches earn two thirds of the question weight, rounded once. The remaining choice stays open. When no field matches directly, a related historical degree group can add a smaller lead worth four points multiplied by the academic priority factor and divided by the number of selections. No record carries zero points and never excludes a college.

Campus setting uses 12 NCES locale codes. A large city has at least 250,000 residents, a midsize city has 100,000 to 249,999 and a small city has fewer than 100,000. The interview groups small and midsize together. Search supports each size separately and preserves general city searches. A generic city record cannot settle a specific size. Conflicting federal records stay open. A town classification does not establish the role of the college in local life.

See [the IPEDS refresh guide](IPEDS_REFRESH.md) for the annual update, validation and source data.

## List balance guidance

On **My College List → On my list**, only active, counselor-assigned categories count. The chart keeps all five labels. For guidance, Reach includes Far Reach and Likely includes Safety. An unknown category stays visible as Unclassified and prompts a counselor review. Saved schools, requests and removed entries never fill a gap.

Guidance uses the existing balance rules. With at least three classified schools, it flags a missing Likely or Target group or a Reach share above 60%. When the list leans toward reaches, the smaller of the other two groups takes priority. A tie favors exploring broader admission options. The list page never loads the catalog for guidance.

After Stage 1, the link opens **Explore** with published schoolwide admit rates above 60% for the Likely gap or from 25% through 60% for the Target gap. These are research filters. Only the counselor assigns categories and approves additions. No personal admission forecast is shown.

Explore ranks up to 12 new schools in the selected range using the usual fit rules. Each needs a matching Stage 1 choice or a historical degree related to a field the student selected. A test score or graduation rate alone is insufficient. The same exclusions as similar colleges apply, and unresolved requirements stay visible on the cards. Opening a profile or comparison preserves the selected range on return. Regular search and recommendations remain available separately.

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
