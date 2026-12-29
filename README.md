# ApplyFirst

A notification-first private beta for selective early-career programs. Students set their class year and career interests once; ApplyFirst monitors official sources and emails them when a relevant application is verified open or approaching its deadline.

For the reusable product narrative, portfolio angle, scope decisions, and future roadmap, see [PROJECT_BRIEF.md](./PROJECT_BRIEF.md).

## Logo

![ApplyFirst logo lockup](./docs/assets/logo/applyfirst-lockup.svg)

The mark uses a softened Sharp A with a restrained underline, matching the product tone: mature, career-focused, and early-moving without feeling like a generic job board.

## Screenshots

![ApplyFirst landing page](./docs/assets/screenshots/applyfirst-landing-desktop.png)

![ApplyFirst programs dashboard](./docs/assets/screenshots/applyfirst-programs-desktop.png)

![ApplyFirst program status examples](./docs/assets/screenshots/applyfirst-program-status-mix-desktop.png)

![ApplyFirst preferences setup](./docs/assets/screenshots/applyfirst-preferences-desktop.png)

![ApplyFirst contribution flow](./docs/assets/screenshots/applyfirst-contribute-desktop.png)

## Product Direction

ApplyFirst is part of the broader Opportunity Systems product exploration. This app is separate from Kelly's portfolio, so the portfolio can show a case study and screenshots while this app becomes the actual user-facing resource.

ApplyFirst combines two connected layers:

- **Student Opportunity Library**: the supporting reference layer for inspecting the programs behind each alert.
- **Opportunity Signal Tracker**: the product layer for tracking official-page changes, old vs new URLs, application season patterns, sponsor announcements, confidence scores, and human/community verification.

Focus and alerts are the front door. The library supports trust and optional browsing. The tracker is the moat. The current app uses student Focus preferences and a Cloudflare D1 source-check worker to send beta alerts only from high-confidence official-source signals.

The product belief: ApplyFirst should help students apply earlier and discover what kinds of companies, cultures, mentors, products, and industries fit them. Early-career programs are not only resume builders; they are exposure, confidence, network, and career-agency builders.

The first version focuses on:

- Class-year fit for freshmen, sophomores, and all class years.
- Role-track fit for software engineering, product management, design, quant / finance, and Access & Prep programs.
- A default Core Programs view for discovery programs, fellowships, startup/VC fellowships, winternships, distinctive full-time alternatives, and a small set of structured career-launch prep programs.
- An All Records view that preserves useful adjacent scholarships, conference funding, communities, and historical/reference records without making them the primary product promise.
- Recommendation, application status, and confirmation labels.
- Maintainer-only source review and confidence labels.
- Clear eligibility, timing, program context, and official-source links so students can decide what to pursue.
- A future path toward an Opportunity Signal Tracker.

This version is a private-beta public prototype with a landing page, Turnstile-protected waitlist and student update capture, an invite-code gate, beta alert setup, and the full app behind the gate. The app can show the product direction, curated seed set, student My Focus setup, alert readiness model, student submission flow, and a Cloudflare Worker path for checking official source pages, sending high-confidence opening alerts, and holding uncertain changes for review. First-party beta metrics measure discovery, activation, return use, alert usefulness, and whether students report finding a relevant program or applying earlier.

Recommendation is computed from the Phase 1 rules: underclassmen-fit programs in high-leverage opportunity types become Recommended; relevant programs can also be Recommended when they are useful enough to review, save, or prepare for early; Scholarship / Funding, Conference / Travel Funding, and Community / Prep Program records are treated as Foundation opportunities. Student actions stay separate from these labels: users save programs they care about, while ApplyFirst monitors confirmed sources for future opening signals. Duplicate appearances across older curated lists are useful for verification, but they are not treated as proof that a program is better.

Prototype invite codes for local testing:

- `APPLYFIRST`
- `APPLYFIRST2026`
- `EARLYACCESS`

