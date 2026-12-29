import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  createApplicationAttempt,
  loadBetaWorkspace,
  applySignupDefaults,
  needsFirstSetup,
  watchReadiness,
  canUseConfirmedLink,
  saveApplicationOutcome,
  saveBetaWorkspace,
  saveProgramEvidence,
  saveProgramWatch,
} from '../src/workspace-api.js';

const originalFetch = globalThis.fetch;
const linkedSignup = { email: 'test@example.invalid', confirmedLink: true };
assert.equal(canUseConfirmedLink('AFS-TEST', linkedSignup, ' Test@example.invalid '), true);
assert.equal(canUseConfirmedLink('AFS-TEST', linkedSignup, 'other@example.invalid'), false);
assert.equal(canUseConfirmedLink('AFS-TEST', { email: linkedSignup.email }, linkedSignup.email), false);
assert.equal(canUseConfirmedLink('AF-MANUAL', linkedSignup, linkedSignup.email), false);
const workerBaseUrl = 'https://worker.example';
const accessCode = 'AF-STUDENT-1234';
const requests = [];
let workspaceState = null;

const mainSource = await readFile(new URL('../src/main.jsx', import.meta.url), 'utf8');
const betaAlertSource = mainSource.slice(
  mainSource.indexOf('function BetaAlertSystem('),
  mainSource.indexOf('function watchSetupMatches('),
);
const alertForms = mainSource.split('<BetaAlertSystem ').slice(1);
assert.equal(alertForms.length, 2, 'Onboarding and the shared preferences editor each render one alert form.');
for (const form of alertForms) {
  assert.match(form.split('/>')[0], /accessCode=\{activeAccessCode\}/,
    'Each form must authenticate with the active workspace code.');
}
assert.match(
  mainSource,
  /await postJson\(watchEndpoint,[\s\S]*?accessCode,[\s\S]*?source: 'applyfirst-watch-request'/,
  'The beta alert submission must authenticate its watch request with the active invite code.',
);
assert.match(
  betaAlertSource,
  /postJson\(captureEndpoint,[\s\S]*?firstName: payload\.firstName,[\s\S]*?lastName: payload\.lastName,[\s\S]*?emailConsentAt:[\s\S]*?emailConsentText:/,
  'The owner capture record must receive the same student identity and consent context as the watch setup.',
);
assert.doesNotMatch(
  betaAlertSource,
  /Saved Locally After Endpoint Issue/,
  'A failed watch request must not be persisted as an active-looking local alert setup.',
);
assert.match(
  betaAlertSource,
  /Alerts were not activated\. Try again\./,
  'A failed watch request must give the student a clear retry state.',
);

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

try {
  globalThis.fetch = async (endpoint, options = {}) => {
    const url = new URL(endpoint);
    const method = options.method || 'GET';
    const body = options.body ? JSON.parse(options.body) : null;
    requests.push({ method, pathname: url.pathname, search: url.search, body });

    if (method === 'POST' && url.pathname === '/workspace/load') {
      assert.equal(url.search, '');
      assert.equal(body.accessCode, accessCode);
      return json({ ok: true, exists: Boolean(workspaceState), invited: true, state: workspaceState });
    }

    if (method === 'POST' && url.pathname === '/workspace') {
      assert.equal(body.accessCode, accessCode);
      workspaceState = body.state;
      assert.equal(body.revision, 0);
      return json({ ok: true, workspaceId: 'workspace-1', revision: 1 });
    }

    if (method === 'POST' && url.pathname === '/analytics/program-watches') {
      assert.equal(body.accessCode, accessCode);
      return json({ ok: true, programId: body.programId, watching: body.watching });
    }

    if (method === 'POST' && url.pathname === '/analytics/program-evidence') {
      assert.equal(body.accessCode, accessCode);
      return json({ ok: true, programId: body.programId }, 201);
    }

    if (method === 'POST' && url.pathname === '/analytics/application-attempts') {
      assert.equal(body.accessCode, accessCode);
      return json({
        ok: true,
        created: true,
        attempt: {
          id: 'attempt-1',
          programId: body.programId,
          appliedAt: body.appliedAt,
          cycleLabel: body.cycleLabel,
          outcome: 'pending',
        },
      }, 201);
    }

    if (method === 'POST' && url.pathname === '/analytics/application-attempts/attempt-1/outcome') {
      assert.equal(body.accessCode, accessCode);
      return json({ ok: true, attemptId: 'attempt-1', outcome: body.outcome });
    }

    return json({ ok: false, error: 'Unexpected contract request.' }, 404);
  };

  const firstLoad = await loadBetaWorkspace(workerBaseUrl, accessCode, 'signup@example.invalid');
  assert.equal(requests[0].body.signupEmail, 'signup@example.invalid');
  const verified = { classYear: 'Freshman', interest: 'Design', email: 'signup@example.invalid' };
  assert.deepEqual(applySignupDefaults({ sendTiming: 'openOnly' }, verified),
    { classYear: 'Freshman', roleTrack: 'Design', sendTiming: 'openOnly' });
  assert.deepEqual(applySignupDefaults({ classYear: 'Sophomore', roleTrack: 'Product Management' }, verified),
    { classYear: 'Sophomore', roleTrack: 'Product Management' });
  assert.deepEqual(applySignupDefaults({}, { classYear: 'Junior', interest: 'Not sure yet' }),
    { classYear: '', roleTrack: '' });
  assert.equal(firstLoad.exists, false);
  assert.equal(firstLoad.invited, true);
  assert.equal(needsFirstSetup(firstLoad), true);
  assert.equal(needsFirstSetup({ exists: true, state: {} }), false);
  const pending = { welcomePending: true };
  const resume = (progress, betaAlertSetup) => needsFirstSetup({
    exists: true, state: { onboardingProgress: progress, betaAlertSetup },
  });
  assert.equal(resume(pending), true);
  assert.equal(resume({ ...pending, dismissed: true }), false);
  assert.equal(resume({ ...pending, alerted: true }), false);
  assert.equal(resume(pending, { activated: true }), false);
  // The Worker rejects Watch reads until the first workspace POST succeeds.
  for (const state of ['idle', 'loading', 'new', 'creating']) {
    assert.equal(watchReadiness(state), 'pending', state);
  }
  for (const state of ['createError', 'loadError', 'local']) {
    assert.equal(watchReadiness(state), 'unavailable', state);
  }
  assert.deepEqual(
    ['new', 'creating', 'createError', 'new', 'creating', 'synced']
      .filter(state => watchReadiness(state) === 'ready'),
    ['synced'],
  );
  for (const state of ['loaded', 'syncing', 'synced', 'syncError']) {
    assert.equal(watchReadiness(state), 'ready', state);
  }

  const expectedWorkspace = {
    savedIds: ['example-program'],
    watchIntentProgramIds: ['example-program'],
  };
  await saveBetaWorkspace(workerBaseUrl, accessCode, expectedWorkspace, 0);
  assert.deepEqual((await loadBetaWorkspace(workerBaseUrl, accessCode)).state, expectedWorkspace);

  await saveProgramWatch(workerBaseUrl, {
    accessCode,
    programId: 'example-program',
    watching: true,
  });
  await saveProgramEvidence(workerBaseUrl, {
    accessCode,
    programId: 'example-program',
    relevance: 'this_cycle',
  });
  const applicationResult = await createApplicationAttempt(workerBaseUrl, {
    accessCode,
    programId: 'example-program',
    appliedAt: '2026-10-04T12:00:00.000Z',
    cycleLabel: '2026',
  });
  assert.equal(applicationResult.attempt.id, 'attempt-1');
  await saveApplicationOutcome(workerBaseUrl, 'attempt-1', {
    accessCode,
    outcome: 'not_selected',
  });

  assert.deepEqual(
    requests.map((request) => `${request.method} ${request.pathname}`),
    [
      'POST /workspace/load',
      'POST /workspace',
      'POST /workspace/load',
      'POST /analytics/program-watches',
      'POST /analytics/program-evidence',
      'POST /analytics/application-attempts',
      'POST /analytics/application-attempts/attempt-1/outcome',
    ],
  );

  console.log('Synced workspace frontend contract checks passed.');
} finally {
  globalThis.fetch = originalFetch;
}
