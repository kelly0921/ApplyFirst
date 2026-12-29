import test from 'node:test';
import assert from 'node:assert/strict';
import pilot from '../tools/agent-pilot.cjs';
const repo = { full_name: 'kelly0921/ApplyFirst' };
const pr = { number: 9, state: 'open', draft: false, base: { ref: 'main' },
  head: { ref: pilot.BRANCH, sha: 'a'.repeat(40), repo }, body: pilot.PR_MARKER };
const start = { kind: 'build', key: 'comment:1' };
const buildState = () => pilot.transition(pilot.initialState(), start).state;
const sig = (kind, key, head = pr.head.sha) => ({ kind, key, head });

test('only the repository owner can start the one configured issue', () => {
  const event = { action: 'created', repository: repo, issue: { number: 7 }, sender: { login: 'kelly0921', type: 'User' },
    comment: { id: 1, body: '@claude /applyfirst-pilot' } };
  assert.equal(pilot.signalFor('issue_comment', event)?.kind, 'build');
  for (const change of [{ action: 'edited' }, { issue: { number: 8 } }, { sender: { login: 'visitor', type: 'User' } },
    { repository: { full_name: 'another/repo' } }, { comment: { id: 1, body: 'quoted @claude /applyfirst-pilot' } }]) {
    assert.equal(pilot.signalFor('issue_comment', { ...event, ...change }), null);
  }
});
test('PR identity, fork, draft, path and base guards reject unsafe scope', () => {
  const files = ['scripts/preview-research-intake.mjs'];
  assert.equal(pilot.trustedPR(pr, files), true);
  for (const change of [{ draft: true }, { state: 'closed' }, { body: '' },
    { base: { ref: 'release' } }, { head: { ...pr.head, ref: 'other' } },
    { head: { ...pr.head, repo: { full_name: 'outside/ApplyFirst' } } }]) {
    assert.equal(pilot.trustedPR({ ...pr, ...change }, files), false);
  }
  assert.equal(pilot.trustedPR(pr, ['.github/workflows/agent-checks.yml']), false);
  assert.equal(pilot.trustedPR(pr, []), false);
});
test('replayed starts and follow-up starts never launch a second builder', () => {
  const first = pilot.transition(pilot.initialState(), start);
  assert.equal(first.action, 'build');
  assert.equal(pilot.transition(first.state, start).action, 'none');
  assert.equal(pilot.transition(first.state, { ...start, key: 'comment:2' }).action, 'none');
});
test('old CI cannot qualify a new head; unrelated workflows and forks are ignored', () => {
  const workflow_run = { id: 3, run_attempt: 1, name: 'Agent checks', event: 'pull_request', status: 'completed',
    conclusion: 'success', head_branch: pilot.BRANCH, head_repository: repo, head_sha: pr.head.sha };
  const payload = { repository: repo, workflow_run };
  assert.equal(pilot.signalFor('workflow_run', payload, pr).kind, 'ci_pass');
  for (const change of [{ head_sha: 'b'.repeat(40) }, { name: 'Other checks' }, { event: 'push' },
    { conclusion: 'skipped' }, { head_repository: { full_name: 'outside/repo' } }]) {
    assert.equal(pilot.signalFor('workflow_run', { ...payload, workflow_run: { ...workflow_run, ...change } }, pr), null);
  }
});
test('review identity and exact head are required; summary comments cannot clear a head', () => {
  const review = { id: 4, commit_id: pr.head.sha, state: 'commented', body: 'No high-priority findings.', user: { login: pilot.CODEX, type: 'Bot' } };
  const payload = { repository: repo, sender: { login: pilot.CODEX }, review };
  assert.equal(pilot.signalFor('pull_request_review', payload, pr).kind, 'review_clear');
  assert.equal(pilot.signalFor('pull_request_review', { ...payload, review: { ...review, commit_id: 'old' } }, pr), null);
  assert.equal(pilot.signalFor('pull_request_review', { ...payload, sender: { login: 'visitor' } }, pr), null);
  assert.equal(pilot.signalFor('issue_comment', { ...payload, comment: review }, pr), null);
  assert.equal(pilot.signalFor('pull_request_review', payload, pr, [{ body: '[P1] Regression' }]).kind, 'review_findings');
  assert.equal(pilot.signalFor('pull_request_review', { ...payload, review: { ...review, state: 'dismissed' } }, pr).kind, 'review_received');
});
test('ready requires both CI and review on the same current head', () => {
  const s1 = pilot.transition(buildState(), sig('ci_pass', 'ci:1')).state;
  assert.notEqual(s1.phase, 'ready_for_human_review');
  const s2 = pilot.transition(s1, sig('review_clear', 'review:1')).state;
  assert.equal(s2.phase, 'ready_for_human_review');
  const newer = pilot.transition(s2, sig('ci_pass', 'ci:2', 'b'.repeat(40))).state;
  assert.equal(newer.review, 'pending');
  assert.notEqual(newer.phase, 'ready_for_human_review');
});
test('repair is once per failed revision and at most twice for the pilot', () => {
  let result = pilot.transition(buildState(), sig('ci_fail', 'ci:1'));
  assert.equal(result.action, 'repair');
  result = pilot.transition(result.state, sig('review_findings', 'review:1'));
  assert.equal(result.action, 'none');
  assert.equal(result.state.repairs, 1);
  result = pilot.transition(result.state, sig('ci_fail', 'ci:2', 'b'.repeat(40)));
  assert.equal(result.action, 'repair');
  result = pilot.transition(result.state, sig('ci_fail', 'ci:3', 'c'.repeat(40)));
  assert.equal(result.action, 'none');
  assert.equal(result.state.phase, 'blocked_repair_limit');
  assert.equal(result.state.repairs, 2);
});
test('out-of-order/replayed receipts and unclassified reviews never manufacture completion', () => {
  assert.equal(pilot.transition(pilot.initialState(), sig('ci_pass', 'ci:1')).changed, false);
  const first = pilot.transition(buildState(), sig('ci_fail', 'ci:1'));
  assert.equal(pilot.transition(first.state, sig('ci_fail', 'ci:1')).changed, false);
  const received = pilot.transition(first.state, sig('review_received', 'review:1'));
  assert.notEqual(received.state.phase, 'ready_for_human_review');
});
test('invalid checkpoints fail closed instead of resetting the repair budget', () => {
  assert.equal(pilot.parseState('unrelated comment'), null);
  assert.throws(() => pilot.parseState(pilot.MARKER + '\nnot JSON'));
  const body = s => `${pilot.MARKER}\n\`\`\`json\n${JSON.stringify(s)}\n\`\`\``;
  assert.deepEqual(pilot.parseState(body(buildState())), buildState());
  assert.throws(() => pilot.parseState(body({ ...buildState(), repairs: -1 })));
  assert.throws(() => pilot.parseState(body({ ...buildState(), issue: 8 })));
});