These generic codes are for local prototype access only. For private beta testers, use unique workspace-style codes such as `AF-KELLY-8X2Q`. A workspace code unlocks the app and, when `VITE_WATCH_ENDPOINT` is configured, restores that student's saved programs, independent watch preferences, application-attempt history, My Focus preferences, alert setup receipt, waitlist context, and onboarding progress from the watch Worker/D1 backend. This is a lightweight beta identity layer, not secure auth; anyone with the code can restore that beta workspace. Keep full plaintext beta codes in a private registry outside Git; see [Invite Code Workflow](./docs/INVITE_CODE_WORKFLOW.md).

After unlocking the prototype, use the `About` button in the app header to clear the local access flag and return to the public landing page.

The waitlist/contact form saves locally by default. Set `VITE_WAITLIST_ENDPOINT` to the deployed ApplyFirst capture Worker `/waitlist` route to submit waitlist and My Focus contact requests externally; if the endpoint fails, the prototype falls back to local browser storage. Set `VITE_ALERT_ENDPOINT` to capture beta email alert opt-ins, or leave it blank to use the waitlist endpoint. Set `VITE_WATCH_ENDPOINT` to a deployed ApplyFirst watch Worker `/watch` route to save beta watch requests for source monitoring. Student program submissions and feedback save locally by default. Set `VITE_CONTRIBUTION_ENDPOINT` to the capture Worker `/contribution` route. Remote capture also requires `VITE_TURNSTILE_SITE_KEY`; the Worker validates every token's action and frontend hostname before writing to D1. Copy `.env.example` to `.env.local` for local endpoint testing.

Text alerts are implemented in the watch Worker but hidden from students by default. Keep `VITE_TEXT_ALERTS_ENABLED=false` until Twilio is configured and smoke-tested; then set it to `true` in Cloudflare Pages to make the Text option selectable.

Private beta testing should ask students to join the waitlist, unlock the app with an invite code, save one program, submit one program ApplyFirst should watch, and report one stale or confusing record. Until real accounts and moderation exist, submitted programs and feedback should be treated as review candidates rather than public library records.

Beta-readiness references:

- [Data capture setup](./docs/DATA_CAPTURE_SETUP.md)
- [Beta testing plan](./docs/BETA_TESTING_PLAN.md)
- [Seed data review checklist](./docs/SEED_DATA_REVIEW.md)
- [Beta seed review results](./docs/BETA_SEED_REVIEW_RESULTS.md)
- [Verified seed schedule audit](./docs/VERIFIED_SEED_SCHEDULE_AUDIT.md)
- [Deployment checklist](./docs/DEPLOYMENT_CHECKLIST.md)

## Source Strategy

Phase 1 treats curated student repos as discovery inputs, not final truth. The app should save users from checking the same programs across multiple lists by normalizing them into one tracker.

- Primary sources: LuisaE/opportunities and zapplyjobs/underclassmen-internships because they focus on underclassmen-friendly programs, exploratory programs, fellowships, sponsor-backed scholarships, and prep resources.
- Secondary source: SimplifyJobs/Summer2026-Internships because it is stronger as a live role-posting feed than as a curated early-program list.
- Role-specific sources: PM and quant repos are useful, but they should be filterable tracks instead of the default experience for every user.
- Duplicate signal: if the same program appears across multiple trusted lists, prioritize it for official-source verification and richer tracker notes, not automatic recommendation.

## Agent setup

Claude and Codex share [AGENTS.md](AGENTS.md). See [cloud setup and checks](docs/ai/cloud-setup.md) for the reproducible environment, isolated browser/documentation tools and offline research-intake preview.

