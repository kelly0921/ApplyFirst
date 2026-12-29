# Offline research intake preview

Run `npm run research:intake:preview`. The default fixture contains five fictional cases on `example.invalid`: unchanged facts, a changed deadline on a rejected candidate, a new edition, ambiguous identity, and an inaccessible source. The command runs the batch twice and prints a summary. Four proposals are expected on the first pass, zero additional proposals on replay, and two unresolved cases remain retryable.

This is a proposal-planning rehearsal for [the existing intake design](../NOTION_RESEARCH_INTAKE.md). It does not read Notion, check official sources, write files or a database, update the catalog, or produce student events. `verified: true` is input supplied by a source; every generated proposal still requires independent verification. Nothing in this module is wired into the Worker or production UI.

## Input contract

The CLI accepts an optional local JSON path. Its wrapper contains `sourceId`, `existing`, `payload`, and optionally a prior in-memory `state`. Keep private fixtures outside the repository. The payload itself must contain only `schema: "applyfirst.research.v1"` and a `candidates` array, with at most 100 items. CLI files are limited to 1 MiB.

Each candidate requires nonempty `recordKey`, `organization`, `programName`, `edition`, `region`, a real `observedAt` date (`YYYY-MM-DD`), Boolean `verified`, HTTPS `officialUrl`, and `applicationStatus` (`open`, `closed`, `unknown`). Optional fields: `applicationUrl`, `deadline`, `deadlineZone`, `eligibility`, `fitReason`, `evidenceNote`, and `sourceAccess` (`accessible`, `inaccessible`). Unknown candidate fields are rejected. Existing records additionally carry `id` and `decision`; those decisions are never mutated.

Organization and program form a family; edition and region distinguish identities. Names are normalized for whitespace, Unicode compatibility and case. URLs preserve meaningful query strings. A reused record key for a different identity is a conflict. Older evidence cannot propose an update to a newer exact match. Equal evidence dates with different facts create a review proposal; the planner cannot resolve which is correct.

Receipts include source, record key, observation date, access state, identity and facts. Proposal IDs deduplicate the same identity, facts and outcome across repeated observations. Preview observation watermarks retain the newest accepted date even when repeated facts need no new proposal. Stale checks include existing records, pending proposals, prior observations and the whole batch. Record-key collision checks also include pending work and the whole batch, independent of order. Unresolved items retain an unambiguous existing decision but receive no successful receipt or new watermark. Caller inputs are cloned, not mutated. This state is for replay testing only; it is not an authenticated database or production cursor.

## Before live ingestion

1. Finalize a richer contract for track, cohort, separate date types, application routes and source block edit versions. The small fixture does not satisfy the full production design.
2. Use the dedicated public-program handoff source and a separately granted read-only Notion integration. Keep its ID and credential in private environment configuration.
3. Extend the existing candidate identity and alias service with reviewed edition/region migration. Reuse the current review queue and preserve added/rejected decisions.
4. Implement transactional receipts and durable retries; validate allowed sources and redirected URLs before any network fetch. The offline URL validator is not an SSRF defense or official-source allowlist.
5. Rehearse approved real records twice against a staging snapshot. Exercise pagination, interrupted reads, rate limits, deleted blocks, expired grants, conflicting observations and out-of-order source versions. A failed or partial read must not advance a checkpoint.
6. Enable review-queue writes only after reconciliation. Publishing, monitoring, subscriptions and delivery remain separate release steps.

Tests: `npm run research:intake:test`. The default baseline runs these tests too. Passing synthetic tests is not proof that the live integration works.