test('coalesced events reconcile the latest current-head CI and review receipts', async () => {
  const run = { id: 5, run_number: 5, run_attempt: 2, name: 'Agent checks', event: 'pull_request', status: 'completed',
    conclusion: 'success', head_branch: pilot.BRANCH, head_repository: repo, head_sha: pr.head.sha };
  const review = { id: 8, commit_id: pr.head.sha, state: 'approved', body: '', user: { login: pilot.CODEX, type: 'Bot' } };
  const listReviews = () => {};
  const listCommentsForReview = () => {};
  const github = { rest: { actions: { listWorkflowRuns: async () => ({ data: { workflow_runs: [
    { ...run, id: 4, run_number: 4, conclusion: 'failure' }, run,
  ] } }) }, pulls: { listReviews, listCommentsForReview }, issues: { listComments: () => {} } },
  paginate: async method => method === listReviews ? [{ ...review, id: 7, commit_id: 'old' }, review] : [] };
  const signals = await pilot.latestSignals(github, pr);
  assert.deepEqual(signals.map(s => s.kind), ['ci_pass', 'review_clear']);
  const result = signals.reduce((s, event) => pilot.transition(s, event).state, buildState());
  assert.equal(result.phase, 'ready_for_human_review');
  assert.equal(result.repairs, 0);
});

test('a newer unfinished CI attempt does not reuse an older passing receipt', async () => {
  const listReviews = () => {};
  const github = { rest: { actions: { listWorkflowRuns: async () => ({ data: { workflow_runs: [
    { id: 1, run_number: 1, run_attempt: 1, status: 'completed', conclusion: 'success' },
    { id: 2, run_number: 2, run_attempt: 1, status: 'in_progress', head_sha: pr.head.sha, head_repository: repo },
  ] } }) }, pulls: { listReviews }, issues: { listComments: () => {} } }, paginate: async () => [] };
  const signals = await pilot.latestSignals(github, pr);
  assert.equal(signals[0].kind, 'ci_pending');
  let state = pilot.transition(buildState(), sig('ci_pass', 'ci:old')).state;
  state = pilot.transition(state, signals[0]).state;
  state = pilot.transition(state, sig('review_clear', 'review:new')).state;
  assert.notEqual(state.phase, 'ready_for_human_review');
});

