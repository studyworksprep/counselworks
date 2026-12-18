# Student college discovery

Students open **Find similar colleges** on a research profile or **Similar colleges** on an Explore card. **Compare both** opens the starting college and its alternative in that order. It leaves the student's separate comparison tray intact. The return link preserves the open panel, original results page and filters. Deeper links are deliberately bounded by the return URL allowlist.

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
