# ApplyFirst failure notifications

`ApplyFirst automation health` runs after automatic-task workflow completion and
at minutes 11 and 41 of each hour. It checks GitHub state using read-only repository
and Actions access, then writes only its bot-owned **ApplyFirst automation health**
issue and comments. It uses no model, Claude token, email-service credential or
paid API. The checkout is always main; it never executes PR code or artifacts.

New incidents mention the repository owner in a comment with a task/run link and
next action. GitHub's **Participating, @mentions and custom → Email** setting routes
these to the configured notifications address. Keep comment emails enabled and
do not ignore ApplyFirst. The monitor does not publish an email address or log
contents. See GitHub's [notification settings documentation](https://docs.github.com/en/subscriptions-and-notifications/get-started/configuring-notifications).

| Condition | Alert behavior |
| --- | --- |
| Latest queue run failed, timed out or requires action | On the next monitor run |
| Approved task is blocked, invalid, has an unreadable checkpoint, or its PR closed without merge | On the next monitor run |
| Build or repair has not advanced | After 30 minutes |
| CI/review is still pending | After 90 minutes |
| Approved task has no checkpoint or remains queued | After 60 minutes |
| Daily invocation budget remains paused | After 30 hours; normal daily throttling is quiet |
| No successful scheduled queue scan | After two hours; first activation has a two-hour grace period |

Human review, completed tasks, unchecked approval and intentionally paused queues
are not failures. Scheduled jobs can be delayed. A manually dispatched success
does not clear the scheduled-heartbeat condition. Ordinary superseded/cancelled
queue events are not immediate alerts; a task left behind is caught by its stale
checkpoint. A new successful queue run clears the latest-run condition; the task
checks still catch an unresolved blocker.

The monitor records incident keys in its issue. A new comment is posted once per
incident, with its own replay marker, before saving health state. A retry after a
partial write finds the existing comment rather than notifying again. When all
previous conditions clear, it posts one recovery comment. Previous comments and
task attempt budgets remain intact. Do not delete the health issue or its notices.

## Test and recovery

In **Actions → ApplyFirst automation health → Run workflow**, choose main and check
**Send one clearly labelled notification test**. This posts a TEST message through
the actual comment/mention delivery path. Verify it in GitHub notifications and
the configured email inbox. Re-running that same Actions job must not post another
test comment; a new manual dispatch is a new requested test. The test does not
manufacture a task failure or invoke Claude. Only the repository owner can request
it. Controller tests cover failed, stale, paused and malformed state separately.

For an actual alert, open its linked task/checkpoint first. Ask either Claude or
Codex to diagnose that existing issue. Do not create a duplicate task or reset
attempt counts. A new owner `/agent retry` comment can resume eligible blocked
work only after the prior run ends and within the existing repair budget.

Set `APPLYFIRST_AGENT_PILOT_ENABLED=false` to pause task execution and task alerts;
cancel an already-running builder separately. The health monitor remains a cheap
status observer. Disable its Actions workflow separately to stop all health scans.

## Limits

GitHub delivers email; the workflow cannot prove that it reached an inbox without
a separate receipt check. Mentions may also notify existing public-issue watchers.
This is operational metadata only, never raw logs, private context or credentials.
The scheduled scan and observer both run on GitHub, so a GitHub-wide outage, a
disabled monitor, or a monitor that cannot start needs an external uptime check.
Monitor failures are visible in its own Actions log; account-native Actions email
settings can provide an additional route, but are not a substitute for observing
delivery. This setup does not notify students or change production delivery.