test('versioned native Codex summaries bind clean results and pending resets to a head', () => {
  const comment = result => ({ id: 20, user: { login: pilot.CODEX, type: 'Bot' },
    body: `<!-- codex-review-state:v1 ${JSON.stringify({ code_review: result })} -->` });
  const receipt = { commit_sha: pr.head.sha, status: 'completed', has_any_findings: false, has_unresolved_findings: false };
  const clean = pilot.summarySignal(comment(receipt), pr);
  assert.equal(clean.kind, 'review_clear');
  assert.equal(pilot.summarySignal(comment({ ...receipt, commit_sha: 'old' }), pr), null);
  assert.equal(pilot.summarySignal({ ...comment(receipt), user: { login: 'visitor', type: 'User' } }, pr), null);
  assert.equal(pilot.summarySignal(comment({ ...receipt, status: 'running' }), pr).kind, 'review_pending');
  assert.equal(pilot.summarySignal(comment({ ...receipt, has_any_findings: true, has_unresolved_findings: true }), pr).kind, 'review_findings');
  const payload = { action: 'edited', repository: repo, issue: { number: pr.number, pull_request: {} }, sender: { login: pilot.CODEX }, comment: comment(receipt) };
  assert.equal(pilot.signalFor('issue_comment', payload, pr).kind, 'review_clear');
});

function harness(state, currentPR = pr) {
  const saved = { id: 90, user: { login: 'github-actions[bot]' },
    body: `${pilot.MARKER}\n\`\`\`json\n${JSON.stringify(state)}\n\`\`\`` };
  const outputs = {}; const failures = [];
  const listComments = () => {}; const listFiles = () => {}; const listReviews = () => {};
  const run = { id: 50, run_number: 50, run_attempt: 1, name: 'Agent checks', event: 'pull_request',
    status: 'completed', conclusion: 'success', head_branch: pilot.BRANCH,
    head_repository: repo, head_sha: currentPR.head.sha };
  const summary = { id: 60, user: { login: pilot.CODEX, type: 'Bot' },
    body: `<!-- codex-review-state:v1 ${JSON.stringify({ code_review: { commit_sha: currentPR.head.sha,
      status: 'completed', has_any_findings: false, has_unresolved_findings: false } })} -->` };
  const github = { rest: {
    issues: { listComments, get: async () => ({ data: { state: 'open', user: { login: 'kelly0921' }, body: '<!-- applyfirst-agent-pilot:v1 -->' } }),
      updateComment: async ({ body }) => { saved.body = body; } },
    pulls: { listFiles, listReviews, list: async () => ({ data: [currentPR] }), get: async () => ({ data: currentPR }) },
    actions: { listWorkflowRuns: async () => ({ data: { workflow_runs: [run] } }) },
  }, paginate: async (method, params) => method === listComments ? params.issue_number === 7 ? [saved] : [summary]
    : method === listFiles ? [{ filename: 'scripts/preview-research-intake.mjs' }] : [] };
  const context = { eventName: 'issue_comment', runId: 123, payload: { action: 'created', repository: repo,
    issue: { number: 555 }, sender: { login: 'kelly0921', type: 'User' }, comment: { id: 999, body: 'Unrelated discussion' } } };
  const core = { setOutput: (k, v) => { outputs[k] = v; }, setFailed: m => failures.push(m) };
  return { github, context, core, saved, outputs, failures, summary };
}

test('a surviving unrelated event reconciles the started pilot instead of dropping its receipts', async () => {
  const h = harness(buildState());
  await pilot.prepare(h);
  assert.equal(pilot.parseState(h.saved.body).phase, 'ready_for_human_review');
  assert.equal(h.outputs.run_claude, 'false');
});

test('unrelated events cannot start an unclaimed pilot', async () => {
  const h = harness(pilot.initialState());
  await pilot.prepare(h);
  assert.equal(pilot.parseState(h.saved.body).started, false);
  assert.equal(h.outputs.run_claude, 'false');
});

test('same-head repairs block explicitly without losing earlier receipts', async () => {
  let state = pilot.transition(buildState(), sig('ci_pass', 'ci:50:1')).state;
  state = pilot.transition(state, sig('review_findings', 'review:51')).state;
  const h = harness(state);
  await pilot.finish(h, 'success');
  const after = pilot.parseState(h.saved.body);
  assert.equal(after.phase, 'blocked_no_new_revision');
  assert.equal(after.ci, 'passed');
  assert.deepEqual(after.events, state.events);
  assert.equal(h.failures.length, 1);
});

test('current native summary supersedes old findings and timestamps separate repeat reviews', async () => {
  const h = harness(buildState());
  h.github.paginate = ((original) => async (method, params) => {
    if (method === h.github.rest.pulls.listReviews) throw new Error('Superseded review must not be used');
    return original(method, params);
  })(h.github.paginate);
  const signals = await pilot.latestSignals(h.github, pr);
  assert.deepEqual(signals.map(s => s.kind), ['ci_pass', 'review_clear']);
  const first = pilot.summarySignal({ ...h.summary, updated_at: '2026-12-29T18:00:00Z' }, pr);
  const next = pilot.summarySignal({ ...h.summary, updated_at: '2026-12-29T18:05:00Z' }, pr);
  assert.notEqual(first.key, next.key);
});

