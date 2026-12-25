export function activityMatches(events, filter, query) {
  const term = query.trim().toLowerCase();
  return events.filter(event => {
    const included = filter === 'all' || (filter === 'attention' ? event.needsAttention : event.category === filter);
    return included && [event.title, event.type, event.description, ...event.meta].join(' ').toLowerCase().includes(term);
  });
}

export function parseProgramIds(value) {
  return [...new Set(String(value ?? '').split(/[\n,]/).map(id => id.trim()).filter(Boolean))];
}

export function searchLimits(draft) {
  const count = parseProgramIds(draft.programIds).length;
  const size = count || Number(draft.limit);
  const queries = Number(draft.maxQueriesPerProgram);
  const results = Number(draft.maxResultsPerQuery);
  const valid = [[size, 20], [queries, 8], [results, 10]].every(([n, max]) => Number.isInteger(n) && n >= 1 && n <= max);
  return { valid, size, budget: valid ? size * queries : null };
}

export function eventTime(value) {
  const utc = /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d(?:\.\d+)?$/.test(value);
  return Date.parse(utc ? value.replace(' ', 'T') + 'Z' : value) || 0;
}
