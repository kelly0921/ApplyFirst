import { getMonitorSignal, getOpportunityTracks, getVerificationState } from './opportunities.js';

export const defaultFilters = {
  classYear: 'all', status: 'all',
  roleTrack: 'all', category: 'all', timing: 'all', priority: 'all', verification: 'all',
};

export function matchesYear(item, year) {
  return year === 'all' || item.classYears.includes(year) || item.classYears.includes('All class years');
}

export function matchesAdvanced(item, filters, internal) {
  if (!matchesYear(item, filters.classYear ?? 'all')) return false;
  if (filters.status && filters.status !== 'all' && item.status !== filters.status) return false;
  const { roleTrack, category, timing, priority, verification } = filters;
  if (category !== 'all' && item.category !== category) return false;
  if (timing !== 'all' && item.timing !== timing) return false;
  if (roleTrack !== 'all' && !getOpportunityTracks(item).includes(roleTrack)) return false;
  if (internal && verification !== 'all' && getVerificationState(item) !== verification) return false;
  if (priority === 'all') return true;
  const signal = getMonitorSignal(item).priority;
  return priority === 'recommended' ? ['high', 'watch'].includes(signal) : signal === priority;
}
