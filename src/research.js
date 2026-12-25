export const stages = {
  candidate: 'Candidate', verified: 'Verified', added: 'Added', monitored: 'Monitored', rejected: 'Rejected',
};

export function webPage(value) {
  try {
    const page = new URL(value);
    if (['http:', 'https:'].includes(page.protocol) && !page.username && !page.password) return page;
  } catch { /* Missing or invalid page. */ }
  return null;
}

export function pageChange(item) {
  const current = webPage(item.currentOfficialUrl);
  const proposed = webPage(item.candidate_url);
  if (!proposed) return 'Invalid URL';
  if (!current) return 'No current page';
  if (current.href === proposed.href) return 'Same URL';
  return current.host === proposed.host ? 'Same host' : 'Different host';
}

export function researchRecords(candidates, stage) {
  return candidates.filter(item => stage ? item.status === stage : ['candidate', 'verified', 'added'].includes(item.status))
    .map(item => ({
      item, type: 'research', key: 'research:' + item.id, name: item.programName,
      label: stages[item.status], detail: [item.organization, item.opportunityType].filter(Boolean).join(' · '),
      action: { candidate: 'Verify program', verified: 'Confirm addition', added: 'Confirm monitoring' }[item.status] || 'View record',
    }));
}