## Local Development

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
```

## Local Monitoring Demo

```bash
npm run monitor:demo
```

This runs the first local monitoring pipeline against seeded official-page samples in `data/monitoring-sources.json`. It compares previous text to current text, classifies the source signal, and prints maintainer review decisions such as Alert Candidate, Deadline Candidate, Prep Watch, Monitor Only, or Manual Review.

To rehearse repeated source checks with local snapshot state:

```bash
npm run monitor:persist
```

This writes a gitignored `.applyfirst-monitoring-state.json` file so the next run compares against the last saved normalized text instead of the seed baseline. Persisted reports distinguish new alert candidates from current alert-like signals that have already been seen.

To print only maintainer action items:

```bash
npm run monitor:review
```

This turns changed alert candidates and manual-review checks into a small queue with priority, reason, URL, and next step.

Use `npm run monitor:review:write` to create a gitignored `data/monitoring-review.generated.json` file for local review tooling or a future maintainer console.

To export backend-ready seed data:

```bash
npm run monitor:seed
```

This combines the current curated program records with official source watch rows. Use `npm run monitor:seed:write` to create a gitignored `data/monitoring-seed.generated.json` file for local inspection or future import tooling.

To generate Supabase insert/upsert SQL:

```bash
npm run monitor:seed:sql
```

Use `npm run monitor:seed:sql:write` to create a gitignored `supabase/seed.generated.sql` file.

For the backend/data model plan, see [docs/MONITORING_ARCHITECTURE.md](./docs/MONITORING_ARCHITECTURE.md).

For the draft Supabase schema and future import plan, see [docs/SUPABASE_SETUP.md](./docs/SUPABASE_SETUP.md).

To smoke-test beta capture endpoints after setting `VITE_WAITLIST_ENDPOINT` and `VITE_CONTRIBUTION_ENDPOINT`, plus optional `VITE_WATCH_ENDPOINT`:

```bash
npm run capture:smoke
```

## Cloudflare Capture Worker

Public waitlist signups require first name, last name, email, class year, and one primary interest. Class year and interest use product-aligned choices so intake analytics and My Focus prefills do not depend on free-text spelling. School, the program note, and referral attribution remain optional. Friend/classmate and Other referrals reveal one optional follow-up field. Historical rows remain valid without inferred names or referral data.

New public waitlist signups use double opt-in. The capture Worker stores only a SHA-256 confirmation-token hash, sends a 48-hour confirmation link, and notifies the owner only after the address is confirmed. Unconfirmed rows are excluded from waitlist demand, segmentation, and invitation-pipeline metrics. Historical rows remain eligible through `email_confirmation_required = 0`.

The public `?view=privacy` page explains the beta's data use, Cloudflare processing, email choices, retention approach, and correction/deletion contact. Keep its wording aligned with actual product behavior whenever collection or delivery changes.

For capture-form changes, apply pending D1 migrations before deploying the capture Worker. Deploy the frontend before a Worker version that enforces newly required public fields, so the previous frontend is never rejected during rollout. Alert-setup captures may continue to omit student names because they are not public waitlist requests.

The waitlist and Suggest Updates capture slice lives in `workers/applyfirst-capture-worker.js` and uses the existing `applyfirst_beta` D1 database.

Apply the capture schema:

```bash
npm run capture:d1:migrate
```

Configure owner notification secrets:

```bash
npx wrangler secret put OWNER_NOTIFY_EMAIL --config wrangler.capture.toml
npx wrangler secret put CAPTURE_FROM_EMAIL --config wrangler.capture.toml
npx wrangler secret put CAPTURE_REPLY_TO --config wrangler.capture.toml
npx wrangler secret put TURNSTILE_SECRET --config wrangler.capture.toml
```

Deploy the Worker:

```bash
npm run capture:worker:deploy
```

Use these Cloudflare Pages environment variables:

```text
VITE_WAITLIST_ENDPOINT=https://applyfirst-capture.kellychenmeiyi.workers.dev/waitlist
VITE_CONTRIBUTION_ENDPOINT=https://applyfirst-capture.kellychenmeiyi.workers.dev/contribution
VITE_TURNSTILE_SITE_KEY=YOUR_PUBLIC_SITE_KEY
```

After a public waitlist submission, confirm the address from the student email. The browser returns to `?waitlist=confirmed#waitlist`, the row receives `email_confirmed_at`, and the owner notification is sent once. If the owner email fails, the confirmed request remains stored in D1 and the failure is logged without exposing the student email or confirmation token.

## Cloudflare Watch Worker

The beta watching slice lives in a separate Worker so the static site deployment stays simple.

