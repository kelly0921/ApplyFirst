# Automatic ApplyFirst tasks

Use the **Automatic Claude–Codex task** issue template for a bounded change. Fill
in an outcome, observable acceptance criteria, 1–12 exact file paths and check
names. Keep **Start automatically** checked when ready. Only issues authored by
`kelly0921` with the v2 marker and approval can start. Ordinary public issues and
other people's comments do not authorize work. An authorized connected tool may
create the same structured issue on Kelly's behalf.

GitHub Actions claims the task, Claude creates `claude/af-issue-N`, CI checks its
PR, and native Codex reviews the current commit. Supported CI failures or Codex
findings return to Claude for at most two repairs. The result stops at
`ready_for_human_review`. Kelly reviews and merges; the PR's `Closes #N` then
closes the task. Nothing here authorizes production deployment, migrations,
catalog writes, secret changes or student delivery. Existing Cloudflare
integrations may create branch previews independently.

## Connections and execution

The expanded queue reuses `CLAUDE_CODE_OAUTH_TOKEN` and the existing repository
switch `APPLYFIRST_AGENT_PILOT_ENABLED=true`. The legacy name is retained to avoid
another credential or activation step. It now controls both the archived issue-7
pilot and this queue. No API-key fallback, API billing or new OAuth connection is
added. Under Codex **Review code**, select **All PRs** and **On every push**.
**Security Review** is a separate setting and does not satisfy the code-review
checkpoint. Native review of the Claude-authored pilot was observed after fixing
that distinction.

Issue changes, review receipts and CI completion wake the queue. A 15-minute (minutes 8/23/38/53)
GitHub schedule catches missed/coalesced events and queued work. GitHub can delay
scheduled jobs; the interval is not a delivery SLA. **Actions → ApplyFirst
automatic tasks → Run workflow** runs the same reconciliation on demand. These
jobs run in GitHub's cloud and do not require a personal computer to stay open.
The schedule reconciles state without invoking Claude when no task needs work.

One global queue job runs at a time. Each model invocation has a 20-minute job
timeout and 30-turn cap. A task gets one initial build plus at most two repairs
or explicit recovery attempts. A global cap of **six model claims per UTC day**
counts attempts from open tasks and tasks closed that day. Claims are saved
before invoking Claude; failed startup also consumes a slot. These are execution
limits, not a guaranteed dollar amount or subscription availability promise.
New tasks held by the daily cap resume on a later scheduled scan. A recovery
command that could not claim capacity may need to be repeated after capacity is
available. Do not delete checkpoint history to reset budgets.

## File scope and checks

Allowed paths are exact text/source files under `src/`, `public/`, `docs/`,
`scripts/`, `tools/`, `tests/`, `workers/`, or root `index.html`. Hidden paths,
wildcards, traversal, dependencies, credentials, AGENTS/CLAUDE instructions,
`docs/ai/`, agent tooling/controllers and their tests are excluded. Workflow,
dependency and permission changes require a separate operator-reviewed setup PR.
Renames must keep both old and new names inside the approved file list.

| Check | Commands |
| --- | --- |
| `baseline` | `npm run agent:check` |
| `intake` | `npm run research:intake:test`; `node --test scripts/test-research-intake-cli.mjs` |
| `candidates` | Candidate queue, research review, inbox and confirmed-watch tests |
| `frontend` | Frontend scope and workspace tests |

Only these named checks become allowed shell commands. The existing Agent checks
workflow also runs the browser smoke test. UI acceptance still requires checking
the actual rendered behavior, not merely a green build. The task's outcome and
acceptance criteria are included in the frozen contract. Paths are validated
before becoming SDK rules or branch commands. The controller runs from main and
is preserved outside the task checkout. These controls reduce scope; they are
not an OS sandbox or a guarantee against all agent mistakes.

## Checkpoint, pause and recovery

The bot-owned v2 issue comment records the frozen task contract, branch head,
attempts, CI/review receipts, phase and aggregate builder diagnostics. Only
authenticated Codex versioned code-review summaries can clear the current head.
Old reviews, missing reviews, pending reviews and unknown formats remain pending.
Every wake-up reconciles live provider state so dropped pending events cannot
silently lose the final receipt. Replaying a completed event does not create
another builder. No transcripts, raw tool arguments or secrets are published.

### Restricted repairs

Repair sessions read the current CI failure and Codex findings, edit the approved
files, commit and push. They do **not** install dependencies or run repository
code inside the credentialed Claude job. The action's
`restrict_untrusted_prs: true` setting stays enabled, including for bot-authored
PRs. The separate read-only **Agent checks** workflow tests the pushed revision;
the controller waits for those results and native review of the same commit.
The model reports its new checks as pending rather than claiming a local pass.
The baseline includes both frontend contract checks, so every named check group
in the frozen task contract is covered by isolated CI after a repair.

The queue only invokes Claude when the triggering issue/PR matches the selected
task, or on an event-independent scheduled/manual scan. A stale CI event or a
review on a different PR can reconcile status but defers the model claim without
spending its attempt budget. Repairs check out the approved commit SHA, create
the task branch there, and recheck the live PR's scope and head before invoking
Claude. A moved head stops the invocation instead of silently trusting new code.
The health monitor gives matching-event deferrals the normal 60-minute queue
grace period and alerts only if the queue remains stuck.

This follows the pinned action's [bot-author restrictions and isolated-CI
guidance](https://github.com/anthropics/claude-code-action/blob/bbf0250c9672175517039bce8e01e0ec1dfc7b23/docs/security.md)
and GitHub's [secure workflow practices](https://docs.github.com/en/actions/reference/security/secure-use).
Configuration and regression tests are not proof that a live repair succeeded;
record the task, prior failure, new commit, CI and review receipts when observed.

Uncheck **Start automatically** or close the issue to prevent another task step.
Cancel an already-running Actions job separately. Set the repository enable
switch to `false` to stop the entire queue, and cancel any active job separately.
Editing the frozen outcome, acceptance, files or checks after start blocks further
work. Restore the approved contract or create a new scoped issue; do not silently
expand an in-progress branch's permissions.

For a blocked builder or timed-out run, inspect its checkpoint and Actions run.
Kelly can post exactly `/agent retry` on that issue. It must be a new owner comment,
the prior run must have ended, and repair capacity must remain. The retry uses the
same approved PR branch. Initial-build recovery without a PR is allowed only when
no remote task branch exists; a partial branch needs operator inspection. A repair
that leaves the same head blocks instead of looping. Retries preserve history and
consume the same two-repair budget. Malformed or duplicate checkpoints stop the
queue for operator recovery rather than resetting it.

Failed runs and blocked phases are visible in GitHub. The separate
[automation health monitor](automation-health.md) sends deduplicated owner
mentions for failures and overdue work; GitHub can deliver those to email.
It never invokes a model or retries a task. Do not infer successful publication
or delivery from a completed agent session.

## Acceptance boundary

Test the controller's authorization, scope, stale receipts, replay, daily budget,
pause and recovery behavior before enabling a new version. Then verify one new
task creates a real PR with exact-head CI, native automatic review and final
checkpoint. Observe actual findings-driven repair when a genuine issue occurs;
do not manufacture a defect just to consume another model run. Keep existing
research/editorial schedules, the Resume Coach PR and release holds separate.
