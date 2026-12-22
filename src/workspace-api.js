import { fetchJson, postJson } from './http.js';

export function readWorkspaceData(endpoint, credential) {
  return fetchJson(endpoint, { headers: { Authorization: 'Bearer ' + credential }, cache: 'no-store' });
}

// A new invitation has no workspace row until the first save completes.
// Later background saves must not interrupt an existing Watch subscription.
export function watchReadiness(syncState) {
  if (['loaded', 'syncing', 'synced', 'syncError'].includes(syncState)) return 'ready';
  if (['idle', 'loading', 'new', 'creating'].includes(syncState)) return 'pending';
  return 'unavailable';
}

export function needsFirstSetup(payload) {
  if (payload.exists === false) return true;
  const { onboardingProgress: progress, betaAlertSetup } = payload.state ?? {};
  return progress?.welcomePending === true && !progress.dismissed && !progress.alerted && !betaAlertSetup;
}

export function canUseConfirmedLink(accessCode, signup, email) {
  return accessCode.startsWith('AFS-') && signup?.confirmedLink === true &&
    Boolean(signup.email) && signup.email === email.trim().toLowerCase();
}

export async function loadBetaWorkspace(workerBaseUrl, accessCode, signupEmail = '', sessionId) {
  const payload = await postJson(`${workerBaseUrl}/workspace/load`, { accessCode, signupEmail, sessionId });
  if (payload?.ok !== true || (payload.exists !== true &&
      !(payload.exists === false && payload.invited === true))) {
    throw new Error('Invalid workspace response.');
  }
  return payload;
}

export function applySignupDefaults(prefs, signup) {
  if (!signup) return prefs;
  // Unsupported answers are not evidence of unrestricted eligibility.
  const years = ['Freshman', 'Sophomore'];
  const tracks = ['Software Engineering', 'Product Management', 'Design', 'Quant / Finance', 'Access & Prep'];
  return {
    ...prefs,
    classYear: prefs.classYear || (years.includes(signup.classYear) ? signup.classYear : ''),
    roleTrack: prefs.roleTrack || (tracks.includes(signup.interest) ? signup.interest : ''),
  };
}

export async function saveBetaWorkspace(workerBaseUrl, accessCode, state, revision, tracking = {}) {
  const saved = await postJson(`${workerBaseUrl}/workspace`, { ...tracking, accessCode, state, revision });
  if (!saved.ok || saved.revision !== revision + 1) throw new Error('Workspace save was not confirmed.');
  return saved;
}

// Apply only membership changes made since this tab last saw the workspace.
// A union alone would bring back programs removed on the other device.
function mergeIds(base, local, remote) {
  const before = new Set(base);
  const result = new Set(remote);
  const current = new Set(local);
  for (const id of before) if (!current.has(id)) result.delete(id);
  for (const id of current) if (!before.has(id)) result.add(id);
  return [...result];
}

export function mergeWorkspaceChanges(base, local, remote) {
  const state = { ...remote };
  const conflicts = {};
  for (const field of ['savedIds', 'watchIntentProgramIds']) {
    state[field] = mergeIds(base[field], local[field], remote[field]);
  }
  for (const field of ['alertPrefs', 'onboardingProgress']) {
    state[field] = { ...remote[field] };
    for (const [key, value] of Object.entries(local[field])) {
      if (value === base[field][key]) continue;
      const latest = remote[field][key];
      if (latest === base[field][key] || latest === value) state[field][key] = value;
      else if (field === 'alertPrefs') conflicts[key] = value;
    }
  }
  for (const field of ['waitlistIntent', 'betaOutcome']) {
    if (JSON.stringify(remote[field]) === JSON.stringify(base[field])) state[field] = local[field];
  }
  // A confirmed alert receipt belongs to the subscription transaction.
  // A draft or a late autosave cannot restore an older receipt.
  return { state, conflicts };
}

export function saveProgramWatch(workerBaseUrl, payload) {
  return postJson(`${workerBaseUrl}/analytics/program-watches`, payload);
}

export function saveProgramEvidence(workerBaseUrl, payload) {
  return postJson(`${workerBaseUrl}/analytics/program-evidence`, payload);
}

export function createApplicationAttempt(workerBaseUrl, payload) {
  return postJson(`${workerBaseUrl}/analytics/application-attempts`, payload);
}

export function saveApplicationOutcome(workerBaseUrl, attemptId, payload) {
  return postJson(
    `${workerBaseUrl}/analytics/application-attempts/${encodeURIComponent(attemptId)}/outcome`,
    payload,
  );
}