1. Create a Cloudflare D1 database named `applyfirst-watch`.
2. Confirm the D1 `database_id` in `wrangler.watch.toml`.
3. Apply the schema:

```bash
npm run watch:d1:migrate
```

This applies the versioned watch migrations, including beta workspace storage, first-party product events, alert engagement feedback, privacy-safe invite counts, explicit relevance, append-only application attempts, application outcomes, and independent program watch state. The watch Worker also binds the existing `applyfirst_beta` database as `CAPTURE_DB` so the admin-only beta summary can report waitlist totals without copying that data.

4. Sync official source seed rows from `src/opportunities.js`:

```bash
npm run watch:seed:d1:sync
```

This regenerates `cloudflare/seeds/watch-seed.generated.sql` from the app data, then applies the statements through Wrangler's D1 command API. The seed intentionally lives outside the D1 migrations directory. Use the sync command instead of importing the generated seed with `--file`; the seed is code-derived and should not be hand-patched in D1 except for emergency recovery.

5. Onboard an email sending domain in Cloudflare Email Service:

```bash
npx wrangler email sending enable yourdomain.com
```

Cloudflare Email Sending requires the sending domain to use Cloudflare DNS. The email binding is configured in `wrangler.watch.toml` as `EMAIL`.

6. Add Worker secrets/vars for admin actions and delivery:

```bash
npx wrangler secret put WATCH_ADMIN_TOKEN --config wrangler.watch.toml
npx wrangler secret put ALERT_FROM_EMAIL --config wrangler.watch.toml
```

Use a sender such as `alerts@yourdomain.com` for `ALERT_FROM_EMAIL`. Optional Worker variables/secrets:

