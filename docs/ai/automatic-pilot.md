# Automatic Claude–Codex pilot

This opt-in pilot implements issue #7 only. It uses the existing public repository,
Claude Code's official GitHub Action and native Codex GitHub review. No OpenAI API
key, paid API fallback, production credential or deployment step is configured.

## State and flow

1. A repository variable `APPLYFIRST_AGENT_PILOT_ENABLED=true` enables the workflow.
2. Kelly posts exactly `@claude /applyfirst-pilot` on issue #7 after setup.
3. The trusted controller claims the issue once and Claude builds on
   `claude/af-issue-7`, leaving a non-draft PR against main.
4. Agent checks runs on the PR. Native Codex automatic review reviews its changes.
5. Current-head CI failures or P0/P1 Codex findings can start one repair per
   revision, at most two repairs total. Replayed receipts do not start another run.
6. Passing CI and an explicit current-head Codex review with no high-priority
   findings mark the checkpoint ready for human review. Nothing merges or deploys.

One bot-owned issue comment is the durable checkpoint. Accepted PR events reconcile
the latest CI and review receipts, because GitHub can coalesce pending runs.
GitHub run URLs and the
PR/head identify observable evidence. A missing review, comment-only summary,
unknown result or stale head does not count as approval. Codex native review is
focused on P0/P1 findings; it is not a full correctness proof.

## One-time connections

- The official Claude GitHub App must be installed for ApplyFirst. Existing
  Claude web access does not prove this Actions path is configured.
- Set repository secret `CLAUDE_CODE_OAUTH_TOKEN` using a token generated locally
  with `claude setup-token` while signed into the intended Claude Max account.
  Enter it directly into GitHub's secret form; never paste it into an issue, chat,
  committed file or workflow log. This action uses the subscription route and has
  no API-key fallback. Availability/limits require an actual run.
- Enable native Codex code review for ApplyFirst, with automatic review on new
  non-draft PRs and subsequent pushes if that setting is available. Verify review
  delivery for the pilot head. No new OpenAI API key is required by this workflow.
- After the setup PR is reviewed and merged, set the repository variable above.
  The new workflow is inert while it is absent or false.

The controller runs from main on issue/review/CI events. It rejects forks,
unrelated branches, unmarked/draft PRs and files outside the four-file pilot scope.
The official Claude action is SHA-pinned, checks its own actor permissions and
restores protected configuration. Only the named Claude and Codex bots are allowed;
wildcard/non-write-user allowances are not enabled. Each job has a 20-minute
timeout, each model invocation 30 turns, and repair count is persisted before work.
These bound execution, not an exact monetary spend. Scope checks reject unexpected
committed paths; they are not a filesystem sandbox or a guarantee against every
agent mistake. No model transcript/artifact or full tool output is published.

## Failure and recovery

The workflow fails visibly and records a blocker when the builder fails or leaves
no in-scope PR. A workflow-wide timeout may leave `building`/`repairing` in the
checkpoint; verify the Actions run has stopped before operator recovery. Do not
reset counters or replay the starter comment to hide a failure. Review the branch,
latest head, CI/review evidence and saved comment; repair the controller/checkpoint
through a separately reviewed change if recovery is needed.

If a new commit does not trigger native review, use one owner-issued `@codex review`
comment on that PR and record that manual intervention. Do not claim the automatic
cycle passed. A comment-only clean result has no authenticated commit identifier,
so this pilot leaves it pending instead of applying it to an assumed head.

To stop new starts, set the enable variable to false. Cancel any already-running
pilot job separately. Preserve the issue/PR/checkpoint and the prior workflows.
Do not change the separate research routine, editorial task, Resume Coach draft,
student-notification hold or production data as part of this pilot.

## Acceptance evidence

Offline policy/state tests and the ordinary baseline must pass before activation.
After authentication, record the actual build run, PR/head, CI run, Codex review,
any repair run and final issue receipt. Replay a completed event and verify no
extra builder/repair. Only an observed cloud cycle is an unattended end-to-end pass.
Missing authentication, unmerged setup or an unobserved review stays explicitly
blocked; offline simulations do not count as live provider execution.

Sources checked December 29, 2026:
- https://github.com/anthropics/claude-code-action/blob/main/docs/setup.md
- https://github.com/anthropics/claude-code-action/blob/main/docs/security.md
- https://learn.chatgpt.com/docs/third-party/github
