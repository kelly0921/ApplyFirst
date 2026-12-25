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
  const access = status === 401 || status === 403 || message.includes('access challenge');
  const missing = status === 404 || status === 410;
  const limited = status === 429;
  const transient = status === 408 || status >= 500 || /timed? ?out|timeout|network|connection|fetch failed/i.test(message);
  const reason = access ? 'Access blocked' : missing ? 'Page missing' : limited ? 'Rate limited'
    : transient ? 'Temporary failure' : 'Unreadable source';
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
  return { reason, count, hours, review, action };
}

export function recoverySchedule(source, message, status, checkedAt, retryAfter) {
  const count = (source.failure_count || 0) + 1;
  const policy = recoveryPolicy(status, message, count, source.has_watch || source.active_watch_count > 0);
  if (!policy) return null;
  const next = Math.max(Date.parse(checkedAt) + policy.hours * hour, retryAfter || 0);
  const retryNotBefore = status === 429 ? next : retryAfter;
  return {
    ...policy, nextCheckAt: new Date(next).toISOString(),
    retryNotBefore: retryNotBefore ? new Date(retryNotBefore).toISOString() : null,
  };
}
