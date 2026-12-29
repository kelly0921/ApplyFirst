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
  const event = { repository: repo, issue: { number: 7 }, sender: { login: 'kelly0921', type: 'User' },
    comment: { id: 1, body: '@claude /applyfirst-pilot' } };
  assert.equal(pilot.signalFor('issue_comment', event)?.kind, 'build');
  for (const change of [{ issue: { number: 8 } }, { sender: { login: 'visitor', type: 'User' } },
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
  ] } }) }, pulls: { listReviews, listCommentsForReview } },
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
  ] } }) }, pulls: { listReviews } }, paginate: async () => [] };
  const signals = await pilot.latestSignals(github, pr);
  assert.equal(signals[0].kind, 'ci_pending');
  let state = pilot.transition(buildState(), sig('ci_pass', 'ci:old')).state;
  state = pilot.transition(state, signals[0]).state;
  state = pilot.transition(state, sig('review_clear', 'review:new')).state;
  assert.notEqual(state.phase, 'ready_for_human_review');
});
