import { matchProgramToFocus } from '../workers/proactive-delivery.js';
import { getMonitorSignal, getOpportunityTracks } from './opportunities.js';
import { isCoreOpportunity } from './opportunity-scope.js';

export function matchesFocus(prefs, item) {
  return matchProgramToFocus(prefs, {
    classYears: item.classYears,
    roleTracks: getOpportunityTracks(item),
    priority: getMonitorSignal(item).priority,
  }).matches;
}

// Browsing is independent of email consent, Watch state and delivery readiness.
export function forYouPrograms(records, prefs, evidence = {}, conflicts = []) {
  const blocked = new Set(conflicts);
  return records.filter(item =>
    isCoreOpportunity(item) && item.classYears?.length && !blocked.has(item.id) &&
    !['not_eligible', 'not_a_fit'].includes(evidence[item.id]?.relevance) &&
    matchesFocus(prefs, item)
  );
}