- `ALERT_FROM_NAME=ApplyFirst`
- `ALERT_REPLY_TO=hello@yourdomain.com`
- `PUBLIC_APP_URL=https://applyfirst-careers.pages.dev`
- `WATCH_WORKER_PUBLIC_URL=https://applyfirst-watch.YOUR-SUBDOMAIN.workers.dev`
- `SMS_PROVIDER=twilio` to make Twilio the intended SMS provider
- `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and either `TWILIO_MESSAGING_SERVICE_SID` or `TWILIO_FROM_PHONE` to send text alerts
- `SMS_WEBHOOK_URL` as an optional custom SMS provider webhook fallback
- `SMS_WEBHOOK_TOKEN` if the custom webhook needs a bearer token
- `WATCH_RUN_LIMIT=25` to cap each scheduled run
- `AUTO_SEND_WATCHED_OPEN_ALERTS=true` to send high-confidence opening transitions automatically by the student's selected contact method
- `AUTO_ALERT_EXISTING_OPEN_ON_WATCH=false` because a new alert setup receives one consolidated Focus-match digest instead of separate already-open emails
- `PROACTIVE_ONBOARDING_START_AT`, `PROACTIVE_ONBOARDING_MAX_ITEMS=25`, `PROACTIVE_DEADLINE_REMINDER_DAYS=7`, and `PROACTIVE_IMMEDIATE_DAILY_CAP=2` to control first-run matching, one-time deadline reminders, and burst safety
- `DISCOVERY_SEARCH_PROVIDER=brave` or `tavily` for current-cycle URL discovery search
- `DISCOVERY_SEARCH_COUNTRY=US` for search localization
- `DISCOVERY_SEARCH_LIMIT=5`, `DISCOVERY_SEARCH_QUERIES_PER_PROGRAM=3`, and `DISCOVERY_SEARCH_RESULTS_PER_QUERY=5` to cap discovery search cost and noise

Optional search-provider secrets:

```bash
npx wrangler secret put BRAVE_SEARCH_API_KEY --config wrangler.watch.toml
# or
npx wrangler secret put TAVILY_API_KEY --config wrangler.watch.toml
```

Use one provider key at a time. The Worker also accepts `DISCOVERY_SEARCH_API_KEY` as a generic fallback secret.

Optional SMS setup:

```bash
npx wrangler secret put TWILIO_ACCOUNT_SID --config wrangler.watch.toml
npx wrangler secret put TWILIO_AUTH_TOKEN --config wrangler.watch.toml
npx wrangler secret put TWILIO_MESSAGING_SERVICE_SID --config wrangler.watch.toml
# or, if not using a Messaging Service:
npx wrangler secret put TWILIO_FROM_PHONE --config wrangler.watch.toml
```

Text alerts are sent only for watch requests where the student chooses `Text` and provides a phone number. The Worker records SMS delivery attempts in `alert_deliveries` with channel `phone`.

After Twilio is configured and tested, add `VITE_TEXT_ALERTS_ENABLED=true` to the ApplyFirst Pages environment variables and redeploy the site. Until then, the My Focus page marks Text as unavailable so students do not expect SMS delivery.

7. Deploy the watch Worker:

```bash
npm run watch:worker:deploy
```

8. Add the deployed `/watch` URL to Cloudflare Pages as `VITE_WATCH_ENDPOINT`, for example:

```text
https://applyfirst-watch.YOUR-SUBDOMAIN.workers.dev/watch
```

The Worker stores beta watch requests, checks only sources that are due, saves page snapshots/source checks, tracks each program's latest alert state, automatically emails or texts watched students when a high-confidence official opening appears, and keeps ambiguous source changes in `pending_review`. Source schedules use cycle frequency, expected opening months, active lead time, dormant cadence, active cadence, and source volatility so ApplyFirst can start checking more often before an expected application season instead of polling every record forever.

The same Worker accepts allowlisted beta product events at `/analytics/events`, stores structured relevance at `/analytics/program-evidence`, keeps repeat application attempts at `/analytics/application-attempts`, stores explicit watch preferences at `/analytics/program-watches`, records one-tap alert feedback at `/watch/engagement`, and exposes an admin-only 30-day summary at `/analytics/summary`. Admin-only audit and operations routes capture known-opening checks, accuracy samples, corrections, and lightweight human-time estimates. The admin-only `/analytics/invitations/sync` route accepts hash-only records generated from the ignored private invite registry, giving the review board accurate invited/opened counts without storing names, emails, or plaintext codes. Maintainer Mode prioritizes Student Value, Independent Usability, Trust/Reliability, and Operational Burden above engagement diagnostics. The participant endpoint remains paginated and masked. ApplyFirst does not store plaintext invite codes, student identities, student search text, resumes, application answers, or private application notes in product analytics. Exact definitions live in [Beta metric definitions](./docs/BETA_METRIC_DEFINITIONS.md).

Before deployment, run the analytics contract test:

```bash
npm run watch:analytics:test
npm run watch:invites:sync:dry
```

The first audited seed set and its schedule decisions live in [Verified seed schedule audit](./docs/VERIFIED_SEED_SCHEDULE_AUDIT.md). Regenerate and sync `cloudflare/seeds/watch-seed.generated.sql` after changing audited source URLs, expected months, or alert-safety decisions.

Manual source runs respect the due schedule by default. Use `force` for smoke tests:

```bash
curl -X POST "https://applyfirst-watch.YOUR-SUBDOMAIN.workers.dev/watch/run" \
  -H "Authorization: Bearer YOUR_WATCH_ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"limit\": 25, \"force\": true}"
```

For maintainer-safe source testing, use `dryRun` with one or more `programIds`. This fetches and classifies the official source but skips page snapshots, source checks, alert candidates, schedule updates, and email sends:

```powershell
Invoke-RestMethod -Method Post -Uri "$worker/watch/run" `
  -Headers @{ Authorization = "Bearer $token" } `
  -ContentType "application/json" `
  -Body '{"programIds":["swe-scholarships","virtu-womens-winternship-watch"],"dryRun":true}'
```

Dry-run checks include `sourceState` and `sourceAction` so source decisions are easier to audit. Key states are `Open`, `Closed`, `Old Cycle`, `Exact Posting Needed`, `Deadline`, `Warmup`, `Monitor`, `Needs Review`, and `Fetch Error`.

To see the maintainer monitoring readiness queue:

