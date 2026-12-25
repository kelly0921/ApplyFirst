# ApplyFirst Beta Metrics audit

Reviewed commit `5a3ddbb` against production Watch and Capture D1 on December 22, 2026, around 06:55 UTC. This is a snapshot. The queries ran separately, so future results can change. The review covered dashboard code and database calculations. No authenticated browser session was used.

**Fix participant email status first.** Five of 18 student workspace rows disagree with the subscription record. A maintainer could follow up with a student whose email is already active or assume a student is covered when they have no active email subscription.

## Measurement rules

Use a workspace as the unit of student activity. Exclude the internal segment called `other`. A person can have multiple workspaces, so describe counts as workspaces and avoid identifying people from shared names. Count invitations by address within a campaign. Report one selection per workspace and program, one attempt per recorded application, and one sent email per message. Keep the number of participating workspaces alongside every volume measure.

Display the time basis with each metric. The dashboard currently combines current state, all recorded history, rolling 30 days and campaign results. Use UTC for comparisons. Show unknown or unavailable when evidence is absent. A current preference cannot reconstruct when it first changed.

## Reconciled baseline

| Population | Observed | Interpretation |
| --- | ---: | --- |
| Live student invites | 53 | 41 independent and 12 RSA, each with a distinct recipient hash |
| Workspaces created | 18 of 53 (34.0%) | Cumulative access, including older invitations |
| Active email | 6 of 18 (33.3%) | Current linked subscription, consent, email channel and no unsubscribe |
| Saved at least one program | 6 of 18 | 79 bookmarks, including 56 in one workspace |
| Watching at least one program | 6 of 18 | 37 active selections. The saver and watcher groups can overlap |
| Watching without active email | 3 of 6 watchers | 7 selections across those 3 workspaces |
| Product activity in 30 days | 5 workspaces | 4 workspaces generated 96 program views, 3 generated 47 official source clicks, 2 recorded applications |
| Application outcomes in 30 days | 4 attempts by 2 workspaces | 4 distinct workspace and program combinations, all pending |

### December 21 outreach

| Group | Sent | Joined | Email active | Savers / saves | Watchers / Watches |
| --- | ---: | ---: | ---: | ---: | ---: |
| Invitation | 12 | 3 | 2 | 1 / 5 | 0 / 0 |
| Standard reminder | 25 | 1 | 1 | 1 / 56 | 1 / 21 |
| RSA reminder | 2 | 0 | 0 | 0 / 0 | 0 / 0 |
| Total | 39 | 4 | 3 | 2 / 61 | 1 / 21 |

The recorded send and join totals reconcile. The campaign join rate is 4/39 (10.3%). Current email adoption among those who joined is 3/4 (75%). The two reminder groups are repeat contacts. Adding the 39 sends to the 53 invitations would double count. A join is credited to the latest recorded send before workspace creation. The data cannot establish whether someone read the message, used the code instead of the link, or joined because of the email. Future manual sends still require recording. Compare campaigns at equal ages and keep the small denominators visible.

## Findings and priorities

### 1. Correct current status before using the dashboard for outreach

* **Participant Activity is wrong for five workspaces.** The Worker function `getBetaParticipantActivity` treats any historical `alerts_enabled` event as current status. Four active subscriptions have no such event and one workspace with an event has no qualifying subscription. The same issue affects Focus, with four active workspaces missing a recorded Focus save. Use the subscription predicate in `beta_invitation_outcomes` and `getProgramWatches` consistently. Show the last recorded setup action separately. Active email cannot guarantee that a specific program will qualify or that an inbox received an alert.
* **Operations has a broader population.** `getOperationsMetrics` reports 10 active profiles, including three internal profiles and one unlinked record. It counts 40 Watch selections across seven workspaces including three internal selections. Student metrics show 6 active email workspaces and 37 selections across 6 watchers. Keep operational totals explicitly labeled and use the same student filter for comparisons. Report unlinked profiles separately.
* **Setup Completed requires a bookmark.** `getBetaAnalyticsSummary` requires a Save, Focus save and activation event in any order in 30 days. Only one workspace met this rule. Saving is optional. Track setup viewed, activation succeeded, browse without alerts selected, and incomplete setup independently. Record first activation atomically with the subscription, deduplicate retries, preserve reactivations separately and honor opt outs. Never infer consent from a Watch.

### 2. Separate adoption, activity and tracking coverage

* Two current savers lack any save event and one watcher lacks any Watch start event. Only two of four campaign joins have any recorded product event. The current campaign has three active subscriptions and one recorded activation event. The database confirms the discrepancies but cannot establish whether the cause was missing instrumentation, imported state, blocked requests or another path.
* `sendProductEvent` in `src/main.jsx` silently ignores request failures. Use server receipts for persisted actions. Track client event failures in aggregate, with bounded retries using the original event ID. Keep this separate from the student interaction. Compare receipts and event coverage by release and sign-in path. Avoid backdating synthetic events.
* `getProactiveDeliveryMetrics` counts request IDs. The React panel sums distinct counts across formats and entry sources, so one student can count twice. Deduplicate by workspace across the combined set. Current sent proactive batches have 6 request IDs and 6 workspaces, so request churn is a risk rather than a demonstrated overcount here. The send denominator currently includes skipped rows. Use provider attempts for send success, list skips separately and reserve inbox delivery for provider evidence.
* Intake totals count 50 eligible submissions across 46 normalized addresses, plus four pending addresses. The intake pipeline separately excludes internal invite hashes while `getCaptureWaitlistTotals` does not. A pending repeat submission can also overlap with a confirmed address. No pending overlap was found in this snapshot. Use the same deduplicated population for the headline and diagnostics.

