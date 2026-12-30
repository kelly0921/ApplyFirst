// Read-only task observer; only the dedicated health issue/comments may be written.
const { createHash } = require('node:crypto');
const { TASK_MARKER, STATE_MARKER, parseState, parseTask } = require('./agent-automation.cjs');
const API = { owner: 'kelly0921', repo: 'ApplyFirst' };
const REPOSITORY = 'kelly0921/ApplyFirst';
const HEALTH_MARKER = '<!-- applyfirst-agent-health:v1 -->';
const WORKFLOW = '.github/workflows/automatic-agent-tasks.yml';
const ROOT = `https://github.com/${REPOSITORY}`;
const MINUTE = 60000;
const bot = item => item.user?.login === 'github-actions[bot]' && item.user?.type === 'Bot';
const age = (value, now) => Number.isFinite(Date.parse(value)) ? now.getTime() - Date.parse(value) : Infinity;
const digest = value => createHash('sha256').update(JSON.stringify(value) ?? 'null').digest('hex');
const validId = value => Number.isSafeInteger(value) && value > 0;
const taskLink = n => `${ROOT}/issues/${n}`;
const runLink = n => validId(n) ? `${ROOT}/actions/runs/${n}` : `${ROOT}/actions/workflows/automatic-agent-tasks.yml`;
function condition(key, title, link, action) { return { key, title, link, action }; }
function taskConditions(issue, comments, now) {
  if (issue.state !== 'open' || issue.pull_request || issue.user?.login !== API.owner ||
      issue.user?.type !== 'User' || !validId(issue.number) || !issue.body?.includes(TASK_MARKER) ||
      !/^- \[x\] Start automatically\s*$/im.test(issue.body)) return [];
  const link = taskLink(issue.number);
  let task;
  try { task = parseTask(issue); } catch {
    return [condition(`task:${issue.number}:invalid:${digest(issue.body)}`, `Task #${issue.number} has an invalid approved contract`, link,
      'Open the task and correct its outcome, acceptance criteria, allowed files or checks. Do not widen a started task silently.')];
  }
  if (!task) return [];
  const saved = comments.filter(c => bot(c) && c.body?.startsWith(STATE_MARKER));
  let state;
  try {
    if (saved.length > 1) throw new Error('Duplicate checkpoint');
    state = saved.length ? parseState(saved[0].body, issue.number) : null;
  } catch {
    return [condition(`task:${issue.number}:checkpoint:${digest(saved.map(c => c.body))}`, `Task #${issue.number} has an unreadable checkpoint`, link,
      'Ask the operator to inspect the checkpoint; retain its attempt history and do not reset the budget.')];
  }
  if (!state) return age(issue.updated_at, now) > 60 * MINUTE
    ? [condition(`task:${issue.number}:unclaimed`, `Task #${issue.number} has not been claimed after one hour`, link,
      'Check that ApplyFirst automatic tasks is enabled, inspect Actions, and run its reconciliation if appropriate.')]
    : [];
  const stamp = `${state.head || 'none'}:${state.attempts.at(-1)?.runId || 0}:${state.updatedAt || 'unknown'}`;
  const stopped = typeof state.phase === 'string' && /^blocked_[a-z_]{1,60}$/.test(state.phase);
  if (stopped || state.phase === 'closed_without_merge') return [condition(`task:${issue.number}:${state.phase}:${stamp}`,
    `Task #${issue.number} needs attention (${state.phase})`, link,
    'Read the checkpoint and linked run. Ask Claude or Codex to diagnose it. Use /agent retry only after inspection and within the existing repair budget.')];
  const thresholds = { building: 30, repairing: 30, awaiting_checks_and_review: 90, queued: 60, queued_for_capacity: 60, queued_for_matching_event: 60, paused_daily_budget: 1800 };
  if (typeof state.phase === 'string' && Object.hasOwn(thresholds, state.phase)) return age(state.updatedAt, now) > thresholds[state.phase] * MINUTE
    ? [condition(`task:${issue.number}:stale:${state.phase}:${stamp}`, `Task #${issue.number} is overdue (${state.phase})`, link,
      'Inspect the latest Actions run and current PR checks/review. A delayed service is possible; do not launch another builder while one is running.')]
    : [];
  if (['ready_for_human_review', 'completed', 'paused'].includes(state.phase)) return [];
  return [condition(`task:${issue.number}:unknown:${digest(state.phase)}`, `Task #${issue.number} has an unknown phase`, link,
    'Ask the operator to inspect the checkpoint without changing its history.')];
}
function trustedRun(run) {
  return validId(run.id) && run.name === 'ApplyFirst automatic tasks' && run.path === WORKFLOW &&
    run.head_repository?.full_name === REPOSITORY;
}
function queueConditions(runs, scheduledRuns, baselineAt, now) {
  const result = [];
  const latest = runs.filter(trustedRun).sort((a, b) => b.id - a.id || b.run_attempt - a.run_attempt)[0];
  if (latest?.status === 'completed' && ['failure', 'timed_out', 'action_required'].includes(latest.conclusion))
    result.push(condition(`run:${latest.id}:${latest.run_attempt || 1}:${latest.conclusion}`, 'The latest automatic-task workflow failed', runLink(latest.id),
      'Inspect the failed step and task checkpoint. Check authentication or runner errors before retrying. No token values belong in an issue.'));
  const lastSuccess = scheduledRuns.filter(r => trustedRun(r) && r.event === 'schedule' && r.status === 'completed' && r.conclusion === 'success')
    .sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))[0];
  const heartbeat = lastSuccess?.updated_at || baselineAt;
  if (age(heartbeat, now) > 120 * MINUTE)
    result.push(condition(`heartbeat:${lastSuccess?.id || baselineAt}`, 'No successful scheduled queue scan within two hours',
      `${ROOT}/actions/workflows/automatic-agent-tasks.yml`,
      'Check whether Actions or the schedule is delayed/disabled. Use Run workflow to reconcile pending tasks; this does not prove the scheduled trigger recovered.'));
  return result;
}
function parseHealth(issue) {
  if (!bot(issue) || !issue.body?.startsWith(HEALTH_MARKER)) throw new Error('Untrusted health issue.');
  const match = issue.body.match(/```json\n([\s\S]*?)\n```/);
  const state = match && JSON.parse(match[1]);
  if (!state || state.version !== 1 || !Number.isFinite(Date.parse(state.baselineAt)) ||
      !Array.isArray(state.active) || !state.active.every(k => typeof k === 'string' && k.length < 250))
    throw new Error('Invalid health state; inspect it instead of resetting notification history.');
  return state;
}
function healthBody(state, conditions, enabled) {
  return `${HEALTH_MARKER}\n## ApplyFirst automation health\n\n${enabled ? (conditions.length ? '**Attention needed.**' : 'No current queue incident detected.') : 'Queue intentionally paused; task alerts are paused.'}\n\n` +
    conditions.map(c => `- [${c.title}](${c.link})`).join('\n') +
    `\n\nThis observer never runs a model, retries tasks or changes code. New incidents notify the repository owner in a separate comment. ` +
    'Email delivery depends on GitHub notification settings. A quiet monitor is not proof of uptime; check its latest Actions run.\n\n' +
    `\`\`\`json\n${JSON.stringify(state, null, 2)}\n\`\`\`\n`;
}
async function postOnce(github, issue, comments, key, body) {
  const marker = `<!-- applyfirst-health-notice:v1:${digest(key)} -->`;
  if (comments.some(c => bot(c) && c.body?.startsWith(marker))) return false;
  const response = await github.rest.issues.createComment({ ...API, issue_number: issue.number, body: `${marker}\n${body}` });
  comments.push(response.data);
  return true;
}
async function monitor({ github, context, core, enabled = true, sendTest = false, now = new Date() }) {
  if (context.repo?.owner !== API.owner || context.repo?.repo !== API.repo) throw new Error('Unexpected repository.');
  if (!['workflow_run', 'schedule', 'workflow_dispatch'].includes(context.eventName)) throw new Error('Unsupported monitor event.');
  if (sendTest && (context.eventName !== 'workflow_dispatch' || context.actor !== API.owner)) throw new Error('Only the owner may send a notification test.');
  const all = await github.paginate(github.rest.issues.listForRepo, { ...API, state: 'all', per_page: 100 });
  const found = all.filter(i => !i.pull_request && bot(i) && i.body?.startsWith(HEALTH_MARKER));
  if (found.length > 1) throw new Error('Multiple health issues; inspect before continuing.');
  let issue = found[0];
  let state = issue ? parseHealth(issue) : { version: 1, baselineAt: now.toISOString(), active: [], lastScanAt: null };
  if (!issue) {
    const response = await github.rest.issues.create({ ...API, title: 'ApplyFirst automation health', body: healthBody(state, [], enabled) });
    issue = response.data;
  }
  const comments = await github.paginate(github.rest.issues.listComments, { ...API, issue_number: issue.number, per_page: 100 });
  const conditions = [];
  if (enabled) {
    const tasks = all.filter(i => i.state === 'open' && !i.pull_request && i.user?.login === API.owner && i.body?.includes(TASK_MARKER));
    if (tasks.length > 100) throw new Error('Monitor task scan limit reached.');
    for (const task of tasks) {
      const taskComments = await github.paginate(github.rest.issues.listComments, { ...API, issue_number: task.number, per_page: 100 });
      conditions.push(...taskConditions(task, taskComments, now));
    }
    const [recent, scheduled] = await Promise.all([
      github.rest.actions.listWorkflowRuns({ ...API, workflow_id: 'automatic-agent-tasks.yml', per_page: 100 }),
      github.rest.actions.listWorkflowRuns({ ...API, workflow_id: 'automatic-agent-tasks.yml', event: 'schedule', per_page: 100 }),
    ]);
    conditions.push(...queueConditions(recent.data.workflow_runs, scheduled.data.workflow_runs, state.baselineAt, now));
  }
  const newConditions = conditions.filter(c => !state.active.includes(c.key));
  let notices = 0;
  for (const incident of newConditions) {
    const key = ['incident', incident.key];
    const body = `@${API.owner} **ApplyFirst automation needs attention.**\n\n` +
      `- **[${incident.title}](${incident.link})** — ${incident.action}` +
      `\n\n[Monitor run](${runLink(context.runId)}). No automatic merge, budget reset or permission change was performed.`;
    notices += Number(await postOnce(github, issue, comments, key, body));
  }
  if (state.active.length && !conditions.length) notices += Number(await postOnce(github, issue, comments,
    ['recovery', ...state.active.slice().sort()], enabled ? 'The previously reported conditions are no longer present. Current scans are clear; this is not a deployment or delivery receipt.' : 'The queue has been intentionally paused. Alerts for task execution are paused too.'));
  if (sendTest) notices += Number(await postOnce(github, issue, comments, ['test', context.runId],
    `@${API.owner} **TEST — ApplyFirst failure notification.**\n\nThis is a controlled delivery test of the same notification path used for blocked tasks and failed/stale runs. No real task failed, no model ran, and no production data changed.\n\n[Monitor test run](${runLink(context.runId)}). Verify this message in GitHub notifications and your configured email inbox.`));
  state = { ...state, active: conditions.map(c => c.key).sort(), lastScanAt: now.toISOString() };
  await github.rest.issues.update({ ...API, issue_number: issue.number, body: healthBody(state, conditions, enabled) });
  core.info(`Health issue #${issue.number}: ${conditions.length} current conditions; ${notices} new notification comments.`);
  core.setOutput('health_issue', issue.number);
  core.setOutput('notification_comments', notices);
  return { issue: issue.number, conditions, notices };
}
module.exports = { HEALTH_MARKER, taskConditions, queueConditions, trustedRun, parseHealth, healthBody, postOnce, monitor };
