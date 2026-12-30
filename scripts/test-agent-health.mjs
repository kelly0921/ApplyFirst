import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { TASK_MARKER, STATE_MARKER, parseTask, initialState, claim } = require('../tools/agent-automation.cjs');
const { HEALTH_MARKER, taskConditions, queueConditions, monitor, parseHealth } = require('../tools/agent-health.cjs');
const now = new Date('2026-12-29T18:00:00Z');
const ago = minutes => new Date(now.getTime() - minutes * 60000).toISOString();
const bot = { login: 'github-actions[bot]', type: 'Bot' };
const issue = (extra = {}) => ({ number: 42, state: 'open', user: { login: 'kelly0921', type: 'User' }, updated_at: ago(1),
  title: 'Improve offline preview errors', body: `${TASK_MARKER}\n## Outcome\nMake offline preview input errors readable.\n## Acceptance criteria\n- Missing inputs fail concisely without stack traces.\n## Allowed files\n- scripts/preview-research-intake.mjs\n## Checks\n- baseline\n- intake\n## Approval\n- [x] Start automatically`, ...extra });
const state = (extra = {}) => ({ ...claim(initialState(42), parseTask(issue()), 'build', 1234, new Date(ago(5))), updatedAt: ago(5), ...extra });
const comment = s => ({ id: 81, user: bot, body: `${STATE_MARKER}\n\`\`\`json\n${JSON.stringify(s)}\n\`\`\`` });
const run = (extra = {}) => ({ id: 1234, run_attempt: 1, name: 'ApplyFirst automatic tasks', path: '.github/workflows/automatic-agent-tasks.yml',
  head_repository: { full_name: 'kelly0921/ApplyFirst' }, event: 'schedule', status: 'completed', conclusion: 'success', updated_at: ago(5), ...extra });

test('closed, paused, foreign and ordinary issues do not alert', () => {
  for (const i of [issue({ state: 'closed' }), issue({ user: { login: 'visitor', type: 'User' } }),
    issue({ body: issue().body.replace('[x]', '[ ]') }), issue({ body: 'ordinary issue' }), issue({ pull_request: {} })])
    assert.deepEqual(taskConditions(i, [comment(state({ phase: 'blocked_builder' }))], now), []);
});
test('blocked tasks alert with fixed guidance and a safe issue link', () => {
  const [c] = taskConditions(issue(), [comment(state({ phase: 'blocked_builder', error: 'SECRET MUST NOT APPEAR' }))], now);
  assert.match(c.title, /needs attention/); assert.equal(c.link, 'https://github.com/kelly0921/ApplyFirst/issues/42');
  assert.ok(!JSON.stringify(c).includes('SECRET'));
});
test('unclaimed tasks receive a one-hour grace period', () => {
  assert.equal(taskConditions(issue(), [], now).length, 0);
  assert.equal(taskConditions(issue({ updated_at: ago(61) }), [], now).length, 1);
});
test('unfinished build and review have different stale thresholds', () => {
  for (const [phase, limit] of [['building', 30], ['repairing', 30], ['awaiting_checks_and_review', 90], ['queued_for_matching_event', 60]]) {
    assert.equal(taskConditions(issue(), [comment(state({ phase, updatedAt: ago(limit - 1) }))], now).length, 0);
    assert.equal(taskConditions(issue(), [comment(state({ phase, updatedAt: ago(limit + 1) }))], now).length, 1);
  }
});
test('human review and daily budget are not immediate failures', () => {
  for (const phase of ['ready_for_human_review', 'paused', 'completed', 'paused_daily_budget'])
    assert.equal(taskConditions(issue(), [comment(state({ phase, updatedAt: ago(121) }))], now).length, 0);
  assert.equal(taskConditions(issue(), [comment(state({ phase: 'paused_daily_budget', updatedAt: ago(1801) }))], now).length, 1);
});
test('invalid contract and malformed or duplicate checkpoints remain visible', () => {
  assert.equal(taskConditions(issue({ body: issue().body.replace('scripts/preview-research-intake.mjs', '.github/workflows/evil.yml') }), [], now).length, 1);
  const bad = { user: bot, body: `${STATE_MARKER}\nno state` };
  assert.match(taskConditions(issue(), [bad], now)[0].title, /unreadable checkpoint/);
  assert.match(taskConditions(issue(), [comment(state()), comment(state())], now)[0].title, /unreadable checkpoint/);
});
test('forged checkpoints do not suppress stale-task alerts', () => {
  const forged = { ...comment(state({ phase: 'ready_for_human_review' })), user: { login: 'visitor', type: 'User' } };
  assert.match(taskConditions(issue({ updated_at: ago(61) }), [forged], now)[0].title, /not been claimed/);
});
test('unknown phase text cannot enter a public alert', () => {
  const c = taskConditions(issue(), [comment(state({ phase: 'blocked_ @outsider SECRET' }))], now)[0];
  assert.match(c.title, /unknown phase/); assert.ok(!JSON.stringify(c).includes('SECRET'));
});
test('missing or non-string phases alert instead of crashing the observer', () => {
  for (const phase of [undefined, null, { toString: 'not callable' }])
    assert.match(taskConditions(issue(), [comment(state({ phase }))], now)[0].title, /unknown phase/);
});
test('latest trusted failed run alerts; stale failed attempts and unrelated runs do not', () => {
  assert.equal(queueConditions([run({ conclusion: 'failure' })], [run()], ago(60), now).length, 1);
  assert.equal(queueConditions([run({ conclusion: 'failure' }), run({ id: 1235 })], [run()], ago(60), now).length, 0);
  assert.equal(queueConditions([run({ conclusion: 'failure', path: '.github/workflows/unrelated.yml' })], [run()], ago(60), now).length, 0);
  assert.equal(queueConditions([run({ conclusion: 'cancelled' })], [run()], ago(60), now).length, 0);
});
test('heartbeat has two-hour activation grace and requires a scheduled success', () => {
  assert.equal(queueConditions([], [], ago(119), now).length, 0);
  assert.equal(queueConditions([], [], ago(121), now).length, 1);
  assert.equal(queueConditions([run({ event: 'workflow_dispatch' })], [run({ event: 'workflow_dispatch' })], ago(121), now).length, 1);
  assert.equal(queueConditions([], [run()], ago(121), now).length, 0);
});