### 3. Measure retention with comparable observation periods

* Ordinary Return is zero for the rolling 30 days. It counts workspaces with events on two UTC dates. It can count a short visit spanning midnight and misses later sessions with no events. It cannot answer how many students came back after joining.
* For a cohort check, wait until each workspace has had all 8 or 31 days of observation. Count a recorded session start at least 24 hours and less than 8 days after creation, then separately at least 8 and less than 31 days after creation. The older cohorts had **6/14** and **3/13** observed returns. Only **7/14** and **7/13** had a session event within the first 24 hours. Among those with that baseline, the counts were **4/7** and **2/7**. These are coverage diagnostics, not reliable estimates of unobserved visits. The new campaign is too young for either measure.
* `getIndependentUsabilityMetrics` and `calculateRelevantWindowReturn` require a delivery at least 48 hours old, then allow any later event. A session many days later can qualify. The current result was 1 of 3 workspaces across 19 mature program items. Applying a strict 48 hour limit to the same records also yielded 1 of 3. Label the existing measure as any later activity or add an explicit end time. Separate workspace visits, email feedback, same-program clicks and applications. A digest can contain several items. Count emails separately.

### 4. Protect student outcome definitions

* `Eligible Activated` divides explicit respondents with a decision timestamp by explicit respondents. Most valid answers write both together. The current 1/1 measures little about adoption. Report workspace participation among viewers who were shown the question, then show the relevance breakdown for respondents. Until prompt exposure is captured, show the raw response count. There was one explicit relevant response and one new discovery from one answered pair.
* `getIndependentUsabilityMetrics` includes inferred evidence in First Useful Decision. Three workspaces enter the timing calculation, two solely through application inference. The query also filters dates before taking the minimum. Store the first explicit timestamp independently, take the lifetime minimum first, then filter the cohort. A later explicit answer can currently inherit an earlier inferred timestamp. Use relevance-specific times consistently across Student Value and Program Lifecycle.
* `calculateTimingEvidence` collapses application attempts to the earliest per workspace and program. The documented measure counts individual attempts. The deadline query selects the latest audit for the program without matching the application cycle. Match the verified cycle and count each attempt once. None of the four recent attempts had a verified deadline. Timeliness is unavailable. Keep pending outcomes separate from rejections and successful outcomes.

## Regression checks before release

1. Activate without saving, suppress the client event, update preferences, unsubscribe, reactivate and sign in on a second device. Participant status and aggregate counts must agree after every transition. A second session must never add a student.
2. Save twice, unsave, Watch, stop watching, and repeat across two programs. Verify current counts, historical actions and unique workspaces separately. Exclude internal workspaces and test a missing workspace link.
3. Send two formats to the same workspace, with one skipped batch and one later request ID. Verify one unique recipient. Test responses immediately before and after the 48 hour cutoff, multiple items in one digest, midnight and incomplete observation periods.
4. Apply before rating, then answer explicitly. Edit support context outside the relevance window. Submit attempts in two cycles with different deadlines. Verify time, source, denominator and missing deadline handling.

## Reproduction

Run each SELECT in [the aggregate audit queries](../scripts/audit-beta-metrics.sql) against Watch D1. These cover current engagement, campaign outcomes, session cohorts and explicit versus inferred evidence. Supplementary checks used the Worker queries for timing, delivery and participant activity, and aggregate Capture counts. The snapshot contains no raw email addresses, codes or identifiers.

The analytics, student lifecycle, notification and frontend workspace suites passed. Existing tests cover important behaviors but do not establish production tracking completeness. No live data or application behavior was changed.

## Step 1 verification before deployment

The findings above describe the original release. On December 22 around 07:10 UTC the revised summary and participant queries ran against production through read-only D1 requests. The independent aggregate checks agreed on 18 student workspaces, 6 active email subscriptions, 6 watchers, 37 Watches and 3 watchers with 7 Watches lacking active email. Participant bookmarks totaled 79. Three internal profiles and one unlinked email request were excluded. Of 53 invited addresses across all cohorts, 18 had joined.

Capture and Watch reconciliation produced 44 eligible submissions from 42 unique waitlist addresses, 4 pending addresses, 42 invited from the waitlist, 9 joined from the waitlist and none waiting for a first invitation. Both segment breakdowns summed to 42. The December 21 campaign remained at 39 sends, 4 joins and 3 active email subscriptions.

The past 30 days had 17 sent proactive messages across 6 workspaces, including 5 immediate messages and 12 digests. Nine source clicks came from one workspace across both formats. Historical event coverage, retention windows and first-decision timing remain separate follow-up work.