```bash
curl "https://applyfirst-watch.YOUR-SUBDOMAIN.workers.dev/watch/readiness" \
  -H "Authorization: Bearer YOUR_WATCH_ADMIN_TOKEN"
```

The queue groups sources into `Needs Attention`, `Open or Deadline`, `Closed or Old Cycle`, and `Warmup or Monitor`.

To review recent maintainer audit history:

```bash
curl "https://applyfirst-watch.YOUR-SUBDOMAIN.workers.dev/watch/history" \
  -H "Authorization: Bearer YOUR_WATCH_ADMIN_TOKEN"
```

History includes recent discovery search runs, reviewed URL decisions, source checks, and masked alert delivery attempts.

To see programs that need current-cycle URL discovery:

```bash
curl "https://applyfirst-watch.YOUR-SUBDOMAIN.workers.dev/watch/discovery" \
  -H "Authorization: Bearer YOUR_WATCH_ADMIN_TOKEN"
```

Discovery items include structured query packs, priority labels, active watcher counts, pending URL candidate counts, and review reasons.

### Search budget and recovery

Scheduled searches, Applied AI research and manual previews share each provider's D1 allowance.
The Worker reserves each attempt before fetching, up to 10 before noon UTC, 20 per UTC day
and 600 per UTC month. Preview and forced searches also consume this allowance.
The provider's separate spending limit still applies. A preview can incur provider charges.

Brave monthly usage or request exhaustion pauses searches until the next UTC month or a later
provider reset. Official page checks continue. The next due search tests recovery under the
same limits, without an extra probe, a provider switch or a catch-up burst. In Admin, check
the last successful request after reset. An eligible retry time alone does not prove recovery.
Prepaid credit exhaustion stays on hold for maintainer review, even across month boundaries.
Do not clear budget counters to retry a search.

To ask the configured search provider to run the due query packs and save candidate URLs for review:

```bash
curl -X POST "https://applyfirst-watch.YOUR-SUBDOMAIN.workers.dev/watch/discovery/search" \
  -H "Authorization: Bearer YOUR_WATCH_ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"limit\": 5, \"maxQueriesPerProgram\": 3, \"maxResultsPerQuery\": 5}"
```

Add `"dryRun": true` to preview results without saving candidates. Dry-run responses include kept candidates plus representative ignored results and reasons, so maintainers can tune query quality before saving.
Add `"force": true` for smoke tests against records that are not currently discovery-due.
Add `programId` or `programIds` to target specific programs from the maintainer readiness queue.

To save a possible current-cycle URL manually:

```bash
curl -X POST "https://applyfirst-watch.YOUR-SUBDOMAIN.workers.dev/watch/discovery/candidates" \
  -H "Authorization: Bearer YOUR_WATCH_ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"programId\":\"mlh-open-source-fellowship\",\"url\":\"https://example.edu/current-cycle\",\"title\":\"Candidate page\",\"source\":\"manual-search\"}"
```

To accept a candidate and queue the source for immediate verification:

```bash
curl -X POST "https://applyfirst-watch.YOUR-SUBDOMAIN.workers.dev/watch/discovery/candidates/CANDIDATE_ID/review" \
  -H "Authorization: Bearer YOUR_WATCH_ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"status\":\"accepted\",\"reviewNote\":\"Official current-cycle page.\"}"
```

### Owner navigation

Set the Watch Worker secret `ADMIN_NAV_RECIPIENT_HASH` to the existing recipient hash for the owner's primary address. Keep it out of the frontend and source control. The workspace must have one active invitation for that address. Use **Sign in with email** to open it. Remembered devices from that sign-in also show **Admin**. Code-only sessions and onboarding aliases do not.

The shortcut opens Beta Metrics after the usual `WATCH_ADMIN_TOKEN` check. It grants no permissions. If unset, the existing maintainer URL remains available.

### Microsoft Explore conditional Watch

