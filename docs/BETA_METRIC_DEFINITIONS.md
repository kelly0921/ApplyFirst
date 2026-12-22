# ApplyFirst Beta Metric Definitions

ApplyFirst evaluates the beta in this order:

1. Student value.
2. Independent usability.
3. Trust and monitoring reliability.
4. Scalability and operational burden.
5. Engagement diagnostics.

Unless stated otherwise, Maintainer Mode reports a rolling 30-day window. Raw counts and denominators are primary because the beta is small. Missing answers are unknown, not negative outcomes.

The dashboard recalculates from D1 on every request and refreshes once per minute while the Beta Metrics view is visible. Product-event windows use the bounded client occurrence timestamp, falling back to the server-created timestamp. Recording a valid event also advances the workspace's last-seen timestamp.

> **Relevance is a judgment. Applying is an event. Watching is an ongoing preference.**

These dimensions are measured independently. A student may apply more than once, remain watched after a non-selection, or identify a program as useful for a future cycle. Save remains a personal bookmark rather than an alert or application state.

## Beta Intake

- `Interested`: unique normalized emails submitted through the production `applyfirst-waitlist` form. Alert setup submissions, smoke tests, and duplicate submissions are excluded.
- `Invited From Waitlist`: interested emails matching a `sent` or `active` private invite record.
- `Joined From Waitlist` counts eligible addresses that have an invited workspace.
- `Still Waiting`: interested students without a matching `sent` or `active` invitation.
- RSA invitations remain in total invitation counts. They count as waitlist conversions only when the same email also submitted the ApplyFirst waitlist.
- Matching uses one-way namespaced SHA-256 hashes. Raw recipient emails remain in the capture database and private invite registry, not the analytics database.

Intake totals and segments share a single population. Normalize and group addresses before counting. An eligible submission takes priority over later pending records. Use the latest eligible record for class year and interest and count all eligible submissions separately. Exclude internal-only addresses identified by invitation or workspace segment. The two segment breakdowns each describe the same set of addresses.

## Email & Watch Status

Count each student workspace once across devices. Student measures exclude workspaces classified as `other`. Participant Activity includes these workspaces for segment management and identifies them as internal. Both the summary and the visible participant page refresh every minute while Beta Metrics is open.

- **Joined** counts existing student workspaces across all cohorts. Campaign joins use the narrower attribution rule below.
- **Email active** requires a linked active request with a nonblank email, a consent timestamp, email or both channels selected, and no unsubscribe timestamp. Multiple qualifying requests count once per workspace. This matches the email status shown in the student workspace. Program eligibility and source readiness still determine individual sends.
- **Watching programs** counts distinct student workspaces with at least one current Watch. Each active workspace and program pair counts once toward Watch volume.
- **Watching without email** divides watchers lacking an active email subscription by all current watchers. Show the number of affected Watches alongside it. A Watch alone cannot grant consent.
- **Participant Activity** reads current bookmarks, Watches and email status from persisted state. A Focus save event is historical evidence only. Missing client events cannot establish that a student declined setup.
- **Excluded Email Records** distinguishes internal profiles from individual qualifying requests with no matching workspace. Neither contributes to student adoption.

## Invitation Outreach

Under Beta Intake, Invitation Outreach shows one campaign at a time, starting with the most recent send. This section covers the full campaign even after the 30 day window. The join rate divides attributed workspace creations by recorded sends. Each address counts separately. A student who joins after multiple campaigns counts toward the last recorded send before workspace creation.

