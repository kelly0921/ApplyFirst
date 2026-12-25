const dayMs = 86400000;

export function fetchDays(queue) {
  if (!Array.isArray(queue.fetchHistory) || !Number.isFinite(Date.parse(queue.generatedAt))) return [];
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(Date.parse(queue.generatedAt) - (6 - index) * dayMs).toISOString().slice(0, 10);
    const record = queue.fetchHistory.find(entry => entry.day === day);
    const checks = Number(record?.checks ?? 0);
    const successful = Number(record?.successful ?? 0);
    return { day, checks, successful, failed: checks - successful };
  });
}

export const failureLabels = {
  blocked: 'Access blocked', missing: 'URL missing (404)', gone: 'URL expired (410)',
  limited: 'Rate limited', temporary: 'Temporary failure', unreadable: 'Unreadable source',
};
export const summaryLabels = {
  healthy: 'Healthy', closed: 'Closed cycle', stale: 'Expired listing', historical: 'Old cycle',
  review: 'Needs review', failed: 'Fetch failed', unknown: 'Unchecked',
};
export const healthLabels = { ...summaryLabels, ...failureLabels };

export function failureKind(status, message = '') {
  const code = Number(status);
  if (code === 401 || code === 403) return 'blocked';
  if (code === 404) return 'missing';
  if (code === 410) return 'gone';
  if (code === 429) return 'limited';
  if (/access challenge/i.test(message)) return 'blocked';
  if (code === 408 || code >= 500 || /timed? ?out|timeout|network|connection|fetch failed/i.test(message)) return 'temporary';
  return 'unreadable';
}

export function cycleHealth(item) {
  const result = item.result?.trim().toLowerCase();
  if (result === 'listing expired') return 'stale';
  if (result === 'old-cycle signal' || item.state === 'Old Cycle') return 'historical';
  if (item.state === 'Closed' || item.alertStatus === 'closed' ||
      result === 'registration closed' || result === 'deadline passed') return 'closed';
  return null;
}
export const scheduleLabels = { due: 'Due now', soon: 'Next hour', today: '1 to 24 hours', later: 'After 24 hours', unscheduled: 'No time set' };

export function sourceHealth(item) {
  if (item.lastErrorMessage || item.state === 'Fetch Error' ||
    (item.lastHttpStatus != null && (item.lastHttpStatus < 200 || item.lastHttpStatus >= 400))) return failureKind(item.lastHttpStatus, item.lastErrorMessage);
  if (item.lastHttpStatus == null || !(item.sourceCheckedAt ?? item.lastCheckedAt)) return 'unknown';
  return cycleHealth(item) || (item.needsAttention ? 'review' : 'healthy');
}

function schedule(item, at) {
  if (item.isDue) return 'due';
  const delta = Date.parse(item.nextCheckAt) - at;
  if (!Number.isFinite(delta)) return 'unscheduled';
  if (delta <= 0) return 'due';
  if (delta <= 3600000) return 'soon';
  return delta <= dayMs ? 'today' : 'later';
}

export function sourceRows(queue) {
  const at = Date.parse(queue.generatedAt);
  return (queue.groups ?? []).flatMap(group => (group.items ?? []).map(item => ({
    ...item,
    id: item.sourceId || item.programId,
    health: sourceHealth(item),
    schedule: schedule(item, at),
  })));
}

export function visibleSources(rows, filter, query, order) {
  const search = query.trim().toLowerCase();
  const rank = { missing: 0, gone: 0, blocked: 0, unreadable: 0, temporary: 1, limited: 1,
    review: 2, unknown: 3, stale: 4, historical: 5, closed: 6, healthy: 7 };
  const next = row => Date.parse(row.nextCheckAt) || Infinity;
  return rows.filter(row => {
    const failed = Boolean(failureLabels[row.health]);
    const matches = filter === 'all' || (filter === 'failed' && failed) || filter === row.health || filter === row.schedule ||
      (filter === 'verified' && row.manual?.active) ||
      (filter === 'expired' && row.manual?.expired) ||
      (filter === 'watched' && row.activeWatchCount > 0) ||
      (filter === 'retrying' && row.state === 'Retry scheduled') ||
      (filter === 'attention' && (row.needsAttention || (failed && !row.manual?.active && row.state !== 'Retry scheduled')));
    return matches && [row.programName, row.organization, row.url, row.programId, row.state, healthLabels[row.health], row.result, String(row.lastHttpStatus ?? '')]
      .some(value => value?.toLowerCase().includes(search));
  }).sort((a, b) => {
    const watchers = b.activeWatchCount - a.activeWatchCount;
    const name = a.programName.localeCompare(b.programName);
    if (order === 'name') return name;
    if (order === 'watchers') return watchers || name;
    if (order === 'next') return Number(b.isDue) - Number(a.isDue) || next(a) - next(b) || name;
    return rank[a.health] - rank[b.health] || watchers || next(a) - next(b) || name;
  });
}
