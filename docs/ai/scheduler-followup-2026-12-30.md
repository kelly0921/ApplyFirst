# Scheduled heartbeat follow-up

## Plan before implementation

Current base main: `27efdb43b31c4e7fbd27e63ba80452332705734c`. Both workflow API records are active, and both schedule files are on main. Queue run [52666900734](https://github.com/kelly0921/ApplyFirst/actions/runs/52666900734) and monitor run [52671048037](https://github.com/kelly0921/ApplyFirst/actions/runs/52671048037) completed with event `schedule`; the queue reconciled without starting a model. However, the health issue later reported no successful scheduled queue scan within two hours. First cron execution is observed; sustained schedule health is not.

1. Keep all event triggers, trust checks, permissions, model budgets and incident deduplication unchanged.
2. Move the existing 15-minute catch-up from quarter-hours to minutes 8/23/38/53, avoiding the top of the hour. Rephase the existing twice-hourly monitor to 11/41. Frequency is unchanged.
3. Run baseline and automation/health tests, inspect the exact workflow diff, and get independent Codex review. Merge only after passing current-head checks.
4. Observe a new run whose event is `schedule`, followed by the health monitor's recovery receipt. Manual dispatch, successful CI or an event-driven queue run does not prove the scheduled trigger recovered. Keep an unresolved heartbeat visible.

## Established guidance

[GitHub's workflow troubleshooting guide](https://docs.github.com/en/actions/how-tos/troubleshoot-workflows) documents delayed/dropped scheduled events under high load, recommends avoiding the top of the hour, and describes updating a cron schedule when a schedule has stopped. This is a bounded mitigation and schedule refresh, not proof of the underlying cause. No suspended/deprovisioned actor is assumed.

The existing issue/review/CI triggers already provide event-driven work. Do not add another scheduler, token, paid service or duplicate producer. If future scheduled receipts remain absent while workflows stay enabled, retain the existing alert and hand off the precise run timestamps for GitHub support/owner settings review. The independent migration verifier will read receipts without running the queue.

This engineering catch-up is separate from the Claude daily research schedule. No research cadence, production release or student delivery changes.
