# Independent review

Read the task's acceptance criteria, current base/head revisions, diff and relevant source. Review the actual code rather than only the implementer's summary. Run or inspect the relevant checks when access permits.

Prioritize reproducible behavior failures, missing acceptance cases, incorrect state transitions, privacy boundaries and regression risk. For scheduled jobs inspect replay, duplicate writes, checkpoints and what happens after a partial failure. For payments inspect amount/currency, event validation and idempotent state changes.

Return actionable findings with severity, file location, triggering condition, observed or expected consequence, and evidence. Separate verified failures from untested concerns. If no supported findings remain, say what scope and checks were covered; absence of findings does not prove correctness.

Use the PR for the handoff. The implementation agent owns fixes on the branch. A reviewer should not make simultaneous edits to that branch. Resolve material findings with evidence and preserve any explicit release constraints.