Keep the [Explore overview](https://careers.microsoft.com/v2/global/en/exploremicrosoft) as the monitored source. After a catalog reseed the Worker searches for separate US first and second year postings weekly, or daily in August through October. These months control search frequency only.

Before accepting a candidate in Review, compare the exact job with the [Microsoft eligibility rules](https://careers.microsoft.com/v2/global/en/internship_eligibility). Check the year, US location, summer cycle, coursework, enrollment, return term and any additional restrictions. If requirements change, update the confirmation text and version before approving. Approval preserves the overview and lasts up to 14 days. The Worker requires a single matching JobPosting with a job ID, employer, location, cycle, year group, posting date, future expiry and a visible Apply now control. Missing evidence, ambiguous pages or redirects keep email on hold.

Only the scheduled Watch path can alert a student. It checks the posting again before delivery and requires active email consent, a matching subscription year and explicit confirmation for that year. Older Watches need reconfirmation. The Summer 2027 gate stops June 1, 2027 UTC as an internal safeguard. Microsoft has not published this as an application deadline. For a new cycle, review the official requirements and update the cycle, key, cutoff and tests together.

### Weekly new-program radar

Applied AI Experience covers paid implementation and advisor fellowships, forward-deployed work, sponsored industry projects, small-business adoption and nonprofit AI projects. Reviewers should identify the organizational partner, what participants build or deploy, evidence they can show afterward, and the training, mentorship, pay or industry access provided. Exclude ordinary jobs, standalone classes, certificates, webinars, affiliate marketing and promotional ambassador roles. Keep unverified leads in the research queue. Use Core for student or early-career programs and the existing reference scope (All Records) for broader audiences.

The discovery Worker rotates one official-domain Applied AI search at noon UTC daily while scheduled discovery is enabled. Matches enter the existing new-program review queue as low-confidence leads. Review the official application route and distinguish an open form, future interest and a dated cohort before publishing. The four November 2026 records have source monitoring enabled and automatic delivery disabled because current profiles cannot establish the required experience, attendance or availability.

The weekly research radar and the Worker source-discovery queue solve different problems. Source discovery finds a current-cycle URL for a program already in the library. The radar finds programs that are not yet in the library, or material new cycles and URLs that need a maintainer decision.

Radar findings must be written to a JSON batch and validated before they enter D1. Preview a batch first:

```bash
npm run watch:program-candidates:radar:sync -- --file data/radar-candidates.generated.json
```

After the preview is clean, save the findings to the quarantined maintainer queue:

```bash
npm run watch:program-candidates:radar:sync -- --file data/radar-candidates.generated.json --remote
```

The importer requires `runId` and a non-empty `candidates` array. Each candidate needs `programName`, `organization`, a direct HTTPS `officialUrl`, `evidenceDate`, an ApplyFirst `opportunityType`, `evidenceNote`, `fitReason`, `duplicateType`, and `confidence`. Use `duplicateProgramId` for `existing_cycle` and `updated_url` findings. Shortened lead URLs are rejected, exact library matches cannot be mislabeled as new programs, and repeated runs update the same D1 record without changing its review status.

This command never edits `src/opportunities.js`, enables monitoring, approves a candidate, or sends a student alert. A maintainer must still move the candidate through `candidate -> verified -> added -> monitored` in the review console.

To dry-run a candidate delivery:

```bash
curl -X POST "https://applyfirst-watch.YOUR-SUBDOMAIN.workers.dev/watch/candidates/CANDIDATE_ID/send" \
  -H "Authorization: Bearer YOUR_WATCH_ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d "{\"dryRun\": true}"
```

To send after review, use the same request with `{"dryRun": false}` or omit `dryRun`.

Every beta email alert includes a tokenized unsubscribe link and `List-Unsubscribe` headers. To smoke-test an unsubscribe link, open the URL from a test email or call:

```bash
curl "https://applyfirst-watch.YOUR-SUBDOMAIN.workers.dev/watch/unsubscribe?token=UNSUBSCRIBE_TOKEN"
```

## Phase 2 Start

The first Phase 2 slice adds:

- Public landing page that explains ApplyFirst, who it is for, what students get, and why access is limited during private beta.
- Simple invite-code gate before the full program monitor, avoiding premature auth while keeping access intentional.
- Student My Focus preview by class year, role track, recommendation level, and timing preference.
- Beta notification opt-in with email/text choice, alert-ready counts, source-check holds, and an in-app watch plan.
- Confirmation-readiness calculations for records that are safe to alert on later.
- Prioritized source-review queue for records that need official-cycle review before alerts.
- Direct review flow from queue item to full program detail.
- Local verification editor for official URL, previous URL, opening window, deadline, last checked date, confidence, status, and source notes.
- Readiness and queue updates based on those local verification edits.
- Source update plan per record, including watched page, check cadence, next check, alert trigger, and meaningful change signals.
- Local source-check log with checked date, result, and notes.
- Student-facing preference and contact flow for future reminders.
- Suggest Updates view for local student program submissions and stale-info feedback.
- Alert timing preview for openings, deadlines, and preparation windows.
- Navigation split between the focused Programs view, student My Focus, and Suggest Updates.
- Simplified student-facing My Focus section with technical readiness details kept in Maintainer Mode.
- Trust copy that separates records ready to alert from records that still need confirmation.
- Public trust policy for Confirmed, Prep Only, and Needs Confirmation records.
- Endpoint-ready beta notification workflow before accounts or broader outbound alert automation.
- Endpoint-ready beta alert workflow that submits My Focus plus optional priority-Watch context into the Cloudflare watch queue.
- Maintainer Mode toggle for source-review tools, keeping the default view student-facing.
- A clear split between public prototype behavior, beta high-confidence opening alerts, and future account-backed notifications.
- Student-facing monitoring workflow explanation: save programs, verify official pages, watch opening signals, then notify only when trustworthy.
- My Focus coverage preview showing matching programs, optional priority Watches, and the submitted beta alert receipt without exposing internal dashboard language.

Real accounts and broad unreviewed outbound sending are intentionally still future work. Scheduled page-change monitoring, high-confidence Focus-match email alerts, optional priority Watches, and reviewed fallback delivery now exist as the beta Worker foundation.

## Phase 2.5 Source Monitoring Foundation

The source-monitoring slice keeps uncertain signals maintainer-controlled while allowing fresh, high-confidence openings that match a student's Focus to send through the beta Worker. Explicit Watches remain an optional priority signal.

- Maintainer-only monitoring assistant for pasted official-page text.
- Local classification of page text into application opened, dates updated, eligibility changed, no material change, or needs follow-up.
- Conservative handling for common official-page patterns: interest forms, "not yet open" pages, rolling review language, closed cycles, and future opening windows.
- Maintainer review decision labels for alert candidates, deadline candidates, prep watch, watch-only checks, and manual review.
- Suggested program status and confidence updates before a maintainer confirms them.
- One-click local source-check log entry from the assistant's suggestion.
- One-click local verification update for open window, deadline, last checked date, confidence, status, and source note.
- Hidden maintainer review console for live D1 discovery candidates and alert candidates.
- Maintainer dry-run and send controls for reviewed fallback email delivery.
- Human confirmation remains required for uncertain or medium-confidence signals before they are treated as alert-ready.

Still future work: OpenAI-powered interpretation, real accounts and roles, SMS provider setup, and production-scale alert policy hardening.

## Phase 3 Monitoring Pipeline Foundation

The first Phase 3 slice adds:

- Shared monitoring classifier used by both the UI assistant and local scripts.
- Seeded official-source monitoring examples.
- Local CLI report for changed pages, suggested statuses, confidence, review decisions, new alert candidates, and current alert-like signals.
- Gitignored local snapshot state for repeated monitoring rehearsals.
- Maintainer review queue output for changed alert candidates and manual-review items.
- Generated review queue export for local maintainer tooling.
- Backend seed export for normalized program records and official source watch rows.
- Draft Supabase schema for programs, official sources, snapshots, checks, alert candidates, saved programs, and alert preferences.
- Supabase seed SQL generator for program and official source upserts.
- Cloudflare D1 watch schema, source seed exporter, and scheduled Worker for beta source checks.
- JSON report output for future automation.
- Monitoring architecture documentation covering backend tables, alert-candidate review, and the human confirmation gate.
