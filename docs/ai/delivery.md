# Deliver a bounded change

1. Read the issue, current instructions and relevant code. Identify the requested user-visible outcome and checks. Resolve a missing detail from the repository when possible; ask only when the answer materially changes the outcome and cannot be inferred.
2. For a complex change, write a short acceptance specification in the issue before implementing. Include ordinary behavior, failure behavior, scope and a way to verify it. For a small fix, use the existing issue directly.
3. Confirm the starting revision and branch. Use one writer per branch and separate worktrees for independent concurrent changes.
4. Make the change with the existing stack and lockfile. Use deterministic tools for formatting, building and checking. Reproduce a reported bug or exercise the new behavior where feasible. Add meaningful tests when risk or behavior warrants them.
5. Inspect the actual result. UI changes need rendered-state inspection when available; backend and automation changes need observable output and relevant failure/replay checks. Record a genuine access limitation instead of claiming an unperformed check passed.
6. Open or update the PR with the outcome, verification and remaining limits. An independent reviewer reads the issue and diff. Address supported findings; avoid endless cosmetic rewrites or two writers editing the same branch.

For an unattended run, use the configured runtime's attempt, time and cost limits. A sentence in this document does not enforce them. At a limit or genuine blocker, save a concise checkpoint with the next concrete action. Continue authorized work in other independent areas when useful.

Finish at the task's specified destination. Preparing code, merging it, deploying it and proving delivery are distinct outcomes. Preserve the project's established release authority and scoped holds.
