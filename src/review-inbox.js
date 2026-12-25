import { failureLabels } from './source-health.js';

export const reviewTypes = {
  alert: 'Alerts',
  source: 'Source checks',
  url: 'New URLs',
  research: 'Research',
};

const researchSteps = {
  candidate: 'Verify program',
  verified: 'Confirm addition',
  added: 'Confirm monitoring',
};

export async function loadReviewPages(request, path) {
  const first = await request(path);
  const total = first.total ?? first.totalPending;
  const candidates = [...(first.candidates ?? [])];
  if (total == null) return first;
  const ids = new Set(candidates.map(row => row.id));
  const changed = () => new Error('The review queue changed while loading. Refresh to load the latest decisions.');
  if (candidates.length > total || ids.size !== candidates.length) throw changed();
  while (candidates.length < total) {
    const page = await request(path + (path.includes('?') ? '&' : '?') + 'offset=' + candidates.length);
    if ((page.total ?? page.totalPending) !== total || !page.candidates?.length) throw changed();
    for (const item of page.candidates) {
      if (ids.has(item.id) || ids.size >= total) throw changed();
      ids.add(item.id);
      candidates.push(item);
    }
  }
  return { ...first, candidates };
}

export function sourceDecisions(queue) {
  return (queue?.groups?.find(group => group.key === 'attention')?.items ?? [])
    .filter(item => item.independentReview !== false)
    .map(item => ({ ...item, state: item.independentState || item.state, action: item.independentAction || item.action }));
}

export function buildReviewInbox({ alerts, sources, urls, research }) {
  const rows = [];
  function add(type, item, priority, label, detail, action) {
    rows.push({
      key: type + ':' + (item.id ?? item.sourceId ?? item.programId),
      name: item.programName || item.programId || item.program_id || item.title || 'Unnamed program',
      type, item, priority, label, detail, action,
    });
  }
  for (const item of alerts) {
    const deadline = item.candidateType === 'deadline';
    const opening = item.candidateType === 'opening';
    const reason = item.holdReason;
    add('alert', item, deadline ? 0 : opening ? 1 : 2,
      deadline ? 'Deadline' : opening ? 'Opening' : 'Alert',
      reason ? 'Held · ' + reason : item.summary || item.title, 'Review alert');
  }
  for (const item of sources) {
    add('source', item, 3, failureLabels[item.health] || 'Source check', item.action || item.state, 'Check source');
  }
  const programs = new Map();
  for (const item of urls) {
    if (!programs.has(item.program_id)) programs.set(item.program_id, []);
    programs.get(item.program_id).push(item);
  }
  for (const group of programs.values()) {
    for (const item of group) {
      add('url', item, 4, 'New URL', item.title || item.reason || item.candidate_url, 'Compare pages');
    }
  }
  for (const item of research) {
    if (Object.hasOwn(researchSteps, item.status)) {
      add('research', item, 5, 'Research', item.organization || item.evidenceNote, researchSteps[item.status]);
    }
  }
  // Keep the server ordering within each priority. Never guess deadlines from text.
  return rows.sort((a, b) => a.priority - b.priority);
}

export function filterInbox(rows, type, query) {
  const terms = query.toLowerCase().trim().split(/\s+/);
  return rows.filter(({ type: kind, name, item, label, action, detail }) => {
    if (type !== 'all' && kind !== type) return false;
    const text = [name, label, action, detail, item.organization, item.programId, item.program_id,
      item.url, item.officialUrl, item.candidate_url, item.currentOfficialUrl].join(' ').toLowerCase();
    return terms.every(term => text.includes(term));
  });
}
