import { intakeAcceptsAlerts, seoCoreId, coursesId } from './confirmed-watch.js';
import { exploreId, exploreKey } from './explore.js';
import { canUseLiveTiming, getMonitoringReadiness } from './opportunities.js';
import { evaluateStudentDelivery, inferProgramCycleKey, matchProgramToFocus } from '../workers/proactive-delivery.js';

export function canOfferWatchEmail(program, email, confirmed, prefs, evidence, attempts) {
  if (email?.active !== false || !email.readyIds?.includes(program.id)) return false;
  if (program.id === exploreId && !exploreKey(prefs.classYear)) return false;
  if (prefs.classYear && program.classYears?.length && !matchProgramToFocus(prefs, program).classMatch) return false;
  if (programNotice(program, email, true, confirmed, evidence, attempts).action !== 'activate') return false;
  if (email.classConflicts?.includes(program.id) || email.waitingForForm?.includes(program.id)) return false;
  return openingEligibility(program, true, evidence, attempts).eligible;
}

function openingEligibility(program, watched, evidence, attempts) {
  const cycle = inferProgramCycleKey(program);
  const year = cycle.match(/20\d\d/)?.[0];
  return evaluateStudentDelivery({
    relationship: { ...evidence, applicationAttempts: attempts, isWatching: watched },
    programCycleKey: cycle, deliveryClass: 'act_now',
    isFutureCycle: year ? Number(year) > new Date().getUTCFullYear() : undefined,
  });
}

export function timingDescription(timing) {
  return ({
    openOnly: 'new openings',
    openAndDeadline: 'new openings and deadline reminders',
    prepOpenDeadline: 'prep updates, new openings and deadline reminders',
  })[timing] || 'new openings';
}

export function programNotice(program, email, watched, confirmed, evidence, attempts) {
  const id = program.id;
  const result = (label, text, action) => ({ label, text, action });
  const liveOpening = email?.watchOnlyIds?.includes(id);
  if (program.monitoringEnabled === false) {
    return result('Alerts paused', 'You can save or watch this program. Emails are paused until the official form and dates are verified.');
  }
  if (watched && !confirmed && (liveOpening || canUseLiveTiming(program))) {
    return result('Confirm eligibility', 'Confirm your eligibility for future verified opening alerts.', 'confirm');
  }
  if (!intakeAcceptsAlerts(id)) return result('Intake ended', 'Email alerts have ended for this intake.');
  if (program.deliveryEnabled === false ||
      (email ? !email.readyIds.includes(id) : !getMonitoringReadiness(program).alertable)) {
    return result('Monitoring only', 'You can save or watch this program, but it cannot send email alerts yet.');
  }
  if (watched && program.requiresConfirmation && !confirmed) {
    return result('Confirm eligibility', 'Email waits until you confirm the program requirements.', 'confirm');
  }
  if ((program.requiresConfirmation || liveOpening) && !watched) {
    return result('Watch required', 'Watch and confirm eligibility to request alerts. My Focus excludes this program.');
  }
  if (!email) return result('Email unverified', 'We could not verify your email settings.', 'settings');
  if (id === exploreId && watched && confirmed) {
    if (!email.active) return result('Email off', 'Activate email for future verified US Explore openings for your confirmed year.', 'activate');
    if (email.classConflicts.includes(id)) return result('Check your class year', 'Your active email settings must match the year you confirmed.', 'settings');
  }
  if (!email.active) return result('Email off', watched
    ? 'Your Watch is saved. Activate email to receive updates.'
    : 'Activate email for My Focus recommendations and Watch alerts.', 'activate');
  if (email.classConflicts.includes(id)) return result('Class year mismatch', 'Your active class year excludes this program.', 'settings');
  if (watched && id === seoCoreId) {
    return result('Waiting for verification', 'Your Watch is saved. Email is on hold until the 2027 Core application and dates are verified.');
  }
  if (watched && email.waitingForForm?.includes(id)) {
    if (id === coursesId) return result('Waiting for verification', 'Email waits for a fresh check of the Spring 2027 dates and application link.');
    return result('Waiting for verification', 'Your Watch is saved. Email waits for a fresh check of the application form.');
  }
  const eligibility = openingEligibility(program, watched, evidence, attempts);
  if (!eligibility.eligible) {
    return result('Opening alerts paused', eligibility.suppressionReason.includes('application') ||
      eligibility.suppressionReason.includes('applied')
      ? 'You already recorded an application. Repeat opening alerts are suppressed.'
      : 'Your eligibility feedback excludes this opening.');
  }
  if (email.opportunityEmailPaused && (watched || email.focusIds.includes(id))) {
    return result('Delivery paused', 'Your subscription is active. Opportunity emails are temporarily paused.', 'settings');
  }
  if (id === exploreId && watched) return result('Conditional Watch',
    'Only a verified US Summer 2027 opening for your confirmed year can trigger email.', 'settings');
  if (watched && liveOpening) return result('Watch email on',
    'Only verified new openings qualify. Deadline reminders need separately reviewed dates.', 'settings');
  if (watched) return result('Watch email on',
    'Eligible for ' + timingDescription(email.sendTiming) + '. Watching does not resend an existing opening.', 'settings');
  if (email.focusIds.includes(id)) return result('My Focus match',
    'Eligible for recommendations and ' + timingDescription(email.sendTiming) + '. Watch to follow it separately.', 'settings');
  return result('Outside My Focus', 'Watch to follow this program without changing your interests.');
}
