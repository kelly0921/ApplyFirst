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
    return result('Alerts paused', 'Email is paused until the official form and dates are verified.');
  }
  if (watched && !confirmed && (liveOpening || canUseLiveTiming(program))) {
    return result('Confirm eligibility', 'Confirm your eligibility for future verified opening alerts.', 'confirm');
  }
  if (!intakeAcceptsAlerts(id)) return result('Intake ended', 'Email alerts have ended for this intake.');
  if (program.deliveryEnabled === false ||
      (email ? !email.readyIds.includes(id) : !getMonitoringReadiness(program).alertable)) {
    return result('Monitoring only', 'We’re monitoring this program. Email alerts aren’t available yet.');
  }
  if (watched && program.requiresConfirmation && !confirmed) {
    return result('Confirm eligibility', 'Email waits until you confirm the program requirements.', 'confirm');
  }
  if ((program.requiresConfirmation || liveOpening) && !watched) {
    return result('Eligibility required', 'Select Get alerts to review the requirements for this program.');
  }
  if (!email) return result('Email unverified', 'We could not verify your email settings.', 'settings');
  if (id === exploreId && watched && confirmed) {
    if (!email.active) return result('Email off', 'Activate email for future verified US Explore openings for your confirmed year.', 'activate');
    if (email.classConflicts.includes(id)) return result('Check your class year', 'Your active email settings must match the year you confirmed.', 'settings');
  }
  if (!email.active) return result('Email off', watched
    ? 'Turn on email to receive eligible updates.'
    : 'Turn on email for personalized recommendations and programs you follow.', 'activate');
  if (email.classConflicts.includes(id)) return result('Class year mismatch', 'Your active class year excludes this program.', 'settings');
  if (watched && id === seoCoreId) {
    return result('Waiting for verification', 'Email is on hold until the 2027 Core application and dates are verified.');
  }
  if (watched && email.waitingForForm?.includes(id)) {
    if (id === coursesId) return result('Waiting for verification', 'Email waits for a fresh check of the Spring 2027 dates and application link.');
    return result('Waiting for verification', 'Email waits for a fresh check of the application form.');
  }
  const eligibility = openingEligibility(program, watched, evidence, attempts);
  if (!eligibility.eligible) {
    return result('Opening alerts paused', eligibility.suppressionReason.includes('application') ||
      eligibility.suppressionReason.includes('applied')
      ? 'You already recorded an application. Repeat opening alerts are suppressed.'
      : 'Your eligibility feedback excludes this opening.');
  }
  // Coverage describes a configured subscription, even during a platform pause.
  const covered = (label, text, alertsOn = false) => ({
    ...result(label, text, 'settings'), covered: true, alertsOn,
  });
  if (email.opportunityEmailPaused && (watched || email.focusIds.includes(id))) {
    return covered('Delivery paused', 'Your subscription is active. Opportunity emails are temporarily paused.');
  }
  if (id === exploreId && watched) return covered('Conditional alerts',
    'Only a verified US Summer 2027 opening for your confirmed year can trigger email.');
  if (watched && liveOpening) return covered('Alerts on',
    'Only verified new openings qualify. Deadline reminders need separately reviewed dates.', true);
  if (watched) return covered('Alerts on',
    'You’ll get eligible updates for ' + timingDescription(email.sendTiming) + '. Existing openings won’t be resent.', true);
  if (email.focusIds.includes(id)) return covered('Preference match',
    'Eligible for recommendations and ' + timingDescription(email.sendTiming) + '. Get alerts to keep following it if your interests change.');
  return result('Outside preferences', 'Get alerts for this program without changing your interests.');
}
