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

export async function loadBetaWorkspace(workerBaseUrl, accessCode, signupEmail = '') {
  const payload = await postJson(`${workerBaseUrl}/workspace/load`, { accessCode, signupEmail });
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

export function saveBetaWorkspace(workerBaseUrl, accessCode, state) {
  return postJson(`${workerBaseUrl}/workspace`, { accessCode, state });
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
