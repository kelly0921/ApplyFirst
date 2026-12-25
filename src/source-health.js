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

export const healthLabels = { healthy: 'Healthy', review: 'Needs review', failed: 'Fetch failed', unknown: 'Unchecked' };
export const scheduleLabels = { due: 'Due now', soon: 'Next hour', today: '1 to 24 hours', later: 'After 24 hours', unscheduled: 'No time set' };

function health(item) {
  if (item.lastErrorMessage || item.state === 'Fetch Error' ||
    (item.lastHttpStatus != null && (item.lastHttpStatus < 200 || item.lastHttpStatus >= 400))) return 'failed';
  if (item.needsAttention) return 'review';
  return item.lastHttpStatus != null && (item.sourceCheckedAt ?? item.lastCheckedAt) ? 'healthy' : 'unknown';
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
    health: health(item),
    schedule: schedule(item, at),
  })));
}

export function visibleSources(rows, filter, query, order) {
  const search = query.trim().toLowerCase();
  const rank = { failed: 0, review: 1, unknown: 2, healthy: 3 };
  const next = row => Date.parse(row.nextCheckAt) || Infinity;
  return rows.filter(row => {
    const matches = filter === 'all' || filter === row.health || filter === row.schedule ||
      (filter === 'watched' && row.activeWatchCount > 0) ||
      (filter === 'retrying' && row.state === 'Retry scheduled') ||
      (filter === 'attention' && (row.needsAttention || (row.health === 'failed' && row.state !== 'Retry scheduled')));
    return matches && [row.programName, row.organization, row.url, row.programId, row.state]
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
