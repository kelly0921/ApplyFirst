import { failureKind, failureLabels } from '../src/source-health.js';

const hour = 3600000;

export function sourceHttpError(response, label = 'Official source') {
  const header = response.headers.get('retry-after')?.trim();
  const time = /^\d+$/.test(header) ? Date.now() + Number(header) * 1000 : Date.parse(header);
  const retryAfter = time > Date.now() && time < 8.64e15 ? time : 0;
  return Object.assign(new Error(label + ' returned HTTP ' + response.status + '.'), {
    httpStatus: response.status, retryAfter,
  });
}

export function recoveryPolicy(status, message, count, watched) {
  if (!message) return null;
  const kind = failureKind(status, message);
  const access = kind === 'blocked';
  const missing = kind === 'missing' || kind === 'gone';
  const limited = kind === 'limited';
  const transient = kind === 'temporary';
  const reason = missing ? 'Page missing' : failureLabels[kind];
  const review = missing || access || (!transient && !limited) || count >= 3;
  const waits = access || missing ? [24, 72, 168, 336]
    : limited ? [12, 24, 48, 96, 168]
    : transient ? [2, 6, 24, 48, 96, 168] : [12, 24, 72, 168];
  const base = waits[Math.min(waits.length - 1, Math.max(0, count - 1))];
  const hours = watched && !limited ? Math.max(1, base / 2) : base;
  const action = !review ? 'Automatic retry scheduled. No action needed yet.'
    : access ? 'Check the official page manually or approve an accessible official alternative.'
    : missing ? 'Verify a replacement or confirm the posting was retired. A missing page cannot confirm closure.'
    : 'Repeated or unreadable response. Check the source and review any official alternatives.';
  return { kind, reason, count, hours, review, action };
}

export function recoverySchedule(source, message, status, checkedAt, retryAfter) {
  const count = (source.failure_count || 0) + 1;
  const policy = recoveryPolicy(status, message, count, source.has_watch || source.active_watch_count > 0);
  if (!policy) return null;
  const next = Math.max(Date.parse(checkedAt) + policy.hours * hour, retryAfter || 0);
  // A transport outage on the shared careers host should not consume a
  // timeout for every SIG program. Leave each deferred job's evidence intact.
  const hostOutage = count >= 3 && /^https:\/\/careers\.sig\.com\//.test(source.url) &&
    !status && policy.kind === 'temporary';
  const retryNotBefore = status === 429 ? next : hostOutage
    ? Math.max(retryAfter || 0, Date.parse(checkedAt) + 2 * hour) : retryAfter;
  return {
    ...policy, nextCheckAt: new Date(next).toISOString(),
    retryNotBefore: retryNotBefore ? new Date(retryNotBefore).toISOString() : null,
  };
}
