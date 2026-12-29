import { exploreId, exploreKey, exploreCycle, exploreJobUrl } from './explore.js';

// These intakes have requirements a Focus profile cannot establish. Change
// the confirmation version when requirements change. Times are exclusive
// delivery stops, not advertised deadlines. For date-only deadlines stop
// at the start of that UTC date. Rolling intake still requires live evidence.
export const akunaSessions = [
  'akuna-trading-sneak-peek-2027',
  'akuna-trading-sneak-peek-2027-may',
  'akuna-trading-sneak-peek-2027-august',
];
export const akunaForms = new Map([
  [akunaSessions[1], { job: 8011686, title: 'Trading Sneak Peek Program: May 2027 (Reaching Women+)' }],
  [akunaSessions[2], { job: 8011610, title: 'Trading Sneak Peek Program: August 2027' }],
]);
export const headstartId = 'headstart-fellowship-watch';
export const careerPrepId = 'mlt-career-prep';
export const coursesId = 'codepath-career-ready-courses';
export const seoCoreId = 'seo-tech-developer-core';
export const prepIntakes = new Set([careerPrepId, coursesId, seoCoreId]);
export const needsLiveForm = id => id === headstartId || akunaForms.has(id) || prepIntakes.has(id);

const stops = new Map([
  [careerPrepId, '2027-02-16T04:59Z'],
  [coursesId, '2027-02-01T04:59Z'],
  [seoCoreId, '2027-03-01'],
  [exploreId, '2027-06-01'], // Conservative review stop, not a published deadline.
  [headstartId, '2026-12-28T04:59Z'],
  // Session starts bound delivery even if the undated forms stay online.
  [akunaSessions[1], '2027-05-24'],
  [akunaSessions[2], '2027-08-16'],
  ['seo-tech-developer-first-year-academy', '2027-02-07'],
  ['mlt-ascend-career-accelerator-2027', '2027-01-05T05:00Z'],
  ['openai-openworks', null],
  ['3percentclub-ai-architect-winter-2027', '2027-01-11T05:00Z'],
  ['spar-ai-safety-spring-2027', '2027-01-14T12:00Z'],
  ['madrona-maternal-family-ai-challenge-2027', '2027-01-08'],
  ['openai-foundation-fellowship-2027', '2027-01-07T08:00Z'],
  ['jane-street-fttp-watch', '2027-02-01T05:00Z'],
  ['jane-street-fttp-2027-hkg', '2027-01-31T16:00Z'],
  ['jane-street-fttp-2027-ldn', '2027-01-04T00:00Z'],
  ['jane-street-bridge-watch', '2027-01-04T00:00Z'],
  ['jane-street-insight-watch', '2027-01-04T00:00Z'],
  ['five-rings-qt-connect-2027-eu-uk', '2027-01-04'],
  ['five-rings-qt-connect-2027-us', '2027-01-04'],
  ['lfx-cncf-mentorship', '2027-02-16'],
  ['kleiner-perkins-physical-ai-2027', '2027-02-01T08:00Z'],
  ['kleiner-perkins-fellows', '2027-02-01T08:00Z'],
  ['break-through-tech-ai-program', '2027-03-02T08:00Z'],
]);

export function confirmationKey(id) {
  return stops.has(id) ? id + '/2027-v1' : '';
}

export function timingConfirmationKey(id) {
  return id + '/timing-2027-v1';
}

export function intakeAcceptsAlerts(id, now = Date.now()) {
  const stop = stops.get(id);
  return !stop || new Date(now).getTime() < Date.parse(stop);
}

export function hasLiveForm(program, now = Date.now()) {
  const id = program.programId || program.id;
  // The Core page still links to the closed 2026 form. Release only after a new form review.
  if (id === seoCoreId || (prepIntakes.has(id) && program.sourceError)) return false;
  const age = new Date(now).getTime() - Date.parse(program.statusEvidenceAt);
  return program.statusEvidenceType === 'source_check' && program.status === 'open' &&
    program.latestResult === (id === coursesId ? 'Verified Spring 2027 application link' : 'Verified application form') && age >= 0 && age < 86400000;
}

export function allowsProgramEmail(program, recipient, relationship, copyState, now) {
  if (needsLiveForm(program.programId) && (!hasLiveForm(program, now) || relationship.sessionConflict)) return false;
  if (prepIntakes.has(program.programId) && program.deliveryRoute === 'watch_only') return false;
  const explore = program.programId === exploreId;
  if (explore && (!exploreKey(recipient.classYear) || recipient.classYear !== program.exploreYear ||
      program.cycleLabel !== exploreCycle || !exploreJobUrl(program.officialUrl) ||
      !hasLiveForm(program, now) || !(Date.parse(program.exploreUntil) > new Date(now).getTime()))) return false;
  const key = explore ? exploreKey(recipient.classYear) : program.deliveryRoute === 'watch_only'
    ? timingConfirmationKey(program.programId) : confirmationKey(program.programId);
  if (!key) return true;
  const year = recipient.classYear?.trim().toLowerCase();
  const years = program.classYears.map(value => value.toLowerCase());
  if (years.length && !years.includes('all class years') && year &&
      !['all', 'all class years'].includes(year) && !years.includes(year)) return false;
  return Boolean(
    recipient.workspaceId && recipient.consentAt && ['email', 'both'].includes(recipient.contactMethod) &&
    relationship.isWatching && relationship.confirmationKey === key &&
    program.verified && program.confidence === 'high' && copyState.currentStatusVerified &&
    ['open', 'deadline'].includes(program.status) &&
    intakeAcceptsAlerts(program.programId, now)
  );
}