test('owner recovery preserves the first attempt and consumes the existing repair budget', () => {
  const retry = { kind: 'build_retry', key: 'comment:recover1' };
  const blocked = { ...buildState(), phase: 'blocked_builder_or_scope', runUrl: 'https://github.com/kelly0921/ApplyFirst/actions/runs/123' };
  let result = pilot.transition(blocked, retry);
  assert.equal(result.action, 'build');
  assert.equal(result.state.repairs, 1);
  assert.deepEqual(result.state.recoveryRuns, [blocked.runUrl]);
  assert.ok(result.state.events.includes(start.key));
  assert.equal(pilot.transition(result.state, retry).action, 'none');
  assert.equal(pilot.transition(result.state, { ...retry, key: 'while-active' }).action, 'none');
  result = pilot.transition({ ...result.state, phase: 'blocked_builder_or_scope' }, { ...retry, key: 'comment:recover2' });
  assert.equal(result.state.repairs, 2);
  assert.equal(pilot.transition({ ...result.state, phase: 'blocked_builder_or_scope' }, { ...retry, key: 'comment:recover3' }).action, 'none');
  assert.equal(pilot.transition({ ...blocked, head: pr.head.sha }, retry).action, 'none');
  assert.equal(pilot.transition(pilot.initialState(), retry).action, 'none');
  const payload = { action: 'created', repository: repo, issue: { number: 7 }, sender: { login: 'kelly0921', type: 'User' }, comment: { id: 70, body: '@claude /applyfirst-pilot-recover' } };
  assert.equal(pilot.signalFor('issue_comment', payload).kind, 'build_retry');
  assert.equal(pilot.signalFor('issue_comment', { ...payload, sender: { login: 'visitor', type: 'User' } }), null);
  assert.equal(pilot.signalFor('issue_comment', { ...payload, action: 'edited' }), null);
});

function recoveryHarness() {
  const h = harness({ ...buildState(), phase: 'blocked_builder_or_scope', runUrl: 'https://github.com/kelly0921/ApplyFirst/actions/runs/123' });
  h.context.payload.issue.number = 7;
  h.context.payload.comment.body = '@claude /applyfirst-pilot-recover';
  h.github.rest.pulls.list = async () => ({ data: [] });
  h.github.rest.actions.getWorkflowRun = async () => ({ data: { status: 'completed' } });
  h.github.rest.repos = { getBranch: async () => { const e = new Error('Not found'); e.status = 404; throw e; } };
  return h;
}

test('recovery verifies the prior run ended and no partial remote branch exists before claiming work', async () => {
  const h = recoveryHarness();
  await pilot.prepare(h);
  assert.equal(h.outputs.run_claude, 'true');
  assert.equal(h.outputs.operation, 'build');
  assert.equal(pilot.parseState(h.saved.body).repairs, 1);
  for (const kind of ['active', 'branch', 'api_error']) {
    const blocked = recoveryHarness();
    if (kind === 'active') blocked.github.rest.actions.getWorkflowRun = async () => ({ data: { status: 'in_progress' } });
    if (kind === 'branch') blocked.github.rest.repos.getBranch = async () => ({ data: { name: pilot.BRANCH } });
    if (kind === 'api_error') blocked.github.rest.repos.getBranch = async () => { const e = new Error('Forbidden'); e.status = 403; throw e; };
    await assert.rejects(pilot.prepare(blocked));
    assert.equal(blocked.outputs.run_claude, 'false');
    assert.equal(pilot.parseState(blocked.saved.body).repairs, 0);
  }
});

test('an existing pilot PR prevents initial-build recovery', async () => {
  const h = recoveryHarness();
  h.github.rest.pulls.list = async () => ({ data: [pr] });
  h.github.rest.actions.getWorkflowRun = async () => { throw new Error('Must not recover when PR exists'); };
  await pilot.prepare(h);
  assert.equal(h.outputs.run_claude, 'false');
  assert.equal(pilot.parseState(h.saved.body).repairs, 0);
});

test('builder diagnostics expose only counts and fixed tool names, never transcript or inputs', () => {
  const secret = 'private-value-that-must-not-appear';
  const result = pilot.summarizeExecution([{ type: 'assistant', message: secret }, { type: 'result', num_turns: 17,
    result: secret, permission_denials: [{ tool_name: 'Edit', tool_input: { file_path: secret, text: secret } },
      { tool_name: 'Bash', tool_input: { command: secret } }, { tool_name: secret }] }]);
  assert.deepEqual(result, { available: true, permissionDenials: 3, deniedTools: { Edit: 1, Bash: 1, other: 1 }, turns: 17 });
  assert.equal(JSON.stringify(result).includes(secret), false);
  assert.deepEqual(pilot.summarizeExecution({ result: secret }), { available: false });
});
