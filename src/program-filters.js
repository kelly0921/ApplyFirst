import { getMonitorSignal, getOpportunityTracks, getVerificationState } from './opportunities.js';

export const defaultFilters = {
  roleTrack: 'all', category: 'all', timing: 'all', priority: 'all', verification: 'all',
};

export function matchesYear(item, year) {
  return year === 'all' || item.classYears.includes(year) || item.classYears.includes('All class years');
}

export function matchesAdvanced(item, filters, internal) {
  const { roleTrack, category, timing, priority, verification } = filters;
  if (category !== 'all' && item.category !== category) return false;
  if (timing !== 'all' && item.timing !== timing) return false;
  if (roleTrack !== 'all' && !getOpportunityTracks(item).includes(roleTrack)) return false;
  if (internal && verification !== 'all' && getVerificationState(item) !== verification) return false;
  if (priority === 'all') return true;
  const signal = getMonitorSignal(item).priority;
  return priority === 'recommended' ? ['high', 'watch'].includes(signal) : signal === priority;
}
