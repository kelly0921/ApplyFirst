import test from 'node:test';
import assert from 'node:assert/strict';
import queue from '../tools/agent-automation.cjs';

const repo = { full_name: 'kelly0921/ApplyFirst' };
const head = 'a'.repeat(40);
const now = new Date('2026-12-29T22:00:00Z');
const makeIssue = (number = 20) => ({ number, title: 'Readable offline preview errors', state: 'open', user: { login: 'kelly0921', type: 'User' },
  body: `${queue.TASK_MARKER}\n\n## Outcome\nReport a concise CLI error for invalid input.\n\n## Acceptance criteria\n- Invalid input exits nonzero without a stack trace.\n\n## Allowed files\n- scripts/preview-research-intake.mjs\n- scripts/test-research-intake-cli.mjs\n\n## Checks\n- baseline\n- intake\n\n## Approval\n- [x] Start automatically\n` });
const task = queue.parseTask(makeIssue());
const makePR = (issue = 20) => ({ number: issue + 100, state: 'open', draft: false, body: queue.prMarker(issue),
  base: { ref: 'main' }, head: { ref: queue.branchFor(issue), repo, sha: head }, html_url: `https://github.com/kelly0921/ApplyFirst/pull/${issue + 100}` });
const started = issue => queue.claim(queue.initialState(issue), queue.parseTask(makeIssue(issue)), 'build', 50, now);
const savedBody = state => `${queue.STATE_MARKER}\n\`\`\`json\n${JSON.stringify(state)}\n\`\`\``;

