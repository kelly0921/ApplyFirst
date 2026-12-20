import { fetchJson, postJson } from './http.js';

function encodeAccessCode(accessCode) {
  return encodeURIComponent(String(accessCode ?? '').trim());
}

// A new invitation has no workspace row until the first save completes.
// Later background saves must not interrupt an existing Watch subscription.
export function watchReadiness(syncState) {
  if (['loaded', 'syncing', 'synced', 'syncError'].includes(syncState)) return 'ready';
  if (['idle', 'loading', 'new', 'creating'].includes(syncState)) return 'pending';
  return 'unavailable';
}

export function loadBetaWorkspace(workerBaseUrl, accessCode) {
  return fetchJson(`${workerBaseUrl}/workspace?code=${encodeAccessCode(accessCode)}`);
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