Active email alerts count joined workspaces with a current email subscription and consent. Saves and Watches count current program selections across those workspaces. Sent counts come from the [invitation send history](INVITE_CODE_WORKFLOW.md#tracking-individual-sends). Record future manual sends there for them to appear in this report.

## Student Value

### Invited

- Type: operational cohort count.
- Numerator: privacy-safe invite-registry records with status `sent` or `active`.
- Exclusions: `not_sent`, `paused`, and `revoked` codes.
- Source: the private invite CSV synced as hashes, masked labels, status, segment, and invite date. Names, raw emails, and plaintext codes remain outside analytics.

### Invite Opened

- Type: behavioral cohort count.
- Numerator: invited hash-registry records that match a created beta workspace.
- Denominator: invited records with status `sent` or `active`.
- Opening the public landing page without using that invite code does not count.

### Opened

- Type: behavioral.
- Numerator: distinct beta workspaces with `session_started` during the window.
- Denominator: none.
- Exclusions: prototype codes without a hash-backed workspace.

### Executive overview and activation funnel

The invitation cohort contains sent and active invitation records across all campaigns. It excludes internal invitations and internal workspaces. An invitation counts once regardless of reminders. Joined means the invitation has a workspace. Separate addresses can represent the same person.

Email activation counts joined workspaces with a retained active, inactive or unsubscribed email subscription record containing an email address and recorded consent. Current email additionally requires active status and no unsubscribe timestamp. Activation can therefore remain visible after an unsubscribe. Missing historical records limit coverage. Neither measure establishes inbox delivery.

Watching counts current watchers. Reported applying counts workspaces with at least one application attempt, regardless of outcome. Both use the joined invitation cohort and can overlap. Waiting for access uses the confirmed waitlist. The setup counts can overlap and should never be summed.

The activity graph uses all noninternal student workspaces with recorded product events. Each workspace counts once per UTC day, including the current partial day. A zero indicates no events recorded. The 7, 14 and 30 day controls affect only the graph. Freshness timestamps show local browser time with the zone indicated.

### Retention, notification effectiveness and outcomes

The retention chart counts workspaces with a recorded session start from 24 hours to just before day 8, and separately from day 8 to just before day 31. Each window includes only workspaces old enough to have completed it. Both start at workspace creation and use elapsed time. The first-day filter restricts both numerator and denominator to students with a session start during their first 24 hours. Missing session history can depress these rates. The windows differ in length and population.

Notification effectiveness covers proactive email batches marked sent in the last 30 days. The ring shows the fraction of distinct recipient workspaces with an official source click linked to those sends. This includes direct source links and in-app source clicks with verified batch attribution. A click must be recorded between send time and the report cutoff. Positive feedback counts distinct recipients who selected Useful or Yes. Each format counts a recipient once, and All deduplicates across formats. A send does not establish inbox delivery. Automated link checks can generate clicks.

Student outcome bars compare distinct student counts against the largest count in the panel, with separate rows for explicit relevance feedback, relevant matches, previously unknown relevant matches and reported applications. Relevance uses evidence updated in the last 30 days. Applications use the reported application date. Rows overlap. An empty denominator displays a dash.

### Student Journey event coverage

Student Journey counts distinct student workspaces per action over 30 days. A student can browse without alerts and enable email later. These counts overlap and do not establish a sequence.

* The Watch Worker records one session per workspace and browser session ID on creation or authenticated load. Reloads reuse the ID. If tracking fails on a read, access remains available.
* The browser reports first login setup views. The server accepts one view per workspace and session. Choosing Browse without alerts is recorded with the saved onboarding choice. Closing the tab is not evidence of a choice.
* A successful subscription save records Focus. Email activation requires a transition from no qualifying subscription to active email. A previous inactive or unsubscribed email profile with consent marks a reactivation. Otherwise the event is labeled first observed. Both count toward unique workspaces with an activation. Editing active preferences does not produce another activation.
* Saves, removals, check-in changes, Watch changes, application attempts and application outcome changes are recorded in the same database transaction as the action. A stale workspace write cannot contribute a Save. An additional application has its own request ID so retrying that request preserves the original attempt.
* Browser reports for views, searches, official source clicks and successful contributions retry once on network errors, timeouts or server failures using the same event ID. Final failures use the throttled client error reporter. These observations can still be lost when students close the tab or lose connectivity.
* Coverage starts with rollout. Older missing events remain unknown. Administrative imports and repairs do not generate student actions. Current email status always comes from subscription records.

### Relevance Responses

- Type: student-reported program decision.
- Count distinct workspaces with explicit relevance feedback on evidence records updated in the window. The dashboard shows a count because prompt exposure is unknown.
- Exclusions: inferred relevance from an application attempt and missing responses.
- Interpretation: one useful decision is enough. Saving multiple programs is not required.
- The first qualifying decision timestamp is preserved so later check-in edits do not rewrite time-to-decision.

### Found Relevant Opportunity

- Type: student-reported.
- Numerator: distinct students with at least one `this_cycle` or `future_cycle` program.
- Denominator: not shown as a rate by default.
- Exclusions: missing relevance responses and relevance inferred only from an application attempt.

### New-to-Student Discovery

- Type: student-reported.
- Numerator: students and student-program pairs marked `this_cycle` or `future_cycle` where prior awareness is `no`.
- Denominator: relevant student-program pairs with prior awareness answered `yes`, `no`, or `unsure`.
- Exclusions: missing awareness answers and non-relevant programs.
- This does not prove that ApplyFirst was the only possible discovery source.

### Application Attempts

- Type: student-recorded event history.
- The ordinary `Mark Applied` action is idempotent for one workspace, program, and current named/inferred cycle. Repeated clicks, refreshes, and ordinary retries return the existing attempt instead of inflating the history.
- `Add Another Application` is the explicit path for a second attempt in the same cycle. A different defensible cycle can create a separate ordinary attempt.
- A season-and-year label is stored only when the program record identifies it. Otherwise ApplyFirst stores the application year; it never invents a season from the application date. An unspecified cycle remains valid when even the year-to-cycle mapping is ambiguous.
- Outcomes are `pending`, `accepted`, `not_selected`, `withdrew`, `did_not_complete`, or `prefer_not_to_say`.
- Report raw attempts, distinct students, distinct student-program pairs, outcome counts, and repeat-cycle student-program pairs separately.
- Multiple attempts for the same student and program are preserved. Updating an outcome does not overwrite or delete another attempt.
- Applying may infer `this_cycle` relevance only when the student has not answered the relevance question. The inferred value is stored as `inferred_applied` and excluded from explicit-relevance counts.
- A later explicit response supersedes the inferred value for current interpretation, including contradictory but valid histories such as Applied followed by Not Eligible. The historical application attempt remains intact.

### Saved, Watching, and Application History

- `Saved` is a library bookmark. Unsaving does not stop alerts or delete application history.
- `Watching` is the ongoing alert preference. It is the only student-program state used to include or exclude a workspace from future program alerts.
- `Application History` is append-only event history. Marking Applied does not unsave a program, stop watching it, or mark the program completed forever.
- A student can apply in one cycle, keep watching, and add another attempt in a later cycle.
- Relevance answers do not start or stop alerts. `not_a_fit`, `not_eligible`, and `eligibility_unclear` remain judgments, not watch commands.

### Timely External Action

- Type: derived from student report plus maintainer-verified deadline.
- Numerator: application attempts recorded on or before the verified deadline.
- Denominator: application attempts with both an applied timestamp and verified fixed deadline.
- N/A: no eligible pairs.
- Rolling programs and records without a verified deadline are excluded, not counted as failures.

### Discovery Lead Time

- Type: descriptive derived measure.
- Formula: verified deadline minus first relevant discovery time.
- Reported as median, range, and eligible observation count.
- Exclusions: rolling programs, missing/invalid deadlines, and discovery after the deadline.
- Wording: "Student discovered the opportunity X days before the verified deadline."
- Never interpret this as causal time saved.

### Historical Applied Earlier

- Type: legacy self-report.
- Historical values remain available under Product Diagnostics.
- New beta decisions use program relevance, awareness, action, timing, and optional attribution instead.
- It is not a headline metric and is not causal evidence.

## Independent Usability

### Time to First Useful Decision

- Type: derived.
- Start: beta workspace creation.
- End: first eligible activation decision.
- Reported as median, range, and count.
- N/A: no eligible decisions.

### Support Level

- Type: optional student or maintainer context.
- Values: `none`, `product_only`, `generic_reminder`, `group_support`, `one_to_one_support`.
- Reported as students and records by level.
- Missing support context is reported as `unknown`, never inferred as no help.

### Relevant-Window Return

- Type: behavioral.
- Eligible population: workspaces linked to a watch request that received a successful program alert at least 48 hours ago.
- Measures: returned after delivery, clicked that program's official source, gave alert feedback, or reported an external action after delivery.
- N/A: no eligible alert exposure or all exposure windows are still immature.
- A student with no relevant program change is not a retention failure.
- Both legacy opening alerts and proactive immediate/digest deliveries are included. A return may be a product event, alert feedback, official-source click, or recorded application attempt after delivery.

### Save, Focus & Alert Events

- Type: diagnostic.
- Numerator: distinct workspaces recording `program_saved`, `focus_saved`, and `alerts_enabled` during 30 days.
- Saving is optional. This diagnostic describes observed actions only. Use the current subscription for notification status.

### Ordinary Return

- Type: diagnostic.
- Numerator: distinct workspaces with events on at least two calendar days during 30 days.
- It is secondary to Relevant-Window Return.

## Trust and Monitoring Reliability

### Source Freshness Coverage

- Type: operational.
- Numerator: enabled warmup/active sources successfully checked and not yet past `next_check_at`.
- Denominator: all enabled warmup/active scheduled sources.
- Also report currently due sources.

### Information Accuracy

- Type: manual audit.
- Fields: opening status, deadline, eligibility, official/direct URL, freshness, and alert correctness when applicable.
- Numerator: audited fields marked correct.
- Denominator: fields actually audited.
- Missing audit fields are excluded.

### Known Opening Detection

- Type: manual known-event audit.
- Numerator: audited real openings marked detected.
- Denominator: audited real openings with a yes/no detection decision.
- Evidence URL, event date, note, and optional alert candidate are retained.
- This is sample coverage, not a claim about every opportunity on the internet.

### Incorrect Alert Reports

- Type: student feedback.
- Numerator: `inaccurate` alert-feedback events.
- Context: distinct reporting watchers and sent delivery count in the same window.
- A report is a review signal until confirmed by an audit.
- Feedback from both legacy alerts and proactive immediate/digest deliveries is included.

### Detection-to-Notification Latency

- Type: derived operational measure.
- Formula: sent delivery time minus first verified detection time.
- Reported as median/range/count, split between automatic and manually reviewed paths.
- N/A: missing detection, candidate, or sent-delivery timestamps.

### Correction Time

- Type: derived from manual correction audit.
- Formula: resolution time minus report/detection time.
- N/A: unresolved or missing timestamps.

## Scalability and Operational Burden

Report:

- enabled programs monitored;
- internal email profiles and unlinked email requests excluded from student totals;
- explicit program watches, reported separately as student-program pairs, students, and programs;
- automatic versus manual-review alert candidates;
- failed source checks requiring intervention;
- delivery failures;
- pending discovery candidates;
- approximate time spent on monitoring/review, data correction, and user support.

Operational time is a lightweight manual estimate, not precise timekeeping. The dashboard shows the seven-day total for current burden and retains a 30-day breakdown.
If no time entry exists for the period, the dashboard reports `N/A`, not `0h`.

Proactive delivery evaluations are system-wide run diagnostics. They may repeat recipients. Student send attempts include batches marked sent or failed. Pending and skipped batches are excluded. The format split counts sent messages. A sent status cannot establish inbox placement. Unsubscribes count distinct workspaces with an unsubscribe in the window, including those that later reactivated.

Use the combined feedback rows (`deliveryFormat=all`) and combined follow-up actions (`entrySource=email`) for totals. These rows count distinct workspaces across formats and entry sources. Never add these rows to their component breakdowns. Reliability feedback combines legacy and proactive student deliveries.

## Product Diagnostics

The following remain useful for diagnosing the journey but are not success claims:

- sessions and active days;
- search used, without search text;
- program views;
- saves and unsaves;
- watches;
- My Focus saved;
- alerts enabled;
- official-source clicks;
- contributions;
- alert usefulness feedback;
- waitlist demand.

Official-source clicks are not applications. Waitlist size is not student value.

## Segmentation

Metrics may be broken down by voluntarily supplied class year, role track, opportunity category, and recorded support context. Maintainers can also classify a masked workspace as `rsa_assisted`, `independent_waitlist`, `other`, or `unknown`. This tester-group label is separate from outcome-level support: being in RSA does not imply a particular decision received human help. ApplyFirst does not add sensitive demographic collection.

## Privacy

- Workspaces use hashed invite-code identity and a masked code label.
- The invitation registry stores only invite-code hashes, masked labels, send state, tester segment, and invite date. The private CSV remains the identity source of truth.
- Product events use random session IDs.
- Search text, keystrokes, mouse movement, browsing outside ApplyFirst, and generic replay are not stored.
- Program evidence accepts only server-allowlisted fields and values.
- Application attempts store program ID, timestamps, an optional short cycle label, and an allowlisted outcome. They do not accept essays, resumes, application answers, or private notes.
- Relevance, application attempts, and watch preferences are stored and reported as separate metric families.
- Product-event context rejects fields outside `view`, `source`, `status`, `resultCount`, and `queryLength`; search text is never accepted.
- Contact information remains in the separate capture/watch records.
- Maintainer summary, participant, tester-segment, audit, and operations routes require `WATCH_ADMIN_TOKEN`.
