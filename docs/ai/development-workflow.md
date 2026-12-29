# Developing ApplyFirst with Claude and Codex

Start a feature conversation in Claude Code or Codex. Pick one as the task's
coordinator; do not ask both to implement the same change independently.
Claude Code is the usual builder in this queue. Native Codex is the automatic PR
reviewer. Either interactive assistant can help clarify scope, diagnose a blocker
or review the final result. GitHub, not either chat's memory, is the shared record.

## What Kelly provides

Describe the desired behavior and how a user should experience it. Add screenshots,
constraints or examples when useful. The coordinator should inspect current main,
check existing issues/PRs for overlapping work, and choose the exact files and tests.
Kelly does not need to choose file paths or transfer the conversation between tools.

Example request:

> For ApplyFirst, help students distinguish verified openings from opportunities
> that still need confirmation. Inspect current main and existing work, propose a
> small first change, and queue the approved implementation with acceptance checks.
> Use our automatic-task workflow and return its issue link.

That example is a request to plan a change, not a preapproved task in the queue.
Large features should be split into reviewable tasks, with prerequisites merged
before dependent tasks start. Keep one writer for overlapping files.

## Moving a task into unattended execution

1. The coordinator writes the outcome, acceptance criteria, exact permitted files
   and named checks using the [automatic-task contract](automatic-tasks.md).
2. Once Kelly approves the scope or explicitly asks to queue it, create one
   Kelly-authored GitHub issue with **Start automatically** checked. Return the issue
   link. A plain chat message, ordinary issue or draft plan does not start the queue.
3. If the chosen Claude/Codex interface only has read access to GitHub, it cannot
   submit this issue. Use an authorized GitHub-writing interface or the repository's
   **New issue → Automatic Claude–Codex task** template. Do not claim it is queued
   until the real issue and checkpoint exist.
4. GitHub Actions runs Claude in the cloud, creates a PR, runs CI and collects
   native Codex review on that exact commit. Supported findings return for up to
   two repairs within the shared budget. The laptop and chat do not need to stay open.
5. At `ready_for_human_review`, inspect the diff, check results and UI preview where
   relevant. Kelly can merge or ask a connected assistant to review and merge if
   everything passes. This is not blanket authorization for future automatic merges.

To switch assistants, provide the existing issue/PR link and ask it to read the
current contract, latest checkpoint, branch head, checks and review. It must continue
the same work, not create a duplicate task or rely on an old chat summary.

## When Kelly is needed

- Product scope or tradeoffs that cannot be determined from the repository.
- A reviewed merge decision, unless that specific merge was already authorized.
- A genuine blocker after bounded recovery, or a credential refresh entered by Kelly.
- A separately approved setup, deployment, database or delivery change.

The [failure monitor](automation-health.md) points to tasks needing attention.
The workflow does not invent new features or turn research findings into approved
engineering tasks automatically. Existing research/editorial jobs keep their own
records and schedules. Dependency, workflow, instruction and permission changes
must use a separately reviewed setup PR because they are outside the task allowlist.