function mock({ tasks = [], taskComments = {}, recent = [run()], scheduled = [run()] } = {}) {
  const db = { issues: tasks, comments: new Map(Object.entries(taskComments).map(([k, v]) => [+k, v])), writes: [], failUpdate: false };
  const rest = { issues: {
    listForRepo: async () => ({ data: db.issues }),
    listComments: async p => ({ data: db.comments.get(p.issue_number) || [] }),
    create: async p => { const i = { number: 999, state: 'open', user: bot, title: p.title, body: p.body }; db.issues.push(i); db.comments.set(999, []); db.writes.push(['create', 999]); return { data: i }; },
    createComment: async p => { const c = { id: db.writes.length + 100, user: bot, body: p.body }; db.comments.get(p.issue_number).push(c); db.writes.push(['comment', p.issue_number]); return { data: c }; },
    update: async p => { if (db.failUpdate) throw new Error('simulated state-save failure'); Object.assign(db.issues.find(i => i.number === p.issue_number), p); db.writes.push(['update', p.issue_number]); return { data: {} }; },
  }, actions: { listWorkflowRuns: async p => ({ data: { workflow_runs: p.event === 'schedule' ? scheduled : recent } }) } };
  const github = { rest, paginate: async (fn, p) => structuredClone((await fn(p)).data) };
  const context = { repo: { owner: 'kelly0921', repo: 'ApplyFirst' }, eventName: 'workflow_dispatch', actor: 'kelly0921', runId: 5555 };
  return { db, args: { github, context, core: { info() {}, setOutput() {} }, now } };
}
test('real incident path notifies once; repeated scans update health only', async () => {
  const m = mock({ tasks: [issue()], taskComments: { 42: [comment(state({ phase: 'blocked_builder' }))] } });
  assert.equal((await monitor(m.args)).notices, 1);
  assert.equal((await monitor(m.args)).notices, 0);
  assert.ok(m.db.writes.every(([, n]) => n === 999));
  assert.match(m.db.comments.get(999)[0].body, /@kelly0921/);
});
test('partial notification success survives state-write failure and replay', async () => {
  const m = mock({ tasks: [issue()], taskComments: { 42: [comment(state({ phase: 'blocked_builder' }))] } });
  m.db.failUpdate = true; await assert.rejects(monitor(m.args), /state-save/);
  m.db.failUpdate = false; assert.equal((await monitor(m.args)).notices, 0);
  assert.equal(m.db.comments.get(999).length, 1);
});
test('recovery posts once and never retries or edits the task', async () => {
  const m = mock({ tasks: [issue()], taskComments: { 42: [comment(state({ phase: 'blocked_builder' }))] } });
  await monitor(m.args); m.db.issues[0].state = 'closed';
  assert.equal((await monitor(m.args)).notices, 1);
  assert.equal((await monitor(m.args)).notices, 0);
  assert.match(m.db.comments.get(999)[1].body, /no longer present/);
});
test('notification test is owner-only, explicit, clearly labelled and replay-safe', async () => {
  const m = mock();
  assert.equal((await monitor({ ...m.args, sendTest: true })).notices, 1);
  assert.equal((await monitor({ ...m.args, sendTest: true })).notices, 0);
  assert.match(m.db.comments.get(999)[0].body, /TEST — ApplyFirst failure notification/);
  assert.deepEqual(parseHealth(m.db.issues[0]).active, []);
  await assert.rejects(monitor({ ...m.args, sendTest: true, context: { ...m.args.context, actor: 'visitor' } }), /owner/);
});
test('disabled queue does not raise task or heartbeat incidents', async () => {
  const m = mock({ tasks: [issue()], taskComments: { 42: [comment(state({ phase: 'blocked_builder' }))] }, recent: [], scheduled: [] });
  const r = await monitor({ ...m.args, enabled: false }); assert.equal(r.notices, 0); assert.deepEqual(r.conditions, []);
});
test('malformed or duplicate health records fail without resetting history', async () => {
  const m = mock(); await monitor(m.args);
  m.db.issues[0].body = HEALTH_MARKER + '\nbroken';
  await assert.rejects(monitor(m.args), /Invalid health/);
  m.db.issues.push({ ...m.db.issues[0], number: 1000 });
  await assert.rejects(monitor(m.args), /Multiple health/);
});