test('only an owner-authored, explicitly approved structured task is eligible', () => {
  assert.equal(task.issue, 20);
  for (const issue of [{ ...makeIssue(), user: { login: 'visitor', type: 'User' } },
    { ...makeIssue(), user: { login: 'kelly0921', type: 'Bot' } }, { ...makeIssue(), pull_request: {} },
    { ...makeIssue(), body: makeIssue().body.replace('[x]', '[ ]') }, { ...makeIssue(), body: 'please build this' }])
    assert.equal(queue.parseTask(issue), null);
  assert.throws(() => queue.parseTask({ ...makeIssue(), body: makeIssue().body + '\n## Checks\n- baseline' }));
  assert.throws(() => queue.parseTask({ ...makeIssue(), body: makeIssue().body.replace('Report a concise CLI error for invalid input.', '<Describe the goal>') }));
});
test('task paths reject shell syntax, traversal, secrets and infrastructure changes', () => {
  for (const file of ['src/app.js', 'workers/example.js', 'docs/guide.md', 'index.html']) assert.equal(queue.allowedPath(file), true, file);
  for (const file of ['.github/workflows/run.yml', 'package.json', 'src/../tools/agent-pilot.cjs',
    'src/app.js);echo', 'src/a,b.js', 'src/*.js', 'src//app.js', 'src/.env.json',
    'tools/agents/smoke.mjs', 'tools/agent-automation.cjs', 'scripts/test-agent-automation.mjs',
    'docs/ai/index.md', 'docs/AGENTS.md', 'src/secrets.json', 'src/credentials.json', 'src/package.json'])
    assert.equal(queue.allowedPath(file), false, file);
  assert.throws(() => queue.parseTask({ ...makeIssue(), body: makeIssue().body.replace('scripts/preview-research-intake.mjs', '.github/workflows/run.yml') }));
  assert.throws(() => queue.parseTask({ ...makeIssue(), body: makeIssue().body.replace('- baseline', '- npm run deploy') }));
});
test('SDK rules are rooted, task-specific and cannot contain injected commands', () => {
  const args = queue.claudeArgs(task);
  assert.match(args, /Edit\(\/scripts\/preview-research-intake.mjs\)/);
  assert.match(args, /git push origin HEAD:refs\/heads\/claude\/af-issue-20/);
  assert.doesNotMatch(args, /Write\(|Bash\(\*\)|deploy|gh pr merge/);
  assert.throws(() => queue.claudeArgs({ ...task, files: ["src/a.js') --dangerously-skip-permissions"] }));
});
test('repair uses edit and push permissions without running PR code in the model job', () => {
  const args = queue.claudeArgs(task, 'repair');
  assert.match(args, /--permission-mode default/);
  assert.match(args, /Edit\(\/scripts\/preview-research-intake.mjs\)/);
  assert.match(args, /git push origin HEAD:refs\/heads\/claude\/af-issue-20/);
  assert.doesNotMatch(args, /Bash\((?:npm|node|bash|sh|python)|bypassPermissions|Write\(|Bash\(git:\*\)/);
  assert.match(queue.claudeArgs(task, 'build'), /npm ci --ignore-scripts/);
  const prompt = queue.promptFor(task, 'repair', makePR());
  assert.match(prompt, /edit-only repair/);
  assert.match(prompt, /Report checks as pending for the new commit/);
  assert.doesNotMatch(prompt, /Run: npm|reproduce and fix/);
  assert.throws(() => queue.claudeArgs(task, 'unknown'));
});
test('event context must name the selected task and current PR revision', () => {
  const event = (eventName, payload = {}) => ({ eventName, payload });
  const pr = makePR();
  assert.equal(queue.eventMatchesTask(event('schedule'), task, pr), true);
  assert.equal(queue.eventMatchesTask(event('workflow_dispatch'), task, pr), true);
  assert.equal(queue.eventMatchesTask(event('issues', { issue: { number: 20 } }), task), true);
  assert.equal(queue.eventMatchesTask(event('issue_comment', { issue: { number: 120, pull_request: {} } }), task, pr), true);
  assert.equal(queue.eventMatchesTask(event('pull_request_review', { pull_request: { number: 120 } }), task, pr), true);
  const run = { head_repository: repo, head_branch: pr.head.ref, head_sha: head };
  assert.equal(queue.eventMatchesTask(event('workflow_run', { workflow_run: run }), task, pr), true);
  for (const e of [event('issues', { issue: { number: 21 } }), event('issues'),
    event('pull_request_review', { pull_request: { number: 121 } }),
    event('issue_comment', { issue: { number: 121, pull_request: {} } }),
    event('workflow_run', { workflow_run: { ...run, head_sha: 'b'.repeat(40) } }),
    event('workflow_run', { workflow_run: { ...run, head_repository: { full_name: 'outside/repo' } } })])
    assert.equal(queue.eventMatchesTask(e, task, pr), false);
});
test('PR identity and both sides of a rename must remain in the approved scope', () => {
  const pr = makePR(); const files = [{ filename: task.files[0] }];
  assert.equal(queue.trustedPR(pr, files, task), true);
  for (const change of [{ draft: true }, { base: { ref: 'release' } }, { body: '' },
    { head: { ...pr.head, ref: queue.branchFor(21) } }, { head: { ...pr.head, repo: { full_name: 'outside/repo' } } }])
    assert.equal(queue.trustedPR({ ...pr, ...change }, files, task), false);
  assert.equal(queue.trustedPR(pr, [{ filename: task.files[0], previous_filename: '.github/workflows/secret.yml' }], task), false);
  assert.equal(queue.trustedPR(pr, [], task), false);
});
test('checkpoint parsing cannot reset budgets or accept mismatched task identity', () => {
  const state = started(20);
  assert.deepEqual(queue.parseState(savedBody(state), 20), state);
  for (const change of [{ repairs: -1 }, { repairs: 2 }, { attempts: [] }, { issue: 21 },
    { task: { ...state.task, issue: 21 } }, { contract: 'wrong' }, { head: 'not-a-sha' }])
    assert.throws(() => queue.parseState(savedBody({ ...state, ...change }), 20));
  assert.throws(() => queue.parseState(queue.STATE_MARKER + '\ninvalid', 20));
});
test('only the owner can request one new recovery command', () => {
  const context = { eventName: 'issue_comment', payload: { repository: repo, action: 'created', issue: { number: 20 },
    sender: { login: 'kelly0921', type: 'User' }, comment: { id: 5, body: '/agent retry' } } };
  assert.equal(queue.ownerRetry(context, 20), '5');
  for (const patch of [{ action: 'edited' }, { sender: { login: 'visitor', type: 'User' } },
    { issue: { number: 21 } }, { comment: { id: 5, body: 'quoted /agent retry' } }])
    assert.equal(queue.ownerRetry({ ...context, payload: { ...context.payload, ...patch } }, 20), null);
});
test('new heads, pending reviews and latest failed checks never reuse old approval', () => {
  const ready = { ...started(20), head, ci: 'passed', review: 'clear', phase: 'ready_for_human_review' };
  assert.equal(queue.evaluate(ready, { head: 'b'.repeat(40), ci: 'passed', review: 'pending' }).state.phase, 'awaiting_checks_and_review');
  assert.equal(queue.evaluate(ready, { head, ci: 'pending', review: 'clear' }).state.phase, 'awaiting_checks_and_review');
  assert.equal(queue.evaluate(ready, { head, ci: 'passed', review: 'clear' }).action, 'none');
  assert.equal(queue.evaluate(ready, { head, ci: 'failed', review: 'clear' }).action, 'repair');
});
test('repairs are bounded and a repeated failed head cannot trigger another automatic repair', () => {
  let state = { ...started(20), head, phase: 'awaiting_checks_and_review' };
  let decision = queue.evaluate(state, { head, ci: 'failed', review: 'findings' });
  state = queue.claim(decision.state, task, decision.action, 51, now);
  state.phase = 'awaiting_checks_and_review';
  assert.equal(queue.evaluate(state, { head, ci: 'failed', review: 'findings' }).action, 'none');
  decision = queue.evaluate(state, { head: 'b'.repeat(40), ci: 'passed', review: 'findings' });
  state = queue.claim(decision.state, task, decision.action, 52, now);
  state.phase = 'awaiting_checks_and_review';
  decision = queue.evaluate(state, { head: 'c'.repeat(40), ci: 'failed', review: 'pending' });
  assert.equal(decision.state.phase, 'blocked_repair_limit');
  assert.equal(decision.action, 'none');
  assert.throws(() => queue.claim(state, task, 'repair', 53, now));
});

function harness(issues = [makeIssue()], states = new Map(), prs = new Map()) {
  const listIssues = () => {}; const listComments = () => {}; const listFiles = () => {};
  const outputs = {}; const failures = []; const comments = new Map(); const branches = new Set();
  let commentId = 500;
  for (const [number, state] of states) comments.set(number, [{ id: ++commentId, user: { login: 'github-actions[bot]', type: 'Bot' }, body: savedBody(state) }]);
  const run = pr => ({ id: 5, run_number: 5, run_attempt: 1, name: 'Agent checks', event: 'pull_request',
    head_sha: pr.head.sha, head_branch: pr.head.ref, head_repository: repo, status: 'completed', conclusion: 'success', html_url: 'https://example.test/ci' });
  const github = { rest: {
    issues: { listForRepo: listIssues, listComments, get: async ({ issue_number }) => ({ data: issues.find(i => i.number === issue_number) }),
      createComment: async ({ issue_number, body }) => { const c = { id: ++commentId, user: { login: 'github-actions[bot]', type: 'Bot' }, body }; comments.set(issue_number, [...(comments.get(issue_number) || []), c]); return { data: c }; },
      updateComment: async ({ comment_id, body }) => { for (const cs of comments.values()) { const c = cs.find(c => c.id === comment_id); if (c) c.body = body; } } },
    pulls: { listFiles, list: async ({ head }) => ({ data: [...prs.values()].filter(p => `${repo.full_name.split('/')[0]}:${p.head.ref}` === head) }),
      get: async ({ pull_number }) => ({ data: [...prs.values()].find(p => p.number === pull_number) }) },
    repos: { getBranch: async ({ branch }) => { if (branches.has(branch)) return { data: { name: branch } }; const e = new Error('missing'); e.status = 404; throw e; } },
    actions: { getWorkflowRun: async () => ({ data: { status: 'completed' } }),
      listWorkflowRuns: async ({ head_sha }) => ({ data: { workflow_runs: [...prs.values()].filter(p => p.head.sha === head_sha).map(run) } }) },
  }, paginate: async (method, args) => method === listIssues ? issues.filter(i => i.state === args.state)
    : method === listComments ? comments.get(args.issue_number) || []
    : method === listFiles ? [{ filename: 'scripts/preview-research-intake.mjs' }] : [] };
  const context = { eventName: 'issues', runId: 100, payload: { repository: repo, action: 'opened', issue: { number: 20 }, sender: { login: 'kelly0921', type: 'User' } } };
  const core = { setOutput: (k, v) => { outputs[k] = v; }, setFailed: m => failures.push(m) };
  const read = number => queue.parseState(comments.get(number)?.find(c => c.body.startsWith(queue.STATE_MARKER))?.body, number);
  const review = (pr, result = {}) => comments.set(pr.number, [{ id: 900, user: { login: 'chatgpt-codex-connector[bot]', type: 'Bot' }, html_url: 'https://example.test/review',
    body: `<!-- codex-review-state:v1 ${JSON.stringify({ code_review: { commit_sha: pr.head.sha, status: 'completed', has_any_findings: false, has_unresolved_findings: false, ...result } })} -->` }]);
  return { github, context, core, now, outputs, failures, comments, branches, read, review, prs, issues };
}

test('two approved issues claim only one builder; a later scheduled scan picks the other', async () => {
  const h = harness([makeIssue(20), makeIssue(21)]);
  await queue.prepare(h);
  assert.equal(h.outputs.issue, 20); assert.equal(h.outputs.run_claude, 'true');
  assert.equal(h.read(20).attempts.length, 1); assert.equal(h.read(21), null);
  h.prs.set(20, makePR(20)); h.review(makePR(20));
  await queue.finish(h, 20, 'success');
  h.context.eventName = 'schedule'; h.context.runId = 101;
  await queue.prepare(h);
  assert.equal(h.read(20).phase, 'ready_for_human_review');
  assert.equal(h.outputs.issue, 21); assert.equal(h.read(21).attempts.length, 1);
});
test('untrusted wake-ups and unapproved issues cannot start a model', async () => {
  const h = harness(); h.context.payload.sender.login = 'visitor';
  await queue.prepare(h); assert.equal(h.outputs.run_claude, 'false'); assert.equal(h.comments.size, 0);
  h.context.payload.sender.login = 'kelly0921'; h.issues[0].body = h.issues[0].body.replace('[x]', '[ ]');
  await queue.prepare(h); assert.equal(h.outputs.run_claude, 'false');
});
test('a lost event is reconciled from exact-head provider receipts and replay does not rebuild', async () => {
  const state = { ...started(20), head, phase: 'awaiting_checks_and_review' };
  const pr = makePR(); const h = harness([makeIssue()], new Map([[20, state]]), new Map([[20, pr]])); h.review(pr);
  h.context.eventName = 'schedule';
  await queue.prepare(h); assert.equal(h.read(20).phase, 'ready_for_human_review'); assert.equal(h.outputs.run_claude, 'false');
  const attempts = h.read(20).attempts;
  await queue.prepare(h); assert.deepEqual(h.read(20).attempts, attempts); assert.equal(h.outputs.run_claude, 'false');
});
test('native review pending, spoofed identity and stale head remain unapproved', async () => {
  for (const kind of ['pending', 'spoof', 'stale']) {
    const h = harness([makeIssue()], new Map([[20, { ...started(20), head, phase: 'awaiting_checks_and_review' }]]), new Map([[20, makePR()]]));
    h.review(makePR(), kind === 'pending' ? { status: 'running' } : kind === 'stale' ? { commit_sha: 'b'.repeat(40) } : {});
    if (kind === 'spoof') h.comments.get(120)[0].user = { login: 'visitor', type: 'User' };
    await queue.prepare(h); assert.equal(h.read(20).review, 'pending', kind); assert.equal(h.outputs.run_claude, 'false');
  }
});
test('a newer unfinished CI attempt invalidates older success', async () => {
  const h = harness([], new Map(), new Map([[20, makePR()]])); h.review(makePR());
  h.github.rest.actions.listWorkflowRuns = async () => ({ data: { workflow_runs: [
    { id: 1, run_number: 1, run_attempt: 1, name: 'Agent checks', event: 'pull_request', head_sha: head, head_branch: makePR().head.ref, head_repository: repo, status: 'completed', conclusion: 'success' },
    { id: 2, run_number: 2, run_attempt: 1, name: 'Agent checks', event: 'pull_request', head_sha: head, head_branch: makePR().head.ref, head_repository: repo, status: 'in_progress', conclusion: null },
  ] } });
  assert.equal((await queue.receiptsFor(h.github, makePR())).ci, 'pending');
});
test('changing the frozen contract blocks work instead of expanding permissions', async () => {
  const h = harness([makeIssue()], new Map([[20, { ...started(20), phase: 'awaiting_checks_and_review' }]]));
  h.issues[0].body = h.issues[0].body.replace('scripts/preview-research-intake.mjs', 'src/main.js');
  await queue.prepare(h); assert.equal(h.read(20).phase, 'blocked_contract_changed'); assert.equal(h.outputs.run_claude, 'false');
  await assert.rejects(queue.assertClaim(h, 20));
});
test('removing approval pauses future steps and fails the pre-model claim check', async () => {
  const h = harness([makeIssue()], new Map([[20, started(20)]]));
  h.issues[0].body = h.issues[0].body.replace('[x]', '[ ]');
  await queue.prepare(h); assert.equal(h.read(20).phase, 'paused'); assert.equal(h.outputs.run_claude, 'false');
  await assert.rejects(queue.assertClaim(h, 20));
});
test('partial remote work, out-of-scope files and a closed PR are never overwritten', async () => {
  const h = harness(); h.branches.add(queue.branchFor(20));
  await queue.prepare(h); assert.equal(h.read(20).phase, 'blocked_existing_work'); assert.equal(h.outputs.run_claude, 'false');
  h.prs.set(20, { ...makePR(), draft: true });
  await queue.prepare(h); assert.equal(h.read(20).phase, 'blocked_pr_scope');
  h.prs.set(20, { ...makePR(), state: 'closed', merged: true });
  await queue.prepare(h); assert.equal(h.read(20).phase, 'completed'); assert.equal(h.outputs.run_claude, 'false');
});
test('daily cap counts closed tasks and releases a queued initial build the next day', async () => {
  const finished = number => { let s = started(number); s = queue.claim(s, s.task, 'build', 51, now); s = queue.claim(s, s.task, 'build', 52, now); return s; };
  const issues = [{ ...makeIssue(18), state: 'closed' }, { ...makeIssue(19), state: 'closed' }, makeIssue(20)];
  const h = harness(issues, new Map([[18, finished(18)], [19, finished(19)]]));
  await queue.prepare(h); assert.equal(h.read(20).phase, 'paused_daily_budget'); assert.equal(h.outputs.run_claude, 'false');
  h.now = new Date('2026-12-30T00:01:00Z');
  await queue.prepare(h); assert.equal(h.outputs.run_claude, 'true'); assert.equal(h.read(20).attempts.length, 1);
});
test('timed-out claims require explicit owner recovery, preserve history and spend one repair', async () => {
  const h = harness([makeIssue()], new Map([[20, started(20)]]));
  await queue.prepare(h); assert.equal(h.read(20).phase, 'blocked_stalled_run'); assert.equal(h.outputs.run_claude, 'false');
  h.context.eventName = 'issue_comment'; h.context.runId = 101;
  Object.assign(h.context.payload, { action: 'created', issue: { number: 20 }, comment: { id: 9, body: '/agent retry' } });
  await queue.prepare(h); assert.equal(h.outputs.run_claude, 'true'); assert.equal(h.read(20).repairs, 1); assert.equal(h.read(20).attempts.length, 2);
  await queue.finish(h, 20, 'failure');
  h.context.runId = 102;
  await queue.prepare(h); assert.equal(h.outputs.run_claude, 'false'); assert.equal(h.read(20).repairs, 1);
});
test('active runs and partial branches prevent recovery', async () => {
  for (const kind of ['active', 'branch']) {
    const h = harness([makeIssue()], new Map([[20, { ...started(20), phase: 'blocked_builder' }]]));
    h.context.eventName = 'issue_comment'; Object.assign(h.context.payload, { action: 'created', issue: { number: 20 }, comment: { id: 9, body: '/agent retry' } });
    if (kind === 'active') h.github.rest.actions.getWorkflowRun = async () => ({ data: { status: 'in_progress' } });
    else h.branches.add(queue.branchFor(20));
    await queue.prepare(h); assert.equal(h.outputs.run_claude, 'false'); assert.equal(h.read(20).repairs, 0);
  }
});
test('a successful repair must produce a new in-scope revision', async () => {
  let s = { ...started(20), head }; s = queue.claim(s, task, 'repair', 51, now);
  const h = harness([makeIssue()], new Map([[20, s]]), new Map([[20, makePR()]]));
  h.context.runId = 51;
  await queue.finish(h, 20, 'success'); assert.equal(h.read(20).phase, 'blocked_no_new_revision'); assert.equal(h.failures.length, 1);
  h.prs.get(20).head.sha = 'b'.repeat(40);
  await queue.finish(h, 20, 'success'); assert.equal(h.read(20).phase, 'awaiting_checks_and_review'); assert.equal(h.read(20).review, 'pending');
});

test('approval recheck and finisher are bound to the run that claimed the task', async () => {
  const h = harness([makeIssue()], new Map([[20, started(20)]]));
  await assert.rejects(queue.assertClaim(h, 20));
  await assert.rejects(queue.finish(h, 20, 'success'));
  assert.equal(h.read(20).attempts.length, 1);
  h.context.runId = 50;
  await queue.assertClaim(h, 20);
});
test('an unrelated PR wake-up defers a repair without spending capacity; schedule can claim it', async () => {
  const state = { ...started(20), head, phase: 'awaiting_checks_and_review' };
  const h = harness([makeIssue()], new Map([[20, state]]), new Map([[20, makePR()]]));
  h.review(makePR(), { has_any_findings: true, has_unresolved_findings: true });
  h.context.eventName = 'pull_request_review'; h.context.payload.pull_request = { number: 121 };
  await queue.prepare(h);
  assert.equal(h.outputs.run_claude, 'false');
  assert.equal(h.read(20).phase, 'queued_for_matching_event');
  assert.equal(h.read(20).repairs, 0);
  h.context.eventName = 'schedule';
  await queue.prepare(h);
  assert.equal(h.outputs.run_claude, 'true');
  assert.equal(h.outputs.operation, 'repair');
  assert.equal(h.outputs.expected_head, head);
  assert.doesNotMatch(h.outputs.claude_args, /Bash\(npm/);
  assert.equal(h.read(20).repairs, 1);
});
test('repair recheck rejects head movement, scope changes and mismatched event context', async () => {
  const state = queue.claim({ ...started(20), head }, task, 'repair', 51, now);
  const h = harness([makeIssue()], new Map([[20, state]]), new Map([[20, makePR()]]));
  h.context.runId = 51; h.context.eventName = 'schedule';
  await queue.assertClaim(h, 20);
  h.prs.get(20).head.sha = 'b'.repeat(40);
  await assert.rejects(queue.assertClaim(h, 20), /revision or scope changed/);
  h.prs.get(20).head.sha = head;
  h.prs.get(20).draft = true;
  await assert.rejects(queue.assertClaim(h, 20), /revision or scope changed/);
  h.prs.get(20).draft = false;
  h.context.eventName = 'pull_request_review'; h.context.payload.pull_request = { number: 121 };
  await assert.rejects(queue.assertClaim(h, 20), /Event does not match/);
});
