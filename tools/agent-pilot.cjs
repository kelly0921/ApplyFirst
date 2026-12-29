// Trusted controller: execute this file from main, never from a PR checkout.
const REPOSITORY = 'kelly0921/ApplyFirst';
const ISSUE = 7;
const BRANCH = 'claude/af-issue-7';
const MARKER = '<!-- applyfirst-pilot-state:v1 -->';
const PR_MARKER = '<!-- applyfirst-agent-task:7 -->';
const CODEX = 'chatgpt-codex-connector[bot]';
const FILES = new Set([
  'scripts/preview-research-intake.mjs',
  'scripts/test-research-intake-preview.mjs',
  'scripts/test-research-intake-cli.mjs',
  'docs/NOTION_RESEARCH_INTAKE.md',
]);

function initialState() {
  return { version: 1, issue: ISSUE, started: false, repairs: 0, head: null,
    ci: 'pending', review: 'pending', phase: 'queued', events: [] };
}
function parseState(body) {
  if (!body?.startsWith(MARKER)) return null;
  const match = body.match(/```json\n([\s\S]*?)\n```/);
  if (!match) throw new Error('Malformed pilot checkpoint; stop for recovery.');
  const s = JSON.parse(match[1]);
  if (s.version !== 1 || s.issue !== ISSUE || typeof s.started !== 'boolean' ||
      !Number.isInteger(s.repairs) || s.repairs < 0 || s.repairs > 2 ||
      !Array.isArray(s.events) || s.events.length > 100 ||
      s.events.some(x => typeof x !== 'string' || x.length > 200)) {
    throw new Error('Invalid pilot checkpoint; stop for recovery.');
  }
  return s;
}
function trustedPR(pr, filenames) {
  return pr?.state === 'open' && !pr.draft && pr.base?.ref === 'main' &&
    pr.head?.repo?.full_name === REPOSITORY && pr.head?.ref === BRANCH &&
    pr.body?.includes(PR_MARKER) && filenames.length > 0 &&
    filenames.every(p => FILES.has(p));
}
function summarySignal(comment, pr) {
  if (comment?.user?.login !== CODEX || comment.user.type !== 'Bot') return null;
  const match = comment.body?.match(/<!-- codex-review-state:v1 (\{[^\n]*\}) -->/);
  if (!match) return null;
  let result;
  try { result = JSON.parse(match[1]).code_review; } catch { return null; }
  if (result?.commit_sha !== pr.head.sha) return null;
  const completed = result.status === 'completed';
  const clean = completed && result.has_any_findings === false && result.has_unresolved_findings === false;
  const findings = completed && result.has_unresolved_findings === true;
  return { kind: findings ? 'review_findings' : clean ? 'review_clear' : 'review_pending',
    key: `summary:${comment.id}:${comment.updated_at || ''}:${result.commit_sha}:${result.status}:${result.has_any_findings}:${result.has_unresolved_findings}`,
    head: pr.head.sha, url: comment.html_url };
}
function signalFor(event, payload, pr, reviewComments = []) {
  if (payload.repository?.full_name !== REPOSITORY) return null;
  if (event === 'issue_comment' && !payload.issue?.pull_request) {
    if (payload.action !== 'created' || payload.issue?.number !== ISSUE || payload.sender?.login !== 'kelly0921' ||
        payload.sender?.type !== 'User') return null;
    const command = payload.comment?.body?.trim();
    if (!['@claude /applyfirst-pilot', '@claude /applyfirst-pilot-recover'].includes(command)) return null;
    return { kind: command.endsWith('-recover') ? 'build_retry' : 'build', key: `comment:${payload.comment.id}` };
  }
  if (!pr) return null;
  if (event === 'workflow_run') {
    const run = payload.workflow_run;
    if (run?.name !== 'Agent checks' || run.event !== 'pull_request' ||
        run.status !== 'completed' || run.head_branch !== BRANCH ||
        run.head_repository?.full_name !== REPOSITORY || run.head_sha !== pr.head.sha ||
        !['success', 'failure', 'timed_out', 'cancelled'].includes(run.conclusion)) return null;
    return { kind: run.conclusion === 'success' ? 'ci_pass' : 'ci_fail',
      key: `ci:${run.id}:${run.run_attempt}`, head: pr.head.sha,
      url: run.html_url };
  }
  const reviewEvent = event === 'pull_request_review';
  if (!reviewEvent && event !== 'issue_comment') return null;
  const receipt = reviewEvent ? payload.review : payload.comment;
  if (receipt?.user?.login !== CODEX || receipt.user.type !== 'Bot' ||
      payload.sender?.login !== CODEX) return null;
  // Plain prose cannot clear a head. The native versioned summary receipt can
  // identify one explicitly; this format was observed on setup PR #8.
  if (!reviewEvent) return summarySignal(receipt, pr);
  if (receipt.commit_id !== pr.head.sha) return null;
  const text = [receipt.body || '', ...reviewComments.map(x => x.body || '')].join('\n');
  if (receipt.state === 'dismissed') return { kind: 'review_received', key: `review:${receipt.id}:dismissed`, head: pr.head.sha };
  const findings = receipt.state === 'changes_requested' || /\bP[01]\b/.test(text);
  const clean = /didn['’]t find any major issues|no (?:actionable|major|high-priority) (?:issues|findings)|no findings/i.test(text);
  return { kind: findings ? 'review_findings' : clean || receipt.state === 'approved' ? 'review_clear' : 'review_received',
    key: `review:${receipt.id}`, head: pr.head.sha, url: receipt.html_url };
}
function transition(previous, signal) {
  const state = structuredClone(previous);
  if (!signal || state.events.includes(signal.key)) return { state, action: 'none', changed: false };
  if (signal.kind === 'build' && state.started) return { state, action: 'none', changed: false };
  if (signal.kind !== 'build' && !state.started) return { state, action: 'none', changed: false };
  if (signal.kind === 'build_retry' && (state.phase !== 'blocked_builder_or_scope' || state.head || state.repairs >= 2)) {
    return { state, action: 'none', changed: false };
  }
  state.events = [...state.events, signal.key].slice(-100);
  if (signal.head && signal.head !== state.head) {
    state.head = signal.head; state.ci = 'pending'; state.review = 'pending';
    state.repairHead = null;
  }
  state.receipt = signal.url || null;
  let action = 'none';
  if (signal.kind === 'build' || signal.kind === 'build_retry') {
    if (signal.kind === 'build_retry') {
      state.repairs += 1;
      state.recoveryRuns = [...(state.recoveryRuns || []), state.runUrl].slice(-2);
    }
    state.started = true; state.phase = 'building'; action = 'build';
  } else {
    if (signal.kind === 'ci_pass') state.ci = 'passed';
    if (signal.kind === 'ci_pending') state.ci = 'pending';
    if (signal.kind === 'ci_fail') state.ci = 'failed';
    if (signal.kind === 'review_clear') state.review = 'no_high_priority_findings';
    if (signal.kind === 'review_findings') state.review = 'findings';
    if (signal.kind === 'review_received') state.review = 'needs_classification';
    if (signal.kind === 'review_pending') state.review = 'pending';
    if (['ci_fail', 'review_findings'].includes(signal.kind)) {
      if (state.repairHead === state.head) {
        state.phase = 'awaiting_new_revision';
      } else if (state.repairs >= 2) {
        state.phase = 'blocked_repair_limit';
      } else {
        state.repairs += 1; state.repairHead = state.head;
        state.phase = 'repairing'; action = 'repair';
      }
    } else {
      state.phase = state.ci === 'passed' && state.review === 'no_high_priority_findings'
        ? 'ready_for_human_review' : 'awaiting_checks_and_review';
    }
  }
  return { state, action, changed: true };
}
function promptFor(action, pr) {
  const target = pr ? `Continue PR #${pr.number} on its existing branch ${BRANCH}.` :
    `Implement issue #${ISSUE} on branch ${BRANCH}. Open a non-draft pull request against main.`;
  return `You are the builder for the bounded ApplyFirst collaboration pilot. ${target}
Read AGENTS.md, docs/ai/automatic-pilot.md and issue #${ISSUE}, including the controller checkpoint.
Use Read/Glob/Grep for local inspection and Edit/Write for the four allowed files. File permissions use working-directory-rooted Edit rules. Run approved shell commands directly, without cd prefixes, wrappers or shell scripts. Do not request broader permissions.
${action === 'repair' ? 'Read current CI logs and Codex review findings for the current PR head; reproduce and repair supported failures. Do not fix unrelated issues.' : 'Implement only the issue acceptance criteria.'}
Change only these files: ${[...FILES].join(', ')}.
Preserve default output and all offline/no-delivery constraints. Do not change workflow files, agent settings, dependencies, credentials, production systems or notifications.
Run node --test scripts/test-research-intake-cli.mjs if that test is added, npm run research:intake:test, and npm run agent:check. Record actual results.
Commit and push with exactly: git push origin HEAD:refs/heads/${BRANCH}. The PR body MUST include the literal marker ${PR_MARKER} and link issue #${ISSUE}, scope and verification. Keep exactly one PR for this branch.
The pilot uses native Codex review. Do not request another model yourself or repeatedly post review requests. Stop at the updated PR. Do not merge, close the issue, deploy, or send student messages.
If blocked, stop and give a short factual final result without secrets or private reasoning. The trusted controller records the blocked checkpoint.`;
}
const args = { owner: 'kelly0921', repo: 'ApplyFirst' };
async function readState(github) {
  const comments = await github.paginate(github.rest.issues.listComments, { ...args, issue_number: ISSUE, per_page: 100 });
  const saved = comments.filter(c => c.user.login === 'github-actions[bot]' && c.body.startsWith(MARKER));
  if (saved.length > 1) throw new Error('Multiple pilot checkpoints; reconcile before continuing.');
  return { comment: saved[0], state: saved[0] ? parseState(saved[0].body) : initialState() };
}
async function saveState(github, comment, state, context) {
  state.updatedAt = new Date().toISOString();
  state.runUrl = `https://github.com/${REPOSITORY}/actions/runs/${context.runId}`;
  const body = `${MARKER}\n## Automatic pilot checkpoint\n\nPhase: **${state.phase}**. Automatic repairs used: ${state.repairs}/2.\n\n\`\`\`json\n${JSON.stringify(state, null, 2)}\n\`\`\`\n\nThis records workflow evidence, not deployment or delivery. Native Codex review does not replace tests or a human merge decision.`;
  if (comment) await github.rest.issues.updateComment({ ...args, comment_id: comment.id, body });
  else await github.rest.issues.createComment({ ...args, issue_number: ISSUE, body });
}
async function pilotPR(github) {
  const { data } = await github.rest.pulls.list({ ...args, state: 'open', head: `kelly0921:${BRANCH}`, base: 'main', per_page: 100 });
  if (data.length > 1) throw new Error('Multiple pilot PRs; reconcile before continuing.');
  return data[0] || null;
}
async function checkedPR(github, number) {
  const { data: pr } = await github.rest.pulls.get({ ...args, pull_number: number });
  const files = await github.paginate(github.rest.pulls.listFiles, { ...args, pull_number: number, per_page: 100 });
  return trustedPR(pr, files.map(f => f.filename)) ? pr : null;
}
async function latestSignals(github, pr) {
  // GitHub concurrency can replace a pending event. Reconcile current provider
  // receipts on every wake-up instead of relying on event delivery order.
  const signals = [];
  const { data } = await github.rest.actions.listWorkflowRuns({ ...args,
    workflow_id: 'agent-checks.yml', head_sha: pr.head.sha, event: 'pull_request', per_page: 100 });
  const latest = [...data.workflow_runs].sort((a, b) => b.run_number - a.run_number || b.run_attempt - a.run_attempt)[0];
  if (latest) {
    const signal = signalFor('workflow_run', { repository: { full_name: REPOSITORY }, workflow_run: latest }, pr);
    if (signal) signals.push(signal);
    else if (latest.head_sha === pr.head.sha && latest.head_repository?.full_name === REPOSITORY) {
      signals.push({ kind: 'ci_pending', key: `ci:${latest.id}:${latest.run_attempt}:${latest.status}:${latest.conclusion || ''}`, head: pr.head.sha });
    }
  }
  const comments = await github.paginate(github.rest.issues.listComments, { ...args, issue_number: pr.number, per_page: 100 });
  const summaries = comments.map(comment => ({ comment, signal: summarySignal(comment, pr) }))
    .filter(x => x.signal).sort((a, b) => b.comment.id - a.comment.id);
  // A current native summary supersedes older inline reviews, including while
  // a new review is running. Never start repair from superseded findings.
  if (summaries[0]) return [...signals, summaries[0].signal];
  const reviews = await github.paginate(github.rest.pulls.listReviews, { ...args, pull_number: pr.number, per_page: 100 });
  const latestReview = reviews.filter(r => r.user.login === CODEX && r.commit_id === pr.head.sha)
    .sort((a, b) => b.id - a.id)[0];
  if (latestReview) {
    const comments = await github.paginate(github.rest.pulls.listCommentsForReview,
      { ...args, pull_number: pr.number, review_id: latestReview.id, per_page: 100 });
    const signal = signalFor('pull_request_review', { repository: { full_name: REPOSITORY },
      sender: { login: CODEX }, review: latestReview }, pr, comments);
    if (signal) signals.push(signal);
  }
  return signals;
}
async function prepare({ github, context, core }) {
  core.setOutput('run_claude', 'false');
  const payload = context.payload;
  if (payload.repository?.full_name !== REPOSITORY) return;
  const { data: issue } = await github.rest.issues.get({ ...args, issue_number: ISSUE });
  if (issue.state !== 'open' || issue.user.login !== 'kelly0921' || !issue.body?.includes('<!-- applyfirst-agent-pilot:v1 -->')) return;
  const saved = await readState(github);
  const existing = await pilotPR(github);
  const pr = existing ? await checkedPR(github, existing.number) : null;
  const starter = signalFor(context.eventName, payload, null);
  let recoveryAllowed = false;
  if (starter?.kind === 'build_retry' && !existing && saved.state.started &&
      saved.state.phase === 'blocked_builder_or_scope' && !saved.state.head && saved.state.repairs < 2) {
    const previousId = saved.state.runUrl?.match(/\/actions\/runs\/(\d+)$/)?.[1];
    if (!previousId) throw new Error('Recovery requires the prior run receipt.');
    const { data: previous } = await github.rest.actions.getWorkflowRun({ ...args, run_id: Number(previousId) });
    if (previous.status !== 'completed') throw new Error('Prior run is still active; recovery is blocked.');
    try {
      await github.rest.repos.getBranch({ ...args, branch: BRANCH });
      throw new Error('A partial remote branch exists; inspect it before recovery.');
    } catch (error) {
      if (error.status !== 404) throw error;
    }
    recoveryAllowed = true;
  }
  // Any queued event can wake an already-started pilot, but only authenticated
  // provider receipts for its checked PR affect state. Unrelated event contents
  // never become instructions. This survives replacement of pending runs.
  const signals = saved.state.started && pr ? await latestSignals(github, pr)
    : recoveryAllowed || (!saved.state.started && !existing && starter?.kind === 'build') ? [starter] : [];
  let result = { state: saved.state, action: 'none', changed: false };
  for (const current of signals) {
    const next = transition(result.state, current);
    result = { state: next.state, action: next.action !== 'none' ? next.action : result.action,
      changed: result.changed || next.changed };
  }
  if (!result.changed) return;
  if (pr) result.state.pr = pr.html_url;
  await saveState(github, saved.comment, result.state, context);
  if (result.action !== 'none') {
    core.setOutput('run_claude', 'true');
    core.setOutput('prompt', promptFor(result.action, pr));
    core.setOutput('operation', result.action);
    core.setOutput('expected_head', pr?.head.sha || '');
  }
}
function summarizeExecution(messages) {
  const result = Array.isArray(messages) ? messages.findLast(m => m?.type === 'result') : null;
  if (!result) return { available: false };
  const known = new Set(['Read', 'Write', 'Edit', 'Glob', 'Grep', 'Bash', 'Agent', 'AskUserQuestion']);
  const denials = Array.isArray(result.permission_denials) ? result.permission_denials : [];
  const byTool = {};
  for (const denial of denials) {
    const name = known.has(denial.tool_name) ? denial.tool_name : 'other';
    byTool[name] = (byTool[name] || 0) + 1;
  }
  return { available: true, permissionDenials: denials.length, deniedTools: byTool,
    turns: Number.isSafeInteger(result.num_turns) ? result.num_turns : null };
}
async function finish({ github, context, core }, outcome, diagnostics) {
  const saved = await readState(github);
  if (!saved.comment) throw new Error('Missing pilot checkpoint after execution.');
  const pr = await pilotPR(github);
  const checked = pr ? await checkedPR(github, pr.number) : null;
  if (diagnostics) saved.state.builderDiagnostics = diagnostics;
  const unchangedRepair = checked && saved.state.repairHead === checked.head.sha;
  saved.state.phase = outcome !== 'success' || !checked ? 'blocked_builder_or_scope'
    : unchangedRepair ? 'blocked_no_new_revision' : 'awaiting_checks_and_review';
  if (checked) {
    saved.state.pr = checked.html_url;
    if (saved.state.head !== checked.head.sha) {
      saved.state.head = checked.head.sha;
      saved.state.ci = 'pending'; saved.state.review = 'pending';
      saved.state.repairHead = null;
    }
  }
  await saveState(github, saved.comment, saved.state, context);
  if (!checked || outcome !== 'success' || unchangedRepair) core.setFailed('Builder did not leave a successful new in-scope revision. See the checkpoint.');
}
module.exports = { ISSUE, BRANCH, MARKER, PR_MARKER, CODEX, initialState, parseState, trustedPR, summarySignal, signalFor, transition, latestSignals, summarizeExecution, prepare, finish };
