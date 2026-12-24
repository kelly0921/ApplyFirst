import { mountVerification } from './verification';
import { WelcomeSetup, WelcomeComplete, WatchEmailPrompt } from './WelcomeSetup';
import InvitationOutreach, { AlertReminderOutreach } from './InvitationOutreach';
import BetaOverview from './BetaOverview';
import BetaEngagement from './BetaEngagement';
import { MetricExplorer, MetricBar, MonitoringOverview, ProgramRanking } from './BetaDetails';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { akunaSessions, confirmationKey, timingConfirmationKey } from './confirmed-watch.js';
import { exploreId, exploreKey, exploreCycle } from './explore.js';
import { canOfferWatchEmail, programNotice, timingDescription } from './notification-status.js';
import { matchProgramToFocus } from '../workers/proactive-delivery.js';
import './styles.css';
import programsScreenshot from '../docs/assets/screenshots/applyfirst-programs-desktop.png';
import programStatusMixScreenshot from '../docs/assets/screenshots/applyfirst-program-status-mix-desktop.png';
import { reportClientIssue } from './client-observability';
import { fetchJson, postJson, postProductEvent } from './http';
import {
  createApplicationAttempt,
  applySignupDefaults,
  needsFirstSetup,
  readWorkspaceData,
  loadBetaWorkspace,
  mergeWorkspaceChanges,
  watchReadiness,
  canUseConfirmedLink,
  saveApplicationOutcome,
  saveBetaWorkspace,
  saveProgramEvidence,
  saveProgramWatch,
} from './workspace-api';
import { createSourceAnalysis, getSourceReviewDecision } from './monitoring';
import { getOpportunityDiscoveryScope, isCoreOpportunity } from './opportunity-scope';
import { getPublicOpportunityStatusUpdate } from './public-opportunity-status';
import {
  confidenceLabels,
  filterOptions,
  getMonitorSignal,
  getMonitoringReadiness,
  canUseLiveTiming,
  getOpportunityTracks,
  getSourceUpdatePlan,
  getVerificationPriority,
  getVerificationState,
  opportunities,
  priorityLabels,
  statusLabels,
  verificationLabels,
} from './opportunities';

const quickViews = [
  { id: 'all', label: 'All' },
  { id: 'Freshman', label: 'Freshman' },
  { id: 'Sophomore', label: 'Sophomore' },
  { id: 'All class years', label: 'All Years' },
];

const appViews = ['monitor', 'alerts', 'contribute', 'maintainer'];

const savedStorageKey = 'applyfirst-shortlist';
const alertStorageKey = 'applyfirst-alert-preview';
const verificationStorageKey = 'applyfirst-verification-edits';
const sourceCheckLogStorageKey = 'applyfirst-source-check-log';
const waitlistStorageKey = 'applyfirst-waitlist-intent';
const contributionStorageKey = 'applyfirst-student-contributions';
const accessStorageKey = 'applyfirst-beta-access';
const accessCodeStorageKey = 'applyfirst-beta-access-code';
const onboardingStorageKey = 'applyfirst-onboarding-progress';
const betaAlertSetupStorageKey = 'applyfirst-beta-alert-setup';
const betaOutcomeStorageKey = 'applyfirst-beta-outcome';
const analyticsSessionStorageKey = 'applyfirst-analytics-session';
const deliveryEntryStorageKey = 'applyfirst-delivery-entry';
const deliveryEntrySources = new Set([
  'manual_library',
  'search',
  'watched_program_alert',
  'focus_match_alert',
  'personalized_discovery_digest',
  'prepare_alert',
  'direct_or_shared_link',
  'unknown',
]);
const inviteCodes = ['EARLYACCESS'];
const betaWorkspaceInviteCodePattern = /^AF-[A-Z0-9][A-Z0-9-]{4,58}[A-Z0-9]$/;
const phaseOneTarget = 25;
const waitlistEndpoint = import.meta.env.VITE_WAITLIST_ENDPOINT ?? '';
const contributionEndpoint = import.meta.env.VITE_CONTRIBUTION_ENDPOINT ?? '';
const alertEndpoint = import.meta.env.VITE_ALERT_ENDPOINT ?? waitlistEndpoint;
const watchEndpoint = import.meta.env.VITE_WATCH_ENDPOINT ?? '';
const turnstileSiteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '';
const textAlertsEnabled = import.meta.env.VITE_TEXT_ALERTS_ENABLED === 'true';
const defaultAlertPrefs = {
  classYear: '',
  roleTrack: '',
  priority: 'all',
  notificationMode: 'waitlist',
  sendTiming: 'openAndDeadline',
};
const newProgramOpportunityTypes = [
  'Applied AI Experience',
  'Discovery Program',
  'Fellowship',
  'Startup / VC Fellowship',
  'Winternship',
  'Scholarship / Funding',
  'Conference / Travel Funding',
  'Community / Prep Program',
  'Full-Time Alternative',
];
const defaultNewProgramCandidate = {
  programName: '',
  organization: '',
  officialUrl: '',
  opportunityType: '',
  roles: '',
  classYears: '',
  location: '',
  format: '',
  duration: '',
  applicationStatus: '',
  deadline: '',
  evidenceDate: '',
  evidenceNote: '',
  fitReason: '',
  duplicateType: 'new_program',
  duplicateProgramId: '',
  confidence: 'needs_review',
  source: 'maintainer_research',
};
const defaultOnboardingProgress = {
  browseWithoutAlerts: false,
  browsed: false,
  saved: false,
  focused: false,
  alerted: false,
  improved: false,
  dismissed: false,
};
const libraryPriorityLabels = {
  recommended: 'Recommended Programs',
  foundation: 'Prep Resources',
};
const libraryDiscoveryScopeLabels = {
  core: 'Core',
  all: 'All Records',
};
const coreCategoryOptions = filterOptions.categories.filter((category) =>
  opportunities.some((opportunity) => opportunity.category === category && isCoreOpportunity(opportunity)),
);
const librarySortOptions = [
  { value: 'actSoon', label: 'Act Soon' },
  { value: 'recentlyVerified', label: 'Recently Verified' },
  { value: 'alphabetical', label: 'A-Z' },
];
const opportunityStatusSortOrder = {
  deadlineSoon: 0,
  open: 1,
  expectedSoon: 2,
  watching: 3,
  closed: 4,
  verifyManually: 5,
};
const coreOpportunities = opportunities.filter(isCoreOpportunity);

function inferClassYearPreference(value = '') {
  const normalizedValue = value.toLowerCase();

  if (normalizedValue.includes('fresh') || normalizedValue.includes('first')) {
    return 'Freshman';
  }

  if (normalizedValue.includes('soph')) {
    return 'Sophomore';
  }

  return '';
}

function inferRoleTrackPreference(value = '') {
  const normalizedValue = value.toLowerCase();

  if (normalizedValue.match(/\bpm\b|product/)) {
    return 'Product Management';
  }

  if (normalizedValue.match(/quant|trading|finance|fintech/)) {
    return 'Quant / Finance';
  }

  if (normalizedValue.match(/design|ux|ui/)) {
    return 'Design';
  }

  if (normalizedValue.match(/fellowship|scholarship|conference|funding|community|access|prep/)) {
    return 'Access & Prep';
  }

  if (normalizedValue.match(/software|engineering|\bswe\b|developer|coding/)) {
    return 'Software Engineering';
  }

  return '';
}

function createAlertPrefsFromIntent(intent, basePrefs = defaultAlertPrefs) {
  if (!intent) {
    return basePrefs;
  }

  const inferredRoleTrack = intent.interest ? inferRoleTrackPreference(intent.interest) : '';

  return {
    ...basePrefs,
    classYear: intent.classYear ? inferClassYearPreference(intent.classYear) : basePrefs.classYear,
    roleTrack: inferredRoleTrack || basePrefs.roleTrack,
  };
}

function isPreferenceUnset(value) {
  return !value;
}

function getInitialView() {
  try {
    const requestedView = new URLSearchParams(window.location.search).get('view');
    return appViews.includes(requestedView) ? requestedView : 'monitor';
  } catch {
    return 'monitor';
  }
}

function getInitialSearchQuery() {
  try {
    return new URLSearchParams(window.location.search).get('q')?.trim() ?? '';
  } catch {
    return '';
  }
}

function getInitialSelectedId() {
  try {
    const requestedProgram = new URLSearchParams(window.location.search).get('program')?.trim();

    return opportunities.some((opportunity) => opportunity.id === requestedProgram) ? requestedProgram : '';
  } catch {
    return '';
  }
}

function getInitialDeliveryEntryContext() {
  try {
    const params = new URLSearchParams(window.location.search);
    const programId = params.get('program')?.trim() || '';
    const requestedSource = params.get('entrySource')?.trim().toLowerCase() || '';
    const deliveryToken = params.get('delivery')?.trim() || '';

    if (programId && requestedSource && deliveryEntrySources.has(requestedSource) && /^[A-Za-z0-9_-]{32,240}$/.test(deliveryToken)) {
      const context = {
        programId,
        entrySource: requestedSource,
        deliveryToken,
        capturedAt: new Date().toISOString(),
        fromUrl: true,
      };
      window.sessionStorage.setItem(deliveryEntryStorageKey, JSON.stringify(context));
      return context;
    }

    if (programId) {
      return {
        programId,
        entrySource: 'direct_or_shared_link',
        deliveryToken: '',
        capturedAt: new Date().toISOString(),
        fromUrl: false,
      };
    }

    const stored = JSON.parse(window.sessionStorage.getItem(deliveryEntryStorageKey) || 'null');
    const age = Date.now() - Date.parse(stored?.capturedAt || '');
    if (
      stored?.programId &&
      deliveryEntrySources.has(stored.entrySource) &&
      Number.isFinite(age) &&
      age >= 0 &&
      age <= 24 * 60 * 60 * 1000
    ) {
      return stored;
    }
  } catch {
    // Delivery context is optional and should not interrupt the product.
  }

  return null;
}

function isReviewToolsRequested() {
  try {
    const params = new URLSearchParams(window.location.search);
    return params.has('reviewTools') || params.has('maintainer') || params.get('view') === 'maintainer';
  } catch {
    return false;
  }
}

function isCleanCaptureMode() {
  try {
    return new URLSearchParams(window.location.search).get('capture') === 'clean';
  } catch {
    return false;
  }
}

function isPrivacyViewRequested() {
  try {
    return new URLSearchParams(window.location.search).get('view') === 'privacy';
  } catch {
    return false;
  }
}

function getWaitlistConfirmationState() {
  try {
    const state = new URLSearchParams(window.location.search).get('waitlist');
    return ['confirmed', 'expired', 'invalid'].includes(state) ? state : '';
  } catch {
    return '';
  }
}

const notificationModeLabels = {
  local: 'Local Preview',
  waitlist: 'Email Waitlist',
  saved: 'Saved Program Updates',
};

const sendTimingLabels = {
  openOnly: 'Openings Only',
  openAndDeadline: 'Openings & Deadlines',
  prepOpenDeadline: 'Prep, Openings & Deadlines',
};

const feedbackIssueTypes = [
  'Opening Date Looks Wrong',
  'Deadline Looks Wrong',
  'Eligibility Looks Wrong',
  'Broken or Wrong Link',
  'Program Status Looks Outdated',
  'Missing Program',
  'Should Have Alerts',
  'Confusing Label or Type',
  'Duplicate Program',
  'Other Feedback',
];

const programRelevanceOptions = [
  { value: 'this_cycle', label: 'Yes, this cycle' },
  { value: 'future_cycle', label: 'Yes, a future cycle' },
  { value: 'not_a_fit', label: 'Not a fit' },
  { value: 'not_eligible', label: 'Not eligible' },
  { value: 'eligibility_unclear', label: "Not sure if I'm eligible" },
];

const eligibilityUnclearOptions = [
  { value: 'class_year', label: 'Graduation Year or Class Year' },
  { value: 'major_or_field', label: 'Major or Field' },
  { value: 'location', label: 'Location' },
  { value: 'work_authorization', label: 'Work Authorization' },
  { value: 'experience_requirements', label: 'Experience Requirements' },
  { value: 'other', label: 'Other' },
];

const applicationOutcomeOptions = [
  { value: 'pending', label: 'Still waiting' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'not_selected', label: 'Not selected' },
  { value: 'withdrew', label: 'Withdrew' },
  { value: 'did_not_complete', label: 'Did not complete' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
];

const testerSegmentOptions = [
  { value: 'unknown', label: 'Not Classified' },
  { value: 'rsa_assisted', label: 'RSA-Assisted' },
  { value: 'independent_waitlist', label: 'Independent / Waitlist' },
  { value: 'other', label: 'Other Beta Group' },
];

const landingExampleProgramIds = [
  'seo-tech-developer-core',
  'akuna-trading-sneak-peek-2027-may',
  'claude-corps-2027',
];

const landingExamplePresentationById = {
  'seo-tech-developer-core': {
    stage: 'Underclassman',
    summary: 'Sophomores build coding and interview skills through virtual training and a summer residency.',
  },
  'akuna-trading-sneak-peek-2027-may': {
    stage: 'College',
    summary: 'Explore options trading in Chicago. Akuna covers travel and housing for selected participants.',
  },
  'claude-corps-2027': {
    stage: 'New Grad / Early Career',
    summary: 'Spend a year helping nonprofits use AI in a paid, full-time fellowship.',
  },
};

const hostQualifiedTitleIds = new Set([
  'palantir-american-tech-fellowship',
  'jane-street-fttp-watch',
  'virtu-womens-winternship-watch',
  'hackny-public-interest-lab',
  'codepath-career-ready-courses',
  'forage-virtual-experience',
  'jane-street-see-watch',
  'jpmorgan-career-ed-you-watch',
  'bloomberg-nextgen-leadership-summit',
  'jane-street-bridge-watch',
  'jane-street-preview-watch',
  'jane-street-qtc-watch',
  'jane-street-wise-watch',
  'jane-street-amp-watch',
  'capital-one-analyst-summit',
  'capital-one-tech-summit',
  'capital-one-product-summit',
  'capital-one-analyst-early-internship',
  'develop-for-good-student-projects',
  'duolingo-thrive-program-watch',
  'citadel-datathon-watch',
  'citadel-trading-invitational-watch',
  'citadel-conference-travel-grant',
  'break-through-tech-ai-program',
  'break-through-tech-sprinternship',
  'two-sigma-freshman-swe-watch',
  'rewriting-the-code-community',
  'colorstack-membership',
]);

function normalizeTitlePart(value = '') {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function getOpportunityDisplayTitle(opportunity) {
  if (!opportunity) {
    return '';
  }

  const title = opportunity.name;
  const normalizedTitle = normalizeTitlePart(title);
  const normalizedOrganization = normalizeTitlePart(opportunity.organization);

  if (
    hostQualifiedTitleIds.has(opportunity.id) &&
    normalizedOrganization &&
    !normalizedTitle.includes(normalizedOrganization)
  ) {
    return `${opportunity.organization} ${title}`;
  }

  return title;
}

function getOpportunityDisplaySubtitle(opportunity) {
  const title = getOpportunityDisplayTitle(opportunity);
  const normalizedTitle = normalizeTitlePart(title);
  const normalizedOrganization = normalizeTitlePart(opportunity.organization);

  return normalizedOrganization && normalizedTitle.includes(normalizedOrganization)
    ? opportunity.category
    : opportunity.organization;
}

function getAnalyticsSessionId() {
  try {
    const existing = window.sessionStorage.getItem(analyticsSessionStorageKey);

    if (existing) {
      return existing;
    }

    const sessionId = crypto.randomUUID();
    window.sessionStorage.setItem(analyticsSessionStorageKey, sessionId);
    return sessionId;
  } catch {
    return crypto.randomUUID();
  }
}

function sendProductEvent(workerBaseUrl, accessCode, sessionId, eventName, details = {}) {
  if (!workerBaseUrl || !isWorkspaceInviteCode(accessCode)) {
    return Promise.resolve();
  }

  return postProductEvent(`${workerBaseUrl}/analytics/events`, {
    accessCode,
    sessionId,
    eventId: crypto.randomUUID(),
    eventName,
    setupFlow: details.setupFlow,
    occurredAt: new Date().toISOString(),
    programId: details.programId || '',
    outcome: details.outcome || '',
    context: details.context || {},
  }, error => logClientIssue('product_event', error, { accessCode, programId: details.programId }));
}

function logClientIssue(operation, error, details = {}) {
  let accessCode = details.accessCode || '';
  let sessionId = '';

  try {
    accessCode ||= window.sessionStorage.getItem(linkSessionKey) || '';
    sessionId = window.sessionStorage.getItem(analyticsSessionStorageKey) || '';
  } catch {
    // Reporting still writes to the local console when browser storage is unavailable.
  }

  void reportClientIssue({
    workerBaseUrl: getWorkerBaseUrl(watchEndpoint),
    accessCode,
    sessionId,
    operation,
    error,
    details: {
      componentStack: details.componentStack || '',
      programId: details.programId || '',
      view: details.view || getClientViewLabel(),
    },
  });
}

function getClientViewLabel() {
  const hashView = String(window.location.hash || '')
    .replace(/^#/, '')
    .split(/[?&/]/, 1)[0];
  return hashView || window.location.pathname || 'unknown';
}

let turnstileScriptPromise;
const turnstileScriptSelector = 'script[data-applyfirst-turnstile]';
const turnstileReadyCallback = '__applyFirstTurnstileReady';
const turnstileLoadTimeoutMs = 15_000;

function loadTurnstileScript() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Turnstile requires a browser.'));
  }

  if (window.turnstile) {
    return Promise.resolve(window.turnstile);
  }

  if (!turnstileScriptPromise) {
    turnstileScriptPromise = new Promise((resolve, reject) => {
      const existingScript = document.querySelector(turnstileScriptSelector);
      existingScript?.remove();

      const script = document.createElement('script');
      let settled = false;

      const cleanup = () => {
        window.clearTimeout(timeoutId);
        delete window[turnstileReadyCallback];
      };
      const fail = (message) => {
        if (settled) return;
        settled = true;
        cleanup();
        script.remove();
        turnstileScriptPromise = undefined;
        reject(new Error(message));
      };
      const timeoutId = window.setTimeout(() => {
        fail('Turnstile took too long to initialize.');
      }, turnstileLoadTimeoutMs);

      window[turnstileReadyCallback] = () => {
        if (settled) return;
        if (!window.turnstile) {
          fail('Turnstile did not initialize.');
          return;
        }

        settled = true;
        cleanup();
        resolve(window.turnstile);
      };

      script.src = `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=${turnstileReadyCallback}`;
      script.async = true;
      script.defer = true;
      script.dataset.applyfirstTurnstile = 'true';
      script.addEventListener('error', () => fail('Turnstile could not load.'), { once: true });
      document.head.appendChild(script);
    });
  }

  return turnstileScriptPromise;
}

function getTurnstileErrorMessage(errorCode) {
  if (errorCode === 'stalled') return 'Verification is taking longer than expected. Retry here without reloading.';
  if (errorCode === '110600' || errorCode === '110620') {
    return 'Verification timed out. Try again when you are ready to submit.';
  }

  if (errorCode === '110200') {
    return 'Verification only works on the main ApplyFirst site. Open applyfirst.kellychen.dev and try again.';
  }

  if (errorCode.startsWith('2005')) {
    return 'Verification was blocked by this browser. Try again or check your content-blocking settings.';
  }

  if (errorCode.startsWith('300') || errorCode.startsWith('600')) {
    return 'The security check was interrupted. Try again or open ApplyFirst in another browser.';
  }

  if (['110100', '110110', '400020', '400021', '400070'].includes(errorCode)) {
    return 'Verification is temporarily unavailable. Please try again later.';
  }

  return 'Verification could not load. Check your connection and try again.';
}

function TurnstileVerification({ action, onTokenChange, resetKey = 0 }) {
  const containerRef = useRef(null);
  const callbackRef = useRef(onTokenChange);
  const [loadState, setLoadState] = useState(turnstileSiteKey ? 'loading' : 'missing');
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [errorCode, setErrorCode] = useState('');

  useEffect(() => {
    callbackRef.current = onTokenChange;
  }, [onTokenChange]);

  useEffect(() => {
    if (!turnstileSiteKey || !containerRef.current) {
      return undefined;
    }

    let cancelled = false;
    setLoadState('loading');
    setErrorCode('');
    callbackRef.current('');

    let dispose;
    loadTurnstileScript()
      .then((turnstile) => {
        if (cancelled || !containerRef.current) return;
        dispose = mountVerification(turnstile, containerRef.current, {
          sitekey: turnstileSiteKey,
          action,
          theme: 'light',
          size: 'flexible',
          retry: 'auto',
          'retry-interval': 5000,
        }, (state, value) => {
          setLoadState(state);
          setErrorCode(state === 'error' ? value : '');
          callbackRef.current(state === 'ready' ? value : '');
        });
      })
      .catch(() => {
        if (!cancelled) setLoadState('error');
      });

    return () => {
      cancelled = true;
      dispose?.();
      callbackRef.current('');
    };
  }, [action, retryAttempt, resetKey]);

  if (!turnstileSiteKey) {
    return <p className="form-helper form-error">Verification is unavailable. Please try again later.</p>;
  }

  return (
    <div className="turnstile-verification" aria-live="polite">
      {loadState === 'loading' && <p className="form-helper">Checking your browser…</p>}
      {loadState === 'retrying' && <p className="form-helper">Restarting verification… Your entries are saved on this form.</p>}
      {loadState === 'interactive' && <p className="form-helper">Complete the security check below.</p>}
      <div ref={containerRef} className="turnstile-widget" />
      {loadState === 'error' ? (
        <div className="turnstile-recovery" data-error-code={errorCode || undefined}>
          <p className="form-helper form-error">{getTurnstileErrorMessage(errorCode)}</p>
          <button className="turnstile-retry-button" type="button" onClick={() => setRetryAttempt((attempt) => attempt + 1)}>
            Try Again
          </button>
        </div>
      ) : null}
      {loadState === 'expired' ? <p className="form-helper">Verification expired. Checking again…</p> : null}
    </div>
  );
}

function normalizeInviteCode(value) {
  return String(value ?? '').trim().toUpperCase().replace(/\s+/g, '');
}

function isWorkspaceInviteCode(value) {
  return betaWorkspaceInviteCodePattern.test(normalizeInviteCode(value)) || isLinkSession(value);
}

function normalizeStoredIds(value) {
  return Array.isArray(value) ? [...new Set(value.map((item) => String(item).trim()).filter(Boolean))] : [];
}

function normalizeCycleLabel(value) {
  return cleanText(value).toLowerCase();
}

function getApplicationCycleLabel(opportunity, appliedAt) {
  if (opportunity?.applicationCycleUnspecified === true) return '';

  const explicitCycle = cleanText(opportunity?.applicationCycleLabel);

  if (explicitCycle) return explicitCycle;

  const date = new Date(appliedAt);
  return Number.isNaN(date.getTime()) ? '' : String(date.getUTCFullYear());
}

function getSortableDate(value = '') {
  const normalized = String(value).replace(/(\d)(st|nd|rd|th)\b/gi, '$1');
  const isoMatch = normalized.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  const monthMatch = normalized.match(
    /\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:,)?\s+20\d{2}\b/i,
  );
  const parsed = Date.parse(isoMatch?.[0] ?? monthMatch?.[0] ?? '');

  return Number.isNaN(parsed) ? Number.POSITIVE_INFINITY : parsed;
}

function compareOpportunityNames(a, b) {
  return a.name.localeCompare(b.name);
}

function compareOpportunityDates(a, b, direction = 'asc') {
  const first = getSortableDate(a);
  const second = getSortableDate(b);

  if (first === second) {
    return 0;
  }

  if (!Number.isFinite(first)) {
    return 1;
  }

  if (!Number.isFinite(second)) {
    return -1;
  }

  return direction === 'desc' ? second - first : first - second;
}

function compareOpportunities(a, b, sortMode) {
  if (sortMode === 'alphabetical') {
    return compareOpportunityNames(a, b);
  }

  if (sortMode === 'recentlyVerified') {
    const checkedDifference = compareOpportunityDates(a.lastChecked, b.lastChecked, 'desc');

    if (checkedDifference !== 0) {
      return checkedDifference;
    }

    const verificationDifference =
      Number(getVerificationState(b) === 'verified') - Number(getVerificationState(a) === 'verified');
    return verificationDifference || compareOpportunityNames(a, b);
  }

  const statusDifference =
    (opportunityStatusSortOrder[a.status] ?? Number.MAX_SAFE_INTEGER) -
    (opportunityStatusSortOrder[b.status] ?? Number.MAX_SAFE_INTEGER);

  if (statusDifference !== 0) {
    return statusDifference;
  }

  const verificationDifference =
    Number(getVerificationState(b) === 'verified') - Number(getVerificationState(a) === 'verified');

  if (verificationDifference !== 0) {
    return verificationDifference;
  }

  const timingDifference = compareOpportunityDates(a.deadline || a.openDate, b.deadline || b.openDate);

  return timingDifference || compareOpportunityNames(a, b);
}

// Link visits use the server workspace, never another user's browser cache.
const noCache = { getItem: () => null, setItem() {}, removeItem() {} };
function App({ linkSession = '', onExit, onSignIn, signupEmail = '', firstInvitation = false }) {
  const storage = () => linkSession ? noCache : window.localStorage;
  const cleanCaptureMode = !linkSession && isCleanCaptureMode();
  const privacyViewRequested = isPrivacyViewRequested();
  const waitlistConfirmationState = getWaitlistConfirmationState();
  const activeWaitlistEndpoint = cleanCaptureMode ? '' : waitlistEndpoint;
  const activeContributionEndpoint = cleanCaptureMode ? '' : contributionEndpoint;
  const activeAlertEndpoint = cleanCaptureMode ? '' : alertEndpoint;
  const activeWatchEndpoint = cleanCaptureMode ? '' : watchEndpoint;
  const [activeView, setActiveView] = useState(() => firstInvitation ? 'alerts' : getInitialView());
  const [hasAccess, setHasAccess] = useState(Boolean(linkSession) || cleanCaptureMode);
  const [activeAccessCode, setActiveAccessCode] = useState(linkSession);
  const [query, setQuery] = useState(() => getInitialSearchQuery());
  const [discoveryScope, setDiscoveryScope] = useState('core');
  const [category, setCategory] = useState('all');
  const [roleTrack, setRoleTrack] = useState('all');
  const [priority, setPriority] = useState('all');
  const [verification, setVerification] = useState('all');
  const [classYear, setClassYear] = useState('all');
  const [timing, setTiming] = useState('all');
  const [status, setStatus] = useState('all');
  const [libraryScope, setLibraryScope] = useState('all');
  const [sortMode, setSortMode] = useState('actSoon');
  const [liveProgramStatuses, setLiveProgramStatuses] = useState({});
  const [liveProgramStatusState, setLiveProgramStatusState] = useState('loading');
  const [selectedId, setSelectedId] = useState(() => getInitialSelectedId());
  const [showInternalTools, setShowInternalTools] = useState(() => isReviewToolsRequested());
  // Server response only. This is a shortcut, never admin authorization.
  const [adminShortcut, setAdminShortcut] = useState(false);
  const canShowConsole = showInternalTools || adminShortcut;
  const [maintainerToken, setMaintainerToken] = useState('');
  const [verificationEdits, setVerificationEdits] = useState(() => {
    try {
      if (cleanCaptureMode) {
        return {};
      }

      return JSON.parse(storage().getItem(verificationStorageKey)) ?? {};
    } catch {
      return {};
    }
  });
  const [sourceCheckLog, setSourceCheckLog] = useState(() => {
    try {
      if (cleanCaptureMode) {
        return {};
      }

      return JSON.parse(storage().getItem(sourceCheckLogStorageKey)) ?? {};
    } catch {
      return {};
    }
  });
  const [alertPrefs, setAlertPrefs] = useState(() => {
    try {
      if (cleanCaptureMode) {
        return defaultAlertPrefs;
      }

      const storedPrefs = JSON.parse(storage().getItem(alertStorageKey));

      if (storedPrefs) {
        return {
          ...defaultAlertPrefs,
          ...storedPrefs,
        };
      }

      const storedIntent = JSON.parse(storage().getItem(waitlistStorageKey));

      if (storedIntent) {
        return createAlertPrefsFromIntent(storedIntent);
      }

      return {
        ...defaultAlertPrefs,
      };
    } catch {
      return defaultAlertPrefs;
    }
  });
  const [waitlistIntent, setWaitlistIntent] = useState(() => {
    try {
      if (cleanCaptureMode) {
        return null;
      }

      return JSON.parse(storage().getItem(waitlistStorageKey)) ?? null;
    } catch {
      return null;
    }
  });
  const [studentContributions, setStudentContributions] = useState(() => {
    try {
      if (cleanCaptureMode) {
        return [];
      }

      return JSON.parse(storage().getItem(contributionStorageKey)) ?? [];
    } catch {
      return [];
    }
  });
  const [savedIds, setSavedIds] = useState(() => {
    try {
      if (cleanCaptureMode) {
        return [];
      }

      return JSON.parse(storage().getItem(savedStorageKey)) ?? [];
    } catch {
      return [];
    }
  });
  const [onboardingProgress, setOnboardingProgress] = useState(() => {
    try {
      if (cleanCaptureMode) {
        return defaultOnboardingProgress;
      }

      return {
        ...defaultOnboardingProgress,
        ...(JSON.parse(storage().getItem(onboardingStorageKey)) ?? {}),
      };
    } catch {
      return defaultOnboardingProgress;
    }
  });
  const [betaAlertSetup, setBetaAlertSetup] = useState(() => {
    try {
      if (cleanCaptureMode) {
        return null;
      }

      return JSON.parse(storage().getItem(betaAlertSetupStorageKey)) ?? null;
    } catch {
      return null;
    }
  });
  const [betaOutcome, setBetaOutcome] = useState(() => {
    try {
      if (cleanCaptureMode) {
        return null;
      }

      return JSON.parse(storage().getItem(betaOutcomeStorageKey)) ?? null;
    } catch {
      return null;
    }
  });
  const [programEvidence, setProgramEvidence] = useState({});
  const [programEvidenceState, setProgramEvidenceState] = useState('idle');
  const [applicationAttempts, setApplicationAttempts] = useState([]);
  const [applicationAttemptsState, setApplicationAttemptsState] = useState('idle');
  const [applicationMutationState, setApplicationMutationState] = useState({});
  const [programWatchState, setProgramWatchState] = useState('idle');
  const [emailStatus, setEmailStatus] = useState(null);
  const [watchRevision, setWatchRevision] = useState(0);
  const refreshWatches = () => setWatchRevision(value => value + 1);
  const [watchMutationState, setWatchMutationState] = useState({});
  const [watchIntentProgramIds, setWatchIntentProgramIds] = useState([]);
  const [watchConfirmations, setConfirmedWatches] = useState({});
  const confirmedWatches = { ...watchConfirmations, [exploreId]:
    Boolean(exploreKey(alertPrefs.classYear)) && watchConfirmations[exploreId] === alertPrefs.classYear };
  const [lastSavedId, setLastSavedId] = useState(null);
  const [workspaceSyncState, setWorkspaceSyncState] = useState('idle');
  const [workspaceSyncError, setWorkspaceSyncError] = useState('');
  const [workspaceRetryKey, setWorkspaceRetryKey] = useState(0);
  const workspaceBase = useRef(null);
  const latestWorkspace = useRef(null);
  const [syncReview, setSyncReview] = useState(null);
  const [alertRevision, setAlertRevision] = useState('');
  const acceptedAlertRevision = useRef('');
  const [refreshWorkspace, setRefreshWorkspace] = useState(false);
  // Keep the verified contact separate from the public form and the workspace snapshot.
  const [signupPrefill, setSignupPrefill] = useState(null);
  const [welcomeComplete, setWelcomeComplete] = useState(false);
  const [watchOffer, setWatchOffer] = useState(null);
  const offerDismissed = useRef(false);
  const initialReminderIds = useRef(null);
  const reviewingWatch = watchOffer?.reviewing === true;
  const analyticsSessionIdRef = useRef(cleanCaptureMode ? '' : getAnalyticsSessionId());
  const deliveryEntryContextRef = useRef(cleanCaptureMode || linkSession ? null : getInitialDeliveryEntryContext());
  const viewedProgramIdsRef = useRef(new Set());
  const lastTrackedSearchRef = useRef('');
  const applicationAttemptInFlightRef = useRef(new Set());
  const ordinaryApplicationAttemptKeysRef = useRef(new Set());
  const applicationAttemptInteractionAtRef = useRef(new Map());

  useEffect(() => {
    if (cleanCaptureMode) {
      return undefined;
    }

    const handleRuntimeError = (event) => {
      const error = event.error instanceof Error
        ? event.error
        : new Error(event.message || 'Unhandled browser error.');
      logClientIssue('runtime_error', error, { view: activeView });
    };
    const handleUnhandledRejection = (event) => {
      const error = event.reason instanceof Error
        ? event.reason
        : new Error(String(event.reason || 'Unhandled promise rejection.'));
      logClientIssue('unhandled_promise', error, { view: activeView });
    };

    window.addEventListener('error', handleRuntimeError);
    window.addEventListener('unhandledrejection', handleUnhandledRejection);

    return () => {
      window.removeEventListener('error', handleRuntimeError);
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, [activeView, cleanCaptureMode]);

  useEffect(() => {
    if (!deliveryEntryContextRef.current?.fromUrl) return;

    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('entrySource');
      url.searchParams.delete('delivery');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      deliveryEntryContextRef.current = { ...deliveryEntryContextRef.current, fromUrl: false };
    } catch {
      // Leaving the parameters in place is harmless if History API access fails.
    }
  }, []);

  const opportunityRecords = useMemo(
    () =>
      opportunities.map((opportunity) => {
        const liveUpdate = getPublicOpportunityStatusUpdate(
          opportunity,
          liveProgramStatuses[opportunity.id],
          liveProgramStatusState,
        );

        return {
          ...opportunity,
          ...(liveUpdate ?? {}),
          ...(verificationEdits[opportunity.id] ?? {}),
          hasLocalVerificationEdit: Boolean(verificationEdits[opportunity.id]),
        };
      }),
    [liveProgramStatusState, liveProgramStatuses, verificationEdits],
  );

  useEffect(() => {
    const workerBaseUrl = getWorkerBaseUrl(activeWatchEndpoint);

    if (!workerBaseUrl || cleanCaptureMode) {
      return undefined;
    }

    let cancelled = false;

    const refreshLibraryStatus = () => {
      fetchJson(`${workerBaseUrl}/library/status`)
        .then((payload) => {
          if (cancelled || !Array.isArray(payload.programs)) {
            return;
          }

          setLiveProgramStatuses(
            Object.fromEntries(
              payload.programs
                .filter((program) => program?.programId)
                .map((program) => [program.programId, program]),
            ),
          );
          setLiveProgramStatusState('loaded');
        })
        .catch(() => {
          setLiveProgramStatuses({});
          setLiveProgramStatusState('unavailable');
        });
    };

    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') {
        refreshLibraryStatus();
      }
    };

    refreshLibraryStatus();
    const refreshTimer = window.setInterval(refreshLibraryStatus, 5 * 60 * 1000);
    document.addEventListener('visibilitychange', refreshWhenVisible);

    return () => {
      cancelled = true;
      window.clearInterval(refreshTimer);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [activeWatchEndpoint, cleanCaptureMode]);

  const verificationQueueItems = useMemo(
    () =>
      opportunityRecords
        .filter((item) => !getMonitoringReadiness(item).alertable)
        .map((item) => ({
          opportunity: item,
          priority: getVerificationPriority(item),
          readiness: getMonitoringReadiness(item),
        }))
        .sort((a, b) => b.priority.score - a.priority.score || a.opportunity.name.localeCompare(b.opportunity.name)),
    [opportunityRecords],
  );

  const applicationAttemptsByProgram = useMemo(
    () => applicationAttempts.reduce((grouped, attempt) => ({
      ...grouped,
      [attempt.programId]: [...(grouped[attempt.programId] ?? []), attempt],
    }), {}),
    [applicationAttempts],
  );
  const activeSavedIdSet = useMemo(() => new Set(savedIds), [savedIds]);
  const historyProgramIdSet = useMemo(
    () => new Set(applicationAttempts.map((attempt) => attempt.programId)),
    [applicationAttempts],
  );
  const activeWatchIntentIdSet = useMemo(
    () => new Set(watchIntentProgramIds),
    [watchIntentProgramIds],
  );

  const filtered = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return opportunityRecords.filter((opportunity) => {
      const searchText = [
        opportunity.name,
        opportunity.organization,
        opportunity.category,
        opportunity.audienceLabel,
        opportunity.eligibilitySummary,
        opportunity.why,
        opportunity.prep,
        opportunity.funding,
        opportunity.location,
        getMonitorSignal(opportunity).priorityLabel,
        getMonitorSignal(opportunity).alertReadinessLabel,
        getMonitorSignal(opportunity).sourceSignal.label,
        verificationLabels[getVerificationState(opportunity)],
        ...getOpportunityTracks(opportunity),
        ...opportunity.tags,
        ...opportunity.classYears,
      ]
        .join(' ')
        .toLowerCase();

      return (
        (!normalizedQuery || searchText.includes(normalizedQuery)) &&
        (libraryScope !== 'all' || discoveryScope === 'all' || getOpportunityDiscoveryScope(opportunity) === 'core') &&
        (libraryScope === 'all' ||
          (libraryScope === 'saved' && activeSavedIdSet.has(opportunity.id)) ||
          (libraryScope === 'history' && historyProgramIdSet.has(opportunity.id))) &&
        (roleTrack === 'all' || getOpportunityTracks(opportunity).includes(roleTrack)) &&
        (priority === 'all' ||
          (priority === 'recommended'
            ? ['high', 'watch'].includes(getMonitorSignal(opportunity).priority)
            : getMonitorSignal(opportunity).priority === priority)) &&
        (!showInternalTools || verification === 'all' || getVerificationState(opportunity) === verification) &&
        (category === 'all' || opportunity.category === category) &&
        (classYear === 'all' || opportunity.classYears.includes(classYear)) &&
        (timing === 'all' || opportunity.timing === timing) &&
        (status === 'all' || opportunity.status === status)
      );
    });
  }, [activeSavedIdSet, category, classYear, discoveryScope, historyProgramIdSet, libraryScope, opportunityRecords, priority, query, roleTrack, showInternalTools, status, timing, verification]);

  const sortedFiltered = useMemo(
    () => [...filtered].sort((a, b) => compareOpportunities(a, b, sortMode)),
    [filtered, sortMode],
  );

  const selectedOpportunity = sortedFiltered.find((item) => item.id === selectedId) ?? sortedFiltered[0] ?? null;
  useEffect(() => {
    if (watchOffer && ((!watchOffer.reviewing && watchOffer.id !== selectedOpportunity?.id) || activeView !== 'monitor' ||
        emailStatus?.active || !hasAccess)) setWatchOffer(null);
  }, [watchOffer, selectedOpportunity?.id, activeView, emailStatus?.active, hasAccess]);
  const activeSavedIds = [...activeSavedIdSet];
  const savedOpportunities = opportunityRecords.filter((item) => activeSavedIdSet.has(item.id));
  const watchIntentOpportunities = opportunityRecords.filter(item => activeWatchIntentIdSet.has(item.id))
    .map(item => ({ ...item, notice: programNotice(item, emailStatus, true, confirmedWatches[item.id],
      programEvidence[item.id], applicationAttemptsByProgram[item.id]) }));
  const alertPreviewMatches = useMemo(
    () =>
      opportunityRecords.filter((opportunity) => {
        if (activeWatchIntentIdSet.has(opportunity.id) || opportunity.deliveryEnabled === false ||
            opportunity.requiresConfirmation || emailStatus?.watchOnlyIds?.includes(opportunity.id)) return false;
        return matchProgramToFocus(alertPrefs, {
          classYears: opportunity.classYears,
          roleTracks: getOpportunityTracks(opportunity),
          priority: getMonitorSignal(opportunity).priority,
        }).matches;
      }),
    [alertPrefs, opportunityRecords, activeWatchIntentIdSet, emailStatus],
  );
  const alertablePreviewCount = alertPreviewMatches.filter((item) => getMonitoringReadiness(item).alertable).length;
  const alertStrategy = useMemo(
    () => getAlertStrategy(alertPrefs, alertPreviewMatches, alertablePreviewCount),
    [alertPrefs, alertPreviewMatches, alertablePreviewCount],
  );
  const verifiedCount = opportunityRecords.filter((item) => item.confidence === 'high').length;
  const readinessPercent = Math.min(Math.round((opportunityRecords.length / phaseOneTarget) * 100), 100);
  const alertableCount = opportunityRecords.filter((item) => getMonitoringReadiness(item).alertable).length;
  const visibleLibraryRecords = discoveryScope === 'core'
    ? opportunityRecords.filter(isCoreOpportunity)
    : opportunityRecords;
  const visibleLibraryVerifiedCount = visibleLibraryRecords.filter((item) => item.confidence === 'high').length;
  const visibleReadySoonCount = visibleLibraryRecords.filter((item) =>
    ['open', 'expectedSoon', 'deadlineSoon'].includes(item.status),
  ).length;
  const showReviewToolsToggle =
    showInternalTools ||
    isReviewToolsRequested();

  const guideProgress = {
    ...onboardingProgress,
    saved: onboardingProgress.saved || savedIds.length > 0,
    focused:
      onboardingProgress.focused ||
      [alertPrefs.classYear, alertPrefs.roleTrack, alertPrefs.sendTiming].every(Boolean),
    alerted: emailStatus?.active === true,
    improved: onboardingProgress.improved || studentContributions.length > 0,
  };
  const onboardingComplete = ['focused', 'alerted', 'browsed', 'saved'].every((step) => guideProgress[step]);
  const showFirstSessionGuide = !onboardingProgress.dismissed && !onboardingComplete;
  const canSyncWorkspace = hasAccess && isWorkspaceInviteCode(activeAccessCode) && Boolean(getWorkerBaseUrl(activeWatchEndpoint));
  const mutationTracking = (programId) => {
    const delivery = deliveryEntryContextRef.current;
    return {
      sessionId: analyticsSessionIdRef.current,
      entrySource: query.trim() ? 'search' : 'manual_library',
      ...(delivery && delivery.programId === programId && {
        deliveryProgramId: programId, deliveryToken: delivery.deliveryToken,
      }),
    };
  };

  const trackProductEvent = (eventName, details = {}) => {
    const context = { ...(details.context || {}) };
    const deliveryContext = deliveryEntryContextRef.current;

    if (details.programId && deliveryContext?.programId === details.programId) {
      context.entrySource = deliveryContext.entrySource;
      if (deliveryContext.deliveryToken) context.deliveryToken = deliveryContext.deliveryToken;
    } else if (details.programId && !context.entrySource) {
      context.entrySource = query.trim() ? 'search' : 'manual_library';
    }

    return sendProductEvent(
      getWorkerBaseUrl(activeWatchEndpoint),
      activeAccessCode,
      analyticsSessionIdRef.current,
      eventName,
      { ...details, context },
    );
  };

  const workspaceFrom = payload => {
    if (!Number.isSafeInteger(payload.revision) || !payload.alertRevision) throw new Error('Missing workspace revision.');
    const state = payload.state || {};
    return {
      savedIds: normalizeStoredIds(state.savedIds),
      watchIntentProgramIds: normalizeStoredIds(state.watchIntentProgramIds),
      alertPrefs: applySignupDefaults({ ...defaultAlertPrefs, ...state.alertPrefs }, payload.prefill),
      betaAlertSetup: state.betaAlertSetup ?? null,
      waitlistIntent: state.waitlistIntent ?? null,
      onboardingProgress: { ...defaultOnboardingProgress, ...state.onboardingProgress, welcomePending: needsFirstSetup(payload) },
      betaOutcome: state.betaOutcome ?? null,
    };
  };

  const hydrateWorkspaceState = (state, prefill) => {
    setSavedIds(state.savedIds);
    setWatchIntentProgramIds(state.watchIntentProgramIds);
    setAlertPrefs(state.alertPrefs);
    setSignupPrefill(prefill ?? null);
    setBetaAlertSetup(state.betaAlertSetup);
    setWaitlistIntent(state.waitlistIntent);
    setOnboardingProgress(state.onboardingProgress);
    setBetaOutcome(state.betaOutcome);
  };

  const createWorkspaceState = () => ({
    savedIds,
    watchIntentProgramIds,
    alertPrefs,
    betaAlertSetup,
    waitlistIntent,
    onboardingProgress,
    betaOutcome,
  });
  latestWorkspace.current = createWorkspaceState();
  const hasPendingEdits = () => Boolean(workspaceBase.current &&
    JSON.stringify(latestWorkspace.current) !== JSON.stringify(workspaceBase.current.state));
  useEffect(() => {
    if (!canSyncWorkspace) return;
    const warnBeforeClosing = event => {
      if (!hasPendingEdits()) return;
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', warnBeforeClosing);
    return () => window.removeEventListener('beforeunload', warnBeforeClosing);
  }, [canSyncWorkspace]);

  useEffect(() => {
    if (cleanCaptureMode) {
      return;
    }

    storage().setItem(savedStorageKey, JSON.stringify(savedIds));
  }, [cleanCaptureMode, savedIds]);

  useEffect(() => {
    if (cleanCaptureMode) {
      return;
    }

    storage().setItem(alertStorageKey, JSON.stringify(alertPrefs));
  }, [alertPrefs, cleanCaptureMode]);

  useEffect(() => {
    if (cleanCaptureMode) {
      return;
    }

    storage().setItem(verificationStorageKey, JSON.stringify(verificationEdits));
  }, [cleanCaptureMode, verificationEdits]);

  useEffect(() => {
    if (cleanCaptureMode) {
      return;
    }

    storage().setItem(sourceCheckLogStorageKey, JSON.stringify(sourceCheckLog));
  }, [cleanCaptureMode, sourceCheckLog]);

  useEffect(() => {
    if (cleanCaptureMode) {
      return;
    }

    if (waitlistIntent) {
      storage().setItem(waitlistStorageKey, JSON.stringify(waitlistIntent));
    } else {
      storage().removeItem(waitlistStorageKey);
    }
  }, [cleanCaptureMode, waitlistIntent]);

  useEffect(() => {
    if (cleanCaptureMode) {
      return;
    }

    storage().setItem(contributionStorageKey, JSON.stringify(studentContributions));
  }, [cleanCaptureMode, studentContributions]);

  useEffect(() => {
    if (cleanCaptureMode) {
      return;
    }

    storage().setItem(onboardingStorageKey, JSON.stringify(onboardingProgress));
  }, [cleanCaptureMode, onboardingProgress]);

  useEffect(() => {
    if (cleanCaptureMode) {
      return;
    }

    if (betaAlertSetup) {
      storage().setItem(betaAlertSetupStorageKey, JSON.stringify(betaAlertSetup));
    } else {
      storage().removeItem(betaAlertSetupStorageKey);
    }
  }, [betaAlertSetup, cleanCaptureMode]);

  useEffect(() => {
    if (cleanCaptureMode) {
      return;
    }

    if (betaOutcome) {
      storage().setItem(betaOutcomeStorageKey, JSON.stringify(betaOutcome));
    } else {
      storage().removeItem(betaOutcomeStorageKey);
    }
  }, [betaOutcome, cleanCaptureMode]);

  useEffect(() => {
    if (cleanCaptureMode) {
      return;
    }

    setAdminShortcut(false);
    setMaintainerToken('');
    if (!hasAccess || !activeAccessCode) {
      setWorkspaceSyncState('idle');
      setWorkspaceSyncError('');
      return;
    }

    if (!isWorkspaceInviteCode(activeAccessCode) || !activeWatchEndpoint) {
      setWorkspaceSyncState('local');
      setWorkspaceSyncError('');
      return;
    }

    let cancelled = false;
    setWorkspaceSyncState('loading');
    setWorkspaceSyncError('');

    loadBetaWorkspace(getWorkerBaseUrl(activeWatchEndpoint), activeAccessCode, signupEmail, analyticsSessionIdRef.current)
      .then((payload) => {
        if (cancelled) {
          return;
        }

        const state = workspaceFrom(payload);
        setAdminShortcut(payload.exists && payload.adminShortcut === true);
        workspaceBase.current = { revision: payload.revision, state };
        setAlertRevision(payload.alertRevision);
        acceptedAlertRevision.current = payload.alertRevision;
        setSyncReview(null);
        hydrateWorkspaceState(state, payload.prefill);
        setWorkspaceSyncState(payload.exists ? 'loaded' : 'new');
      })
      .catch((error) => {
        if (!cancelled) {
          logClientIssue('workspace_load', error, { view: activeView });

          if (error?.status === 403) {
            if (linkSession) {
              onExit(true);
              return;
            }
            try {
              storage().removeItem(accessStorageKey);
              storage().removeItem(accessCodeStorageKey);
            } catch {
              // The current session is still revoked when browser storage is unavailable.
            }
            setActiveAccessCode('');
            setHasAccess(false);
            setActiveView('about');
          }

          setWorkspaceSyncState('loadError');
          setWorkspaceSyncError(
            error?.status === 403
              ? 'This invite code is no longer active. Sign out and enter a current code.'
              : 'Your workspace could not load. Changes are not syncing until you retry.',
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeAccessCode, activeWatchEndpoint, cleanCaptureMode, hasAccess, workspaceRetryKey]);

  useEffect(() => {
    if (
      cleanCaptureMode ||
      !canSyncWorkspace ||
      !['loaded', 'synced'].includes(workspaceSyncState) ||
      programEvidenceState !== 'idle'
    ) {
      return;
    }

    let cancelled = false;
    setProgramEvidenceState('loading');
    readWorkspaceData(`${getWorkerBaseUrl(activeWatchEndpoint)}/analytics/program-evidence`, activeAccessCode)
      .then((payload) => {
        if (cancelled) return;
        setProgramEvidence(
          Object.fromEntries((payload.evidence ?? []).map((item) => [item.programId, item])),
        );
        setProgramEvidenceState('loaded');
      })
      .catch((error) => {
        if (!cancelled) {
          logClientIssue('program_evidence_load', error, { view: activeView });
          setProgramEvidenceState('unavailable');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeAccessCode, activeWatchEndpoint, canSyncWorkspace, cleanCaptureMode, programEvidenceState, workspaceSyncState]);

  useEffect(() => {
    if (
      cleanCaptureMode ||
      !canSyncWorkspace ||
      !['loaded', 'synced'].includes(workspaceSyncState) ||
      applicationAttemptsState !== 'idle'
    ) {
      return;
    }

    let cancelled = false;
    setApplicationAttemptsState('loading');
    readWorkspaceData(`${getWorkerBaseUrl(activeWatchEndpoint)}/analytics/application-attempts`, activeAccessCode)
      .then((payload) => {
        if (cancelled) return;
        setApplicationAttempts(Array.isArray(payload.attempts) ? payload.attempts : []);
        setApplicationAttemptsState('loaded');
      })
      .catch((error) => {
        if (!cancelled) {
          logClientIssue('application_attempts_load', error, { view: activeView });
          setApplicationAttemptsState('unavailable');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    activeAccessCode,
    activeWatchEndpoint,
    applicationAttemptsState,
    canSyncWorkspace,
    cleanCaptureMode,
    workspaceSyncState,
  ]);

  const readiness = !cleanCaptureMode && canSyncWorkspace
    ? watchReadiness(workspaceSyncState) : 'unavailable';
  const canLoadWatches = readiness === 'ready';
  const checkingWatches = readiness === 'pending' ||
    (canLoadWatches && ['idle', 'loading'].includes(programWatchState));
  useEffect(() => {
    if (!canLoadWatches) {
      setEmailStatus(null);
      setProgramWatchState('idle');
      return;
    }

    let cancelled = false;
    setProgramWatchState('loading');
    readWorkspaceData(`${getWorkerBaseUrl(activeWatchEndpoint)}/analytics/program-watches`, activeAccessCode)
      .then((payload) => {
        if (cancelled) return;
        const watches = Array.isArray(payload.watches) ? payload.watches : [];
        initialReminderIds.current ??= onboardingProgress.welcomePending ? [] : payload.emailStatus?.reminderIds ?? [];
        setEmailStatus(payload.emailStatus ?? null);
        setConfirmedWatches(Object.fromEntries(watches.map(watch => [watch.programId,
          watch.programId === exploreId ? watch.confirmedYear : watch.confirmed])));
        setWatchIntentProgramIds(watches.filter(watch => watch.isWatching).map(watch => watch.programId));
        setProgramWatchState('loaded');
      })
      .catch((error) => {
        if (!cancelled) {
          if (linkSession && error?.status === 403) {
            onExit(true);
            return;
          }
          logClientIssue('program_watches_load', error, { view: activeView });
          setEmailStatus(null);
          setProgramWatchState('unavailable');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeAccessCode, activeWatchEndpoint, canLoadWatches, watchRevision]);

  useEffect(() => {
    // Returning from Turnstile or another tab must not disable the first click.
    // Initial load, explicit retries and the post-save refresh still run above.
    if (!canLoadWatches || onboardingProgress.welcomePending || reviewingWatch) return;
    const refresh = () => {
      refreshWatches();
      setRefreshWorkspace(true);
    };
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [canLoadWatches, onboardingProgress.welcomePending, reviewingWatch]);

  useEffect(() => {
    if (cleanCaptureMode || !canSyncWorkspace || !['loaded', 'new', 'synced'].includes(workspaceSyncState)) {
      return;
    }

    const previous = workspaceBase.current;
    if (!previous) return;
    const workspaceState = latestWorkspace.current;
    const creating = previous.revision === 0;
    const dirty = creating || hasPendingEdits();
    if (!dirty && !refreshWorkspace) return;
    const baseUrl = getWorkerBaseUrl(activeWatchEndpoint);
    const timer = window.setTimeout(async () => {
      setWorkspaceSyncState(creating ? 'creating' : 'syncing');
      if (refreshWorkspace) setRefreshWorkspace(false);
      try {
        if (!refreshWorkspace) {
          try {
            const saved = await saveBetaWorkspace(baseUrl, activeAccessCode,
              { ...workspaceState, savedAt: new Date().toISOString() }, previous.revision,
              mutationTracking(deliveryEntryContextRef.current?.programId));
            if (workspaceBase.current !== previous) return;
            workspaceBase.current = { revision: saved.revision, state: workspaceState };
            setWorkspaceSyncError('');
            setWorkspaceSyncState('synced');
            return;
          } catch (error) {
            if (error.status !== 409) throw error;
          }
        }
        const fresh = await loadBetaWorkspace(baseUrl, activeAccessCode, signupEmail, analyticsSessionIdRef.current);
        if (workspaceBase.current !== previous) return;
        const remote = workspaceFrom(fresh);
        setAdminShortcut(fresh.exists && fresh.adminShortcut === true);
        if (!fresh.exists && !creating) throw new Error('Workspace is no longer available.');
        if (fresh.revision !== previous.revision || fresh.alertRevision !== alertRevision) {
          // Use the live draft, including clicks made during either network request.
          const { state, conflicts } = mergeWorkspaceChanges(previous.state, latestWorkspace.current, remote);
          workspaceBase.current = { revision: fresh.revision, state: remote };
          hydrateWorkspaceState(state, fresh.prefill);
          if (Object.keys(conflicts).length || fresh.alertRevision !== acceptedAlertRevision.current) {
            setSyncReview(current => ({
              conflicts: { ...current?.conflicts, ...conflicts }, alertRevision: fresh.alertRevision,
            }));
            refreshWatches();
          }
        }
        setWorkspaceSyncError('');
        setWorkspaceSyncState(fresh.exists ? 'synced' : 'new');
      } catch (error) {
        if (workspaceBase.current !== previous) return;
        if (error.status === 403 && linkSession) return onExit(true);
        logClientIssue('workspace_save', error, { view: activeView });
        setWorkspaceSyncError('Your latest changes did not sync. Retry before closing this page.');
        setWorkspaceSyncState(creating ? 'createError' : 'syncError');
      }
    }, refreshWorkspace ? 0 : 700);

    return () => window.clearTimeout(timer);
  }, [
    activeAccessCode,
    activeWatchEndpoint,
    alertPrefs,
    betaAlertSetup,
    betaOutcome,
    canSyncWorkspace,
    cleanCaptureMode,
    onboardingProgress,
    savedIds,
    waitlistIntent,
    watchIntentProgramIds,
    workspaceSyncState,
    refreshWorkspace,
    alertRevision,
  ]);

  const retryWorkspaceSync = () => {
    setWorkspaceSyncError('');
    if (['createError', 'syncError'].includes(workspaceSyncState)) {
      setWorkspaceSyncState(workspaceSyncState === 'createError' ? 'new' : 'loaded');
      return;
    }
    setWorkspaceSyncState('loading');
    setWorkspaceRetryKey((current) => current + 1);
  };

  useEffect(() => {
    if (!canShowConsole && activeView === 'maintainer') {
      setActiveView('monitor');
    }
  }, [activeView, canShowConsole]);

  const showWelcome = canSyncWorkspace && !cleanCaptureMode && onboardingProgress.welcomePending &&
    !emailStatus?.active && !betaAlertSetup;
  const reminderPrograms = !watchOffer && !offerDismissed.current && !betaAlertSetup &&
    !onboardingProgress.alerted && !onboardingProgress.watchReminderDismissed &&
    !syncReview && workspaceSyncState !== 'syncError' && canLoadWatches &&
    programWatchState === 'loaded' ? watchIntentOpportunities.filter(item =>
      initialReminderIds.current?.includes(item.id) && emailStatus?.reminderIds?.includes(item.id) &&
      canOfferWatchEmail(item, emailStatus, confirmedWatches[item.id], alertPrefs,
        programEvidence[item.id], applicationAttemptsByProgram[item.id])) : [];
  const [firstFlow] = useState(() => ({ path: 'onboarding', id: crypto.randomUUID() }));
  const pendingSetup = useRef(new Set());
  const firstViewTracked = useRef(false);
  const trackSetup = (setupFlow, eventName) => {
    if (!canSyncWorkspace || cleanCaptureMode || privacyViewRequested) return;
    if (setupFlow === firstFlow && !canLoadWatches) {
      pendingSetup.current.add(eventName);
      return;
    }
    trackProductEvent(eventName, { setupFlow });
  };
  useEffect(() => {
    if (!canLoadWatches) return;
    for (const name of pendingSetup.current) trackSetup(firstFlow, name);
    pendingSetup.current.clear();
  }, [canLoadWatches]);
  useEffect(() => {
    if (!showWelcome) return;
    const shown = () => {
      if (!document.hidden && !firstViewTracked.current) {
        firstViewTracked.current = true;
        trackSetup(firstFlow, 'setup_viewed');
      }
    };
    shown();
    document.addEventListener('visibilitychange', shown);
    return () => document.removeEventListener('visibilitychange', shown);
  }, [showWelcome, canLoadWatches]);

  useEffect(() => {
    const deliveryContext = deliveryEntryContextRef.current;

    if (
      cleanCaptureMode ||
      !deliveryContext?.programId ||
      selectedOpportunity?.id !== deliveryContext.programId ||
      !canSyncWorkspace ||
      !['loaded', 'synced'].includes(workspaceSyncState) ||
      viewedProgramIdsRef.current.has(deliveryContext.programId)
    ) {
      return;
    }

    viewedProgramIdsRef.current.add(deliveryContext.programId);
    trackProductEvent('program_viewed', {
      programId: deliveryContext.programId,
      context: { view: 'programs', source: 'delivery_deep_link' },
    });
  }, [canSyncWorkspace, cleanCaptureMode, selectedOpportunity?.id, workspaceSyncState]);

  useEffect(() => {
    const normalizedQuery = query.trim().toLowerCase();

    if (
      cleanCaptureMode ||
      !canSyncWorkspace ||
      !['loaded', 'synced'].includes(workspaceSyncState) ||
      normalizedQuery.length < 2 ||
      normalizedQuery === lastTrackedSearchRef.current
    ) {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      lastTrackedSearchRef.current = normalizedQuery;
      trackProductEvent('search_used', {
        context: {
          view: 'programs',
          queryLength: normalizedQuery.length,
          resultCount: filtered.length,
        },
      });
    }, 900);

    return () => window.clearTimeout(timer);
  }, [canSyncWorkspace, cleanCaptureMode, filtered.length, query, workspaceSyncState]);

  const markOnboardingStep = (step) => {
    setOnboardingProgress((currentProgress) =>
      currentProgress[step]
        ? currentProgress
        : {
            ...currentProgress,
            [step]: true,
          },
    );
  };

  const browseProgramsFromGuide = () => {
    markOnboardingStep('browsed');
    window.requestAnimationFrame(() => {
      document.getElementById('library')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const saveBetaAlertSetup = (setup) => {
    if (setup.alertRevision) {
      acceptedAlertRevision.current = setup.alertRevision;
      setAlertRevision(setup.alertRevision);
      setSyncReview(current => current?.alertRevision === setup.alertRevision ? null : current);
      setRefreshWorkspace(true);
    }
    setSignupPrefill(null);
    setBetaAlertSetup({
      ...setup,
      savedAt: new Date().toISOString(),
    });
    markOnboardingStep('focused');
    refreshWatches();
    if (setup.activated) markOnboardingStep('alerted');
  };

  const saveBetaOutcome = (outcome) => {
    const nextOutcome = {
      outcome,
      updatedAt: new Date().toISOString(),
    };

    setBetaOutcome(nextOutcome);
  };

  const saveProgramEvidenceForOpportunity = async (programId, updates) => {
    const opportunity = opportunityRecords.find((item) => item.id === programId);
    const nextEvidence = {
      ...(programEvidence[programId] ?? {}),
      ...updates,
      programId,
      updatedAt: new Date().toISOString(),
      relevanceSource: updates.relevance ? 'explicit' : programEvidence[programId]?.relevanceSource,
      relevanceUpdatedAt: updates.relevance ? new Date().toISOString() : programEvidence[programId]?.relevanceUpdatedAt,
      saveState: 'saving',
    };

    setProgramEvidence((current) => ({ ...current, [programId]: nextEvidence }));

    if (!canSyncWorkspace || !opportunity) {
      setProgramEvidence((current) => ({
        ...current,
        [programId]: { ...nextEvidence, saveState: 'local' },
      }));
      return true;
    }

    try {
      await saveProgramEvidence(getWorkerBaseUrl(activeWatchEndpoint), {
        accessCode: activeAccessCode,
        programId,
        relevance: nextEvidence.relevance,
        priorAwareness: nextEvidence.priorAwareness,
        eligibilityUnclearReason: nextEvidence.eligibilityUnclearReason,
        classYear: alertPrefs.classYear,
        roleTrack: alertPrefs.roleTrack,
        opportunityCategory: opportunity.category,
      });
      setProgramEvidence((current) => ({
        ...current,
        [programId]: {
          ...nextEvidence,
          relevanceSource: nextEvidence.relevance ? 'explicit' : nextEvidence.relevanceSource,
          relevanceUpdatedAt: nextEvidence.relevance ? new Date().toISOString() : nextEvidence.relevanceUpdatedAt,
          saveState: 'saved',
        },
      }));
      return true;
    } catch (error) {
      logClientIssue('program_relevance_save', error, { programId, view: 'programs' });
      setProgramEvidence((current) => ({
        ...current,
        [programId]: { ...nextEvidence, saveState: 'error' },
      }));
      return false;
    }
  };

  const resetFilters = () => {
    setQuery('');
    setDiscoveryScope('core');
    setRoleTrack('all');
    setPriority('all');
    setVerification('all');
    setCategory('all');
    setClassYear('all');
    setTiming('all');
    setStatus('all');
    setLibraryScope('all');
    setSortMode('actSoon');
  };

  const focusOpportunity = (id) => {
    resetFilters();
    setSelectedId(id);
    markOnboardingStep('browsed');
  };

  const selectOpportunity = (id) => {
    setLastSavedId(null);
    setSelectedId(id);
    markOnboardingStep('browsed');

    if (!viewedProgramIdsRef.current.has(id)) {
      viewedProgramIdsRef.current.add(id);
      trackProductEvent('program_viewed', {
        programId: id,
        context: { view: 'programs', source: 'library_list' },
      });
    }
  };

  const toggleSaved = (id) => {
    const alreadySaved = savedIds.includes(id);
    if (!alreadySaved) {
      markOnboardingStep('saved');
    }
    setLastSavedId(alreadySaved ? null : id);

    setSavedIds((currentIds) => {
      const currentlySaved = currentIds.includes(id);
      return currentlySaved ? currentIds.filter((savedId) => savedId !== id) : [...currentIds, id];
    });

  };

  const setOpportunityWatching = async (id, watching) => {
    if (watching && akunaSessions.includes(id)) {
      if (akunaSessions.some(session => applicationAttemptsByProgram[session]?.length)) {
        window.alert('You already recorded a 2027 Akuna Sneak Peek application. Akuna accepts one session group per recruiting season.');
        return false;
      }
      if (akunaSessions.some(session => session !== id && activeWatchIntentIdSet.has(session))) {
        window.alert('Stop watching your other 2027 Akuna Sneak Peek session before choosing this one.');
        return false;
      }
    }
    const opportunity = opportunityRecords.find((item) => item.id === id);
    let eligibilityKey = '';
    if (watching && opportunity) {
      eligibilityKey = id === exploreId ? exploreKey(alertPrefs.classYear) : confirmationKey(id);
      if (!eligibilityKey && id !== exploreId && (canUseLiveTiming(opportunity) || emailStatus?.watchOnlyIds?.includes(id))) {
        eligibilityKey = timingConfirmationKey(id);
      }
    }
    if (watching && id === exploreId && !eligibilityKey) {
      if (window.confirm('Explore requires Freshman or Sophomore in the term before the internship. Open My Focus to review your class year? Your saved programs and Watches will stay in place.')) {
        setActiveView('alerts');
        window.scrollTo({ top: 0, behavior: 'instant' });
      }
      return false;
    }
    if (eligibilityKey) {
      if (!canSyncWorkspace) {
        window.alert('Sign in with your access code to confirm eligibility and watch this program.');
        return false;
      }
      const terms = [opportunity.name, id === exploreId && `${exploreCycle} · US · ${alertPrefs.classYear} only. Alerts require a verified opening for this track.`, opportunity.eligibilitySummary, opportunity.location,
        opportunity.programDuration, opportunity.weeklyCommitment].filter(Boolean).join('\n\n');
      if (!window.confirm(terms + '\n\nSelect OK to confirm you meet these requirements and want email alerts for this program. You also need an active email setup.')) return false;
    }
    if (checkingWatches || watchMutationState[id] === 'saving') return false;
    const wasWatching = activeWatchIntentIdSet.has(id);
    initialReminderIds.current = [];
    setWatchOffer(null);

    setWatchIntentProgramIds((currentIds) => (
      watching
        ? [id, ...currentIds.filter((programId) => programId !== id)]
        : currentIds.filter((programId) => programId !== id)
    ));
    setWatchMutationState((current) => ({ ...current, [id]: 'saving' }));

    if (canSyncWorkspace && opportunity) {
      try {
        const receipt = await saveProgramWatch(getWorkerBaseUrl(activeWatchEndpoint), {
          ...mutationTracking(id),
          eligibilityKey,
          accessCode: activeAccessCode,
          programId: id,
          programName: opportunity.name,
          organization: opportunity.organization,
          officialUrl: opportunity.applicationUrl || opportunity.url,
          readiness: getMonitoringReadiness(opportunity).status,
          watching,
        });
        if (!receipt?.ok || receipt.programId !== id || receipt.watching !== watching) {
          throw new Error('Watch change was not confirmed.');
        }
        setWatchMutationState((current) => ({ ...current, [id]: 'saved' }));
        setConfirmedWatches(current => ({ ...current, [id]: id === exploreId && watching ? alertPrefs.classYear : Boolean(eligibilityKey) }));
        if (watching && !wasWatching && receipt.offerEmailSetup && !offerDismissed.current) {
          setWatchOffer({ id, name: getOpportunityDisplayTitle(opportunity) });
        }
      } catch (error) {
        logClientIssue('program_watch_save', error, { programId: id, view: 'programs' });
        setWatchIntentProgramIds(ids => wasWatching
          ? [...new Set([...ids, id])]
          : ids.filter(programId => programId !== id));
        setWatchMutationState((current) => ({ ...current, [id]: 'error' }));
        return false;
      }
    } else {
      setWatchMutationState((current) => ({ ...current, [id]: 'local' }));
    }

    return true;
  };

  const openEmailSettings = () => {
    setActiveView('alerts');
    window.requestAnimationFrame(() => {
      if ([alertPrefs.classYear, alertPrefs.roleTrack, alertPrefs.sendTiming].every(Boolean)) {
        document.getElementById('watch-plan')?.scrollIntoView({ block: 'start' });
      } else {
        window.scrollTo(0, 0);
      }
    });
  };

  const markOpportunityApplied = async (id, { allowDuplicate = false } = {}) => {
    const interactionAt = Date.now();
    const previousInteractionAt = applicationAttemptInteractionAtRef.current.get(id) ?? 0;
    if (interactionAt - previousInteractionAt < 1_000) return false;
    if (applicationAttemptInFlightRef.current.has(id)) return false;
    applicationAttemptInteractionAtRef.current.set(id, interactionAt);

    const now = new Date().toISOString();
    const opportunity = opportunityRecords.find((item) => item.id === id);
    const cycleLabel = getApplicationCycleLabel(opportunity, now);
    const ordinaryAttemptKey = `${id}:${normalizeCycleLabel(cycleLabel) || 'unspecified'}`;
    const existingAttempt = !allowDuplicate
      ? applicationAttempts.find((attempt) => (
        attempt.programId === id && normalizeCycleLabel(attempt.cycleLabel) === normalizeCycleLabel(cycleLabel)
      ))
      : null;

    if (!allowDuplicate && (existingAttempt || ordinaryApplicationAttemptKeysRef.current.has(ordinaryAttemptKey))) {
      return true;
    }

    applicationAttemptInFlightRef.current.add(id);
    if (!allowDuplicate) ordinaryApplicationAttemptKeysRef.current.add(ordinaryAttemptKey);
    setApplicationMutationState((current) => ({ ...current, [id]: 'saving' }));

    try {
      let attempt = {
        id: crypto.randomUUID(),
        programId: id,
        appliedAt: now,
        cycleLabel,
        outcome: 'pending',
        outcomeUpdatedAt: null,
        source: allowDuplicate ? 'local_additional' : 'local',
        createdAt: now,
        updatedAt: now,
      };

      if (canSyncWorkspace) {
        const response = await createApplicationAttempt(
          getWorkerBaseUrl(activeWatchEndpoint),
          {
            accessCode: activeAccessCode,
            ...mutationTracking(id),
            requestId: attempt.id,
            programId: id,
            appliedAt: now,
            cycleLabel,
            cycleUnspecified: !cycleLabel,
            outcome: 'pending',
            allowDuplicate,
          },
        );

        if (!response?.attempt?.id || response.attempt.programId !== id) {
          throw new Error('Application attempt response was incomplete.');
        }

        attempt = response.attempt;
      }

      setApplicationAttempts((current) => (
        current.some((item) => item.id === attempt.id) ? current : [attempt, ...current]
      ));
      setProgramEvidence((current) => {
        const existing = current[id] ?? {};
        if (existing.relevanceSource === 'explicit') return current;
        return {
          ...current,
          [id]: {
            ...existing,
            programId: id,
            relevance: 'this_cycle',
            relevanceSource: 'inferred_applied',
            relevanceUpdatedAt: now,
            updatedAt: now,
          },
        };
      });
      setApplicationMutationState((current) => ({ ...current, [id]: 'saved' }));
      return true;
    } catch (error) {
      logClientIssue('application_attempt_save', error, { programId: id, view: 'programs' });
      if (!allowDuplicate) ordinaryApplicationAttemptKeysRef.current.delete(ordinaryAttemptKey);
      setApplicationMutationState((current) => ({ ...current, [id]: 'error' }));
      return false;
    } finally {
      applicationAttemptInFlightRef.current.delete(id);
    }
  };

  const updateApplicationOutcome = async (attemptId, programId, outcome) => {
    setApplicationMutationState((current) => ({ ...current, [attemptId]: 'saving' }));

    try {
      if (canSyncWorkspace) {
        await saveApplicationOutcome(
          getWorkerBaseUrl(activeWatchEndpoint),
          attemptId,
          { accessCode: activeAccessCode, outcome, sessionId: analyticsSessionIdRef.current },
        );
      }
      const now = new Date().toISOString();
      setApplicationAttempts((current) => current.map((attempt) => (
        attempt.id === attemptId
          ? { ...attempt, outcome, outcomeUpdatedAt: outcome === 'pending' ? null : now, updatedAt: now }
          : attempt
      )));
      setApplicationMutationState((current) => ({ ...current, [attemptId]: 'saved' }));
      return true;
    } catch (error) {
      logClientIssue('application_outcome_save', error, { programId, view: 'programs' });
      setApplicationMutationState((current) => ({ ...current, [attemptId]: 'error' }));
      return false;
    }
  };

  const saveVerificationEdit = (id, updates) => {
    setVerificationEdits((currentEdits) => ({
      ...currentEdits,
      [id]: {
        ...(currentEdits[id] ?? {}),
        ...updates,
      },
    }));
  };

  const resetVerificationEdit = (id) => {
    setVerificationEdits((currentEdits) => {
      const nextEdits = { ...currentEdits };
      delete nextEdits[id];
      return nextEdits;
    });
  };

  const addSourceCheckLogEntry = (id, entry) => {
    const logEntry = {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      createdAt: new Date().toISOString(),
    };

    setSourceCheckLog((currentLog) => ({
      ...currentLog,
      [id]: [logEntry, ...(currentLog[id] ?? [])].slice(0, 6),
    }));
  };

  const saveWaitlistIntent = (intent) => {
    const savedIntent = {
      ...intent,
      savedAt: new Date().toISOString(),
    };

    setWaitlistIntent(savedIntent);
    setAlertPrefs((currentPrefs) => createAlertPrefsFromIntent(savedIntent, currentPrefs));
  };

  const resetWaitlistIntent = () => {
    setWaitlistIntent(null);
    setAlertPrefs(defaultAlertPrefs);
  };

  const addStudentContribution = async (type, draft, verification = {}) => {
    const contribution = {
      ...draft,
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      type,
      savedAt: new Date().toISOString(),
      status: activeContributionEndpoint ? 'Submitting' : 'Saved Locally',
    };

    if (activeContributionEndpoint) {
      if (!verification.turnstileToken) {
        return 'verificationRequired';
      }

      try {
        const response = await fetch(activeContributionEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            source: 'applyfirst-contribution',
            ...contribution,
            turnstileToken: verification.turnstileToken,
          }),
        });

        if (!response.ok) {
          throw new Error('Contribution endpoint returned an error.');
        }

        setStudentContributions((currentContributions) =>
          [{ ...contribution, status: 'Submitted for Review' }, ...currentContributions].slice(0, 12),
        );
        markOnboardingStep('improved');
        trackProductEvent('contribution_submitted', {
          programId: cleanText(contribution.programId || ''),
          context: { view: 'suggest_updates', source: type },
        });
        return 'submitted';
      } catch {
        setStudentContributions((currentContributions) =>
          [{ ...contribution, status: 'Saved Locally After Endpoint Issue' }, ...currentContributions].slice(0, 12),
        );
        markOnboardingStep('improved');
        return 'localFallback';
      }
    }

    setStudentContributions((currentContributions) => [contribution, ...currentContributions].slice(0, 12));
    markOnboardingStep('improved');
    return 'savedLocal';
  };

  const grantAccess = (accessCode, options) => {
    if (!inviteCodes.includes(accessCode)) return onSignIn('code', { accessCode }, options);
    // The local demo has no remote workspace and never remembers a credential.
    setWelcomeComplete(false);
    const normalizedAccessCode = normalizeInviteCode(accessCode);
    setSignupPrefill(null);
    workspaceBase.current = null;
    viewedProgramIdsRef.current = new Set();
    lastTrackedSearchRef.current = '';
    if (normalizedAccessCode) {
      setSavedIds([]);
      setWatchIntentProgramIds([]);
      setAlertPrefs({ ...defaultAlertPrefs });
      setBetaAlertSetup(null);
      setWaitlistIntent(null);
      setOnboardingProgress({ ...defaultOnboardingProgress });
      setBetaOutcome(null);
      setProgramEvidence({});
      setProgramEvidenceState('idle');
      setApplicationAttempts([]);
      setApplicationAttemptsState('idle');
      setApplicationMutationState({});
      setProgramWatchState('idle');
      setWatchMutationState({});
    }
    setActiveAccessCode(normalizedAccessCode);
    setWorkspaceSyncError('');
    setWorkspaceSyncState('idle');
    setHasAccess(true);
    setActiveView('monitor');
  };

  const returnToLanding = () => {
    if (linkSession) {
      if (hasPendingEdits() && !window.confirm('Some changes haven’t synced yet. Sign out and discard those changes?')) return;
      onExit(false);
      return;
    }
    setSignupPrefill(null);
    setAdminShortcut(false);
    setMaintainerToken('');
    try {
      storage().removeItem(accessStorageKey);
      storage().removeItem(accessCodeStorageKey);
    } catch {
      // Returning to the landing page still works for the current session if local storage is unavailable.
    }
    workspaceBase.current = null;
    viewedProgramIdsRef.current = new Set();
    lastTrackedSearchRef.current = '';
    setActiveAccessCode('');
    setHasAccess(false);
    setActiveView('monitor');
  };

  if (privacyViewRequested) {
    return <PrivacyDataUsePage />;
  }

  if (canSyncWorkspace && !cleanCaptureMode && ['idle', 'loading'].includes(workspaceSyncState)) {
    return <main className="invite-entry"><p role="status">Opening your workspace…</p></main>;
  }

  if (!hasAccess) {
    return (
      <LandingPage
        alertPrefs={alertPrefs}
        alertStrategy={alertStrategy}
        opportunities={opportunityRecords}
        waitlistIntent={waitlistIntent}
        waitlistEndpoint={activeWaitlistEndpoint}
        watchEndpoint={activeWatchEndpoint}
        onWaitlistSave={saveWaitlistIntent}
        onWaitlistReset={resetWaitlistIntent}
        onGrantAccess={grantAccess}
        waitlistConfirmationState={waitlistConfirmationState}
      />
    );
  }

  const reviewFocus = (restoreDraft) => {
    if (restoreDraft) setAlertPrefs(current => ({ ...current, ...syncReview.conflicts }));
    acceptedAlertRevision.current = syncReview.alertRevision;
    setAlertRevision(syncReview.alertRevision);
    setSyncReview(null);
    setActiveView('alerts');
    refreshWatches();
  };
  const reviewNotice = syncReview && (
    <section className="workspace-sync-alert workspace-review" role="alert">
      <div>
        <strong>Focus settings changed on another device</strong>
        <span>We kept the latest settings where edits overlapped. Review them before updating email alerts.</span>
        {Object.entries(syncReview.conflicts).map(([field, value]) => (
          <span key={field}>{({ classYear: 'Class year', roleTrack: 'Interest', priority: 'Priority', sendTiming: 'Timing' })[field] || field}
            {' · '}Latest: {sendTimingLabels[alertPrefs[field]] || alertPrefs[field] || 'Unset'}
            {' · '}Your edit: {sendTimingLabels[value] || value || 'Unset'}</span>
        ))}
      </div>
      <button type="button" onClick={() => reviewFocus(false)}>Review latest</button>
      {Object.keys(syncReview.conflicts).length > 0 &&
        <button type="button" onClick={() => reviewFocus(true)}>Restore my edits</button>}
    </section>
  );
  const focusSync = {
    sessionId: analyticsSessionIdRef.current,
    revision: syncReview ? null : alertRevision,
    workspaceRevision: workspaceBase.current?.revision,
    onConflict: () => { setRefreshWorkspace(true); refreshWatches(); },
  };
  const finishWelcome = (browseWithoutAlerts = false) => {
    setOnboardingProgress(current => ({ ...current, welcomePending: false, dismissed: true, browseWithoutAlerts }));
    setActiveView('monitor');
  };
  const dismissWatchOffer = () => {
    offerDismissed.current = true;
    setWatchOffer(null);
    requestAnimationFrame(() => document.querySelector(watchOffer?.returning ? '.hero-search input' : '.detail-watch-action')?.focus());
  };
  if (showWelcome || welcomeComplete || reviewingWatch) {
    return (
      <main className="welcome-page">
        {reviewNotice}
        {welcomeComplete ? (
          <WelcomeComplete email={betaAlertSetup.email} timing={sendTimingLabels[betaAlertSetup.sendTiming]}
            onExplore={() => setWelcomeComplete(false)} onExit={returnToLanding} />
        ) : (
          <BetaAlertSystem focusSync={focusSync}
            emailStatus={emailStatus} checkingEmail={checkingWatches}
            onRetry={workspaceSyncState === 'createError' ? retryWorkspaceSync : refreshWatches}
            alertPrefs={alertPrefs} matches={alertPreviewMatches} savedOpportunities={savedOpportunities}
            watchIntentOpportunities={watchIntentOpportunities} waitlistIntent={signupPrefill}
            captureEndpoint={activeAlertEndpoint} watchEndpoint={activeWatchEndpoint} accessCode={activeAccessCode}
            welcome={{
              flow: reviewingWatch ? watchOffer.flow : firstFlow,
              trackSetup,
              watchName: reviewingWatch ? watchOffer.name : null,
              onSkip: () => {
                if (reviewingWatch) {
                  trackSetup(watchOffer.flow, 'setup_back');
                  dismissWatchOffer();
                } else {
                  trackSetup(firstFlow, 'setup_dismissed');
                  finishWelcome(true);
                }
              },
              setAlertPrefs, onExit: returnToLanding,
            }}
            onSave={setup => {
              if (!setup.activated) return;
              saveBetaAlertSetup(setup);
              if (reviewingWatch) setWatchOffer(null);
              else finishWelcome();
              setWelcomeComplete(true);
            }}
          />
        )}
      </main>
    );
  }

  return (
    <div className="app-shell">
      {cleanCaptureMode ? null : (
        <Header
          adminShortcut={adminShortcut}
          activeView={activeView}
          onViewChange={setActiveView}
          showInternalTools={showInternalTools}
          showReviewToolsToggle={showReviewToolsToggle}
          onToggleInternalTools={() => setShowInternalTools((current) => !current)}
          onReturnToLanding={returnToLanding}
        />
      )}
      <main className="workspace">
        {reviewNotice}
        {canSyncWorkspace && ['loadError', 'createError', 'syncError'].includes(workspaceSyncState) ? (
          <section className="workspace-sync-alert" role="alert" aria-label="Workspace sync issue">
            <div>
              <strong>Workspace Not Synced</strong>
              <span>{workspaceSyncError}</span>
            </div>
            <button type="button" onClick={retryWorkspaceSync}>Retry Sync</button>
          </section>
        ) : null}
        {activeView === 'maintainer' && canShowConsole ? (
          <MaintainerReviewConsole
            openMetrics={adminShortcut && !showInternalTools}
            watchEndpoint={activeWatchEndpoint}
            adminToken={maintainerToken}
            onAdminTokenChange={setMaintainerToken}
          />
        ) : activeView === 'alerts' ? (
          <section className="settings-view student-alerts-view" aria-label="My Focus settings">
            <section className="alert-hero" aria-label="ApplyFirst watch overview">
              <div>
                <span>My Focus</span>
                <h1 className="page-hero-title">Set Your Focus Once.</h1>
                <p>My Focus recommends matching programs. Watch a program to follow its updates even when your interests change.</p>
              </div>
            </section>
            <AlertSetupPanel key={alertRevision} focusSync={focusSync}
              emailStatus={emailStatus}
              checkingEmail={checkingWatches}
              onRetry={refreshWatches}
              alertPrefs={alertPrefs}
              setAlertPrefs={setAlertPrefs}
              onFocusChange={() => markOnboardingStep('focused')}
              matchCount={alertPreviewMatches.length}
              alertMatches={alertPreviewMatches}
              savedOpportunities={savedOpportunities}
              watchIntentOpportunities={watchIntentOpportunities}
              alertStrategy={alertStrategy}
              betaAlertSetup={betaAlertSetup}
              onBetaAlertSetupSave={saveBetaAlertSetup}
              waitlistIntent={betaAlertSetup ? null : canSyncWorkspace ? signupPrefill : waitlistIntent}
              alertEndpoint={activeAlertEndpoint}
              watchEndpoint={activeWatchEndpoint}
              accessCode={activeAccessCode}
            />
          </section>
        ) : activeView === 'contribute' ? (
          <ContributeView
            contributions={studentContributions}
            opportunities={opportunityRecords}
            captureEndpoint={activeContributionEndpoint}
            onSubmit={addStudentContribution}
          />
        ) : (
          <section className="opportunity-library-view" aria-label="ApplyFirst opportunity library">
            <section className="library-summary" aria-label="ApplyFirst overview">
              <div className="library-summary-copy">
                <span>Opportunity Library</span>
                <h1 className="page-hero-title">
                  <span className="headline-line">Selective Programs</span>
                  <span className="headline-line headline-highlight">Worth Tracking Early.</span>
                </h1>
                <p>Review fellowships, discovery programs, winternships, and distinctive career-launch paths behind your alerts.</p>
                <label className="global-search hero-search">
                  <span className="sr-only">Search Programs</span>
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => {
                      setQuery(event.target.value);
                      if (event.target.value.trim()) {
                        markOnboardingStep('browsed');
                      }
                    }}
                    placeholder="Search program, role, timing, or source..."
                  />
                </label>
              </div>
              <aside className="library-stats" aria-label="Current library status">
                <div className="library-stat-heading">
                  <span>Library Snapshot</span>
                  <p>Beta Library</p>
                </div>
                <dl className="library-stat-grid">
                  <div>
                    <dt>{visibleLibraryRecords.length}</dt>
                    <dd>{discoveryScope === 'core' ? 'Core Programs' : 'All Records'}</dd>
                  </div>
                  <div>
                    <dt>{visibleReadySoonCount}</dt>
                    <dd>Ready Soon</dd>
                  </div>
                  <div>
                    <dt>{activeSavedIds.length}</dt>
                    <dd>Saved By You</dd>
                  </div>
                  <div>
                    <dt>{visibleLibraryVerifiedCount}</dt>
                    <dd>Source Confirmed</dd>
                  </div>
                </dl>
              </aside>
            </section>

            {reminderPrograms.length > 0 && (
              <WatchEmailPrompt returning trackSetup={trackSetup} name={reminderPrograms.length === 1
                ? getOpportunityDisplayTitle(reminderPrograms[0]) : `${reminderPrograms.length} programs`}
                onReview={(name, flow) => {
                  setWatchOffer({ returning: true, reviewing: true, name, flow });
                  window.scrollTo({ top: 0, behavior: 'instant' });
                }}
                onDismiss={() => {
                  setOnboardingProgress(current => ({ ...current, watchReminderDismissed: true }));
                  document.querySelector('.hero-search input')?.focus({ preventScroll: true });
                }} />
            )}
            <section className="library-controls" aria-label="Search and filter opportunities">
              <div className="view-controls" aria-label="Class-year view">
                <span>Class-Year View</span>
                <div className="segmented-control">
                  {quickViews.map((view) => (
                    <button
                      key={view.id}
                      className={classYear === view.id ? 'active' : ''}
                      type="button"
                      onClick={() => setClassYear(view.id)}
                    >
                      {view.label}
                    </button>
                  ))}
                </div>
              </div>
              <FilterStack
                showInternalTools={showInternalTools}
                discoveryScope={discoveryScope}
                setDiscoveryScope={setDiscoveryScope}
                category={category}
                setCategory={setCategory}
                roleTrack={roleTrack}
                setRoleTrack={setRoleTrack}
                priority={priority}
                setPriority={setPriority}
                verification={verification}
                setVerification={setVerification}
                timing={timing}
                setTiming={setTiming}
                status={status}
                setStatus={setStatus}
                resetFilters={resetFilters}
              />
            </section>

            {showFirstSessionGuide ? (
              <FirstSessionGuide
                progress={guideProgress}
                savedCount={activeSavedIds.length}
                onBrowse={browseProgramsFromGuide}
                onFocusSetup={openEmailSettings}
                onDismiss={() => markOnboardingStep('dismissed')}
              />
            ) : null}

            {showInternalTools ? <VerificationQueuePanel queueItems={verificationQueueItems} onSelect={focusOpportunity} /> : null}

            <section className="library-workspace" id="library" aria-label="Opportunity library workspace">
              <section className="results-board">
                <div className="board-toolbar">
                  <div>
                    <span>{libraryScope === 'saved' ? 'Saved Programs' : libraryScope === 'history' ? 'Application History' : 'Library Results'}</span>
                    <strong>{filtered.length} {filtered.length === 1 ? 'program' : 'programs'}</strong>
                  </div>
                  <div className="board-toolbar-actions">
                    <label className="library-sort-control">
                      <span className="sr-only">Sort Programs</span>
                      <select value={sortMode} onChange={(event) => setSortMode(event.target.value)}>
                        {librarySortOptions.map((option) => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                      </select>
                    </label>
                    <div className="result-view-switch" aria-label="Program list view">
                      <button
                        className={libraryScope === 'all' ? 'active' : ''}
                        type="button"
                        aria-pressed={libraryScope === 'all'}
                        onClick={() => setLibraryScope('all')}
                      >
                        All
                      </button>
                      <button
                        className={libraryScope === 'saved' ? 'active' : ''}
                        type="button"
                        aria-pressed={libraryScope === 'saved'}
                        onClick={() => setLibraryScope('saved')}
                        disabled={!activeSavedIds.length && libraryScope !== 'saved'}
                      >
                        Saved
                        <span>{activeSavedIds.length}</span>
                      </button>
                      <button
                        className={libraryScope === 'history' ? 'active' : ''}
                        type="button"
                        aria-pressed={libraryScope === 'history'}
                        onClick={() => setLibraryScope('history')}
                        disabled={!historyProgramIdSet.size && libraryScope !== 'history'}
                      >
                        History
                        <span>{historyProgramIdSet.size}</span>
                      </button>
                    </div>
                    <button type="button" onClick={resetFilters}>
                      Clear
                    </button>
                  </div>
                </div>
                <div className="record-table" role="list">
                  {sortedFiltered.length ? (
                    sortedFiltered.map((opportunity) => (
                        <OpportunityRecord
                          key={opportunity.id}
                          opportunity={opportunity}
                          selected={selectedOpportunity?.id === opportunity.id}
                          saved={savedIds.includes(opportunity.id)}
                          progress={getProgramBoardState(
                            programEvidence[opportunity.id],
                            applicationAttemptsByProgram[opportunity.id],
                          )}
                          onSelect={() => selectOpportunity(opportunity.id)}
                          onSave={() => toggleSaved(opportunity.id)}
                        />
                    ))
                  ) : (
                    <EmptyState onReset={resetFilters} />
                  )}
                </div>
              </section>

              <aside className="opportunity-detail-column" aria-label="Selected program details">
                <OpportunityDetail
                  offerEmailSetup={watchOffer && watchOffer.id === selectedOpportunity?.id &&
                    !betaAlertSetup && !onboardingProgress.alerted && !syncReview &&
                    canOfferWatchEmail(selectedOpportunity, emailStatus, confirmedWatches[watchOffer.id],
                      alertPrefs, programEvidence[watchOffer.id], applicationAttemptsByProgram[watchOffer.id])}
                  trackSetup={trackSetup}
                  onReviewEmail={(_name, flow) => {
                    setWatchOffer({ ...watchOffer, reviewing: true, flow });
                    window.scrollTo({ top: 0, behavior: 'instant' });
                  }}
                  onDismissEmail={dismissWatchOffer}
                  emailStatus={emailStatus}
                  onEmailSettings={openEmailSettings}
                  opportunity={selectedOpportunity}
                  saved={selectedOpportunity ? savedIds.includes(selectedOpportunity.id) : false}
                  watched={selectedOpportunity ? activeWatchIntentIdSet.has(selectedOpportunity.id) : false}
                  confirmed={confirmedWatches[selectedOpportunity?.id]}
                  onConfirm={() => setOpportunityWatching(selectedOpportunity.id, true)}
                  watchMutationState={checkingWatches ? 'loading' : watchMutationState[selectedOpportunity?.id]}
                  onSave={() => selectedOpportunity && toggleSaved(selectedOpportunity.id)}
                  onToggleWatch={() => selectedOpportunity && setOpportunityWatching(
                    selectedOpportunity.id,
                    !activeWatchIntentIdSet.has(selectedOpportunity.id),
                  )}
                  justSaved={Boolean(
                    selectedOpportunity && selectedOpportunity.id === lastSavedId && savedIds.includes(selectedOpportunity.id),
                  )}
                  onOfficialSourceClick={() => {
                    if (selectedOpportunity) {
                      trackProductEvent('official_source_clicked', {
                        programId: selectedOpportunity.id,
                        context: {
                          view: 'programs',
                          source: selectedOpportunity.status === 'open' ? 'apply_now' : 'official_source',
                          status: selectedOpportunity.status,
                        },
                      });
                    }
                  }}
                  onImproveLibrary={() => setActiveView('contribute')}
                  programEvidence={selectedOpportunity ? programEvidence[selectedOpportunity.id] : null}
                  applicationAttempts={selectedOpportunity ? applicationAttemptsByProgram[selectedOpportunity.id] ?? [] : []}
                  applicationMutationState={applicationMutationState}
                  onMarkApplied={(options) => selectedOpportunity && markOpportunityApplied(selectedOpportunity.id, options)}
                  onApplicationOutcomeChange={(attemptId, outcome) => selectedOpportunity && updateApplicationOutcome(
                    attemptId,
                    selectedOpportunity.id,
                    outcome,
                  )}
                  onProgramEvidenceSave={(updates) =>
                    selectedOpportunity && saveProgramEvidenceForOpportunity(selectedOpportunity.id, updates)
                  }
                  onVerificationSave={saveVerificationEdit}
                  onVerificationReset={resetVerificationEdit}
                  sourceCheckEntries={selectedOpportunity ? sourceCheckLog[selectedOpportunity.id] ?? [] : []}
                  onSourceCheckSave={addSourceCheckLogEntry}
                  showInternalTools={showInternalTools}
                />
              </aside>
            </section>

            {showInternalTools ? (
              <section className="library-support-row" aria-label="Saved Programs and Beta Coverage">
                <Shortlist items={savedOpportunities} onSelect={focusOpportunity} />
                <ReadinessPanel
                  readinessPercent={readinessPercent}
                  recordCount={opportunityRecords.length}
                  verifiedCount={verifiedCount}
                  target={phaseOneTarget}
                />
                {cleanCaptureMode ? null : (
                  <ReviewModeControl
                    enabled={showInternalTools}
                    onToggle={() => setShowInternalTools((current) => !current)}
                  />
                )}
              </section>
            ) : null}
          </section>
        )}
      </main>
    </div>
  );
}

function LandingPage({
  alertPrefs,
  alertStrategy,
  opportunities: landingOpportunities,
  waitlistIntent,
  waitlistEndpoint,
  watchEndpoint,
  onWaitlistSave,
  onWaitlistReset,
  onGrantAccess,
  waitlistConfirmationState,
}) {
  const [inviteCode, setInviteCode] = useState('');
  const [remember, setRemember] = useState(false);
  const [signupEmail, setSignupEmail] = useState('');
  const [accessError, setAccessError] = useState('');
  const [accessState, setAccessState] = useState('idle');

  const submitInviteCode = async (event) => {
    event.preventDefault();
    const normalizedCode = normalizeInviteCode(inviteCode);

    if (inviteCodes.includes(normalizedCode)) {
      setAccessError('');
      onGrantAccess(normalizedCode);
      return;
    }

    if (!betaWorkspaceInviteCodePattern.test(normalizedCode)) {
      setAccessError('Enter the invite code from your ApplyFirst email.');
      return;
    }

    const workerBaseUrl = getWorkerBaseUrl(watchEndpoint);
    if (!workerBaseUrl) {
      setAccessError('Invite verification is temporarily unavailable. Please try again later.');
      return;
    }

    setAccessState('checking');
    setAccessError('');
    try {
      await onGrantAccess(normalizedCode, {
        remember, signupEmail: signupEmail.trim() || waitlistIntent?.email || '',
      });
    } catch (error) {
      logClientIssue('invite_verification', error, { accessCode: normalizedCode, view: 'about' });
      setAccessError(
        error?.status === 403
          ? 'This invite code is not active. Check the code in your invitation email.'
          : 'We could not verify this invite code. Please try again.',
      );
    } finally {
      setAccessState('idle');
    }
  };

  return (
    <div className="landing-shell">
      <header className="landing-nav">
        <div className="brand" aria-label="ApplyFirst">
          <ApplyFirstMark />
          <span className="brand-copy">
            <strong>ApplyFirst</strong>
            <em>Career-launch programs, tracked early.</em>
          </span>
        </div>
      </header>

      <main className="landing-main">
        <section className="landing-hero" aria-label="ApplyFirst private beta">
          <div className="landing-copy">
            <span>For College Students and Early-Career Talent</span>
            <h1 className="landing-headline page-hero-title">
              <span className="landing-headline-text">Find selective programs</span>
              <span className="landing-headline-text landing-headline-accent">before applications open.</span>
            </h1>
            <p>
              Explore underclassman discovery programs, fellowships, winternships, and first-job alternatives.
              Set your Focus, and ApplyFirst can alert you when a matching application is confirmed open.
            </p>
            <div className="landing-actions">
              <a className="button primary" href="#waitlist">
                Join the beta waitlist
              </a>
              <a className="button secondary" href="#beta-access">
                Access my workspace
              </a>
            </div>
            <div className="landing-cta-note">
              Waitlist signup is for beta access only. Alerts are optional inside ApplyFirst.
            </div>
          </div>

          <aside id="beta-access" className="landing-panel workspace-access" aria-labelledby="workspace-access-title" tabIndex={-1}>
            <div className="access-intro">
              <h2 id="workspace-access-title">Welcome back</h2>
              <p>Get a link to your saved workspace at the email address you were invited with.</p>
            </div>
            <a className="button primary access-email" href="#recover">
              <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
                <rect x="2" y="4" width="20" height="16" rx="3" />
                <path d="m3 6 9 7 9-7" />
              </svg>
              Sign in with email
            </a>
            <div className="access-divider">or</div>
            <form className="invite-form beta-access-form" onSubmit={submitInviteCode}>
              <label>
                Have an invite code?
                <input
                  type="text"
                  required
                  value={inviteCode}
                  onChange={(event) => {
                    setInviteCode(event.target.value);
                    setAccessError('');
                  }}
                  placeholder="AF-NAME-1234"
                  autoComplete="off"
                  disabled={accessState === 'checking'}
                />
              </label>
              <details className="signup-lookup">
                <summary>Prefill from my waitlist signup</summary>
                <label>
                  Waitlist email (optional)
                  <input type="email" autoComplete="email" value={signupEmail}
                    disabled={accessState === 'checking'} onChange={event => setSignupEmail(event.target.value)} />
                </label>
              </details>
              <RememberDevice checked={remember} onChange={setRemember} disabled={accessState === 'checking'} />
              {accessError ? <p role="alert" className="form-error">{accessError}</p> : null}
              <button type="submit" disabled={accessState === 'checking'}>
                {accessState === 'checking' ? 'Checking code…' : 'Open ApplyFirst'}
              </button>
            </form>
            <p className="access-new">New to ApplyFirst? <a href="#waitlist">Join the waitlist</a></p>
          </aside>
        </section>

        <ProgramExampleSection opportunities={landingOpportunities} />

        <WhyApplyFirstSection />

        <ProductPreviewSection />

        <CareerAgencySection />

        <WaitlistPanel
          context="landing"
          alertPrefs={alertPrefs}
          alertStrategy={alertStrategy}
          waitlistIntent={waitlistIntent}
          captureEndpoint={waitlistEndpoint}
          onSave={onWaitlistSave}
          onReset={onWaitlistReset}
          confirmationState={waitlistConfirmationState}
        />
      </main>
      <LandingFooter />
    </div>
  );
}

function LandingFooter() {
  return (
    <footer className="landing-footer">
      <span>ApplyFirst private beta</span>
      <nav aria-label="ApplyFirst policies and contact">
        <a href="?view=privacy">Privacy &amp; Data Use</a>
        <a href="mailto:applyfirst@kellychen.dev">Contact</a>
      </nav>
    </footer>
  );
}

function PrivacyDataUsePage() {
  return (
    <div className="privacy-shell">
      <header className="landing-nav privacy-nav">
        <a className="brand" href="/" aria-label="Return to ApplyFirst">
          <ApplyFirstMark />
          <span className="brand-copy">
            <strong>ApplyFirst</strong>
            <em>Career-launch programs, tracked early.</em>
          </span>
        </a>
        <a className="privacy-back-link" href="/">Back to ApplyFirst</a>
      </header>
      <main className="privacy-main">
        <section className="privacy-heading">
          <span>Privacy &amp; Data Use</span>
          <h1>What ApplyFirst Collects and Why.</h1>
          <p>Last updated October 25, 2026</p>
        </section>

        <section className="privacy-grid">
          <article>
            <h2>Information You Provide</h2>
            <p>
              The waitlist collects your first and last name, email, class year, and primary interest. School,
              referral details, and notes are optional. If you receive beta access, ApplyFirst may also store the
              programs you save, watch, or mark as applied and the alert preferences you choose.
            </p>
          </article>
          <article>
            <h2>How It Is Used</h2>
            <p>
              We use this information to confirm waitlist requests, issue beta invitations, personalize opportunity
              matching and alerts, understand whether ApplyFirst is useful, and protect the service from abuse.
            </p>
          </article>
          <article>
            <h2>Email and Your Choices</h2>
            <p>
              New waitlist requests must confirm their email before they count as active. Opportunity emails include
              an unsubscribe link. Optional waitlist fields may be left blank, and you can request correction or
              deletion at any time.
            </p>
          </article>
          <article>
            <h2>Service Providers</h2>
            <p>
              ApplyFirst uses Cloudflare for hosting, database storage, abuse verification, and transactional email.
              We do not sell personal information or share the waitlist with advertisers.
            </p>
          </article>
          <article>
            <h2>Retention and Security</h2>
            <p>
              Records are kept only as long as needed to operate and evaluate the beta, support student alerts, and
              address security or legal obligations. Confirmation tokens are stored only as cryptographic hashes and
              expire after 48 hours. If you choose to remember this device, a secure cookie keeps you signed
              in for up to 30 days. Sign out to end access on this browser. This does not unsubscribe you from email.
            </p>
          </article>
          <article>
            <h2>Questions or Requests</h2>
            <p>
              Email <a href="mailto:applyfirst@kellychen.dev">applyfirst@kellychen.dev</a> to ask what information is
              associated with your email, correct it, or request deletion.
            </p>
          </article>
        </section>
      </main>
      <LandingFooter />
    </div>
  );
}

function ProductPreviewSection() {
  return (
    <section id="product-preview" className="product-preview" aria-label="ApplyFirst product preview">
      <div className="product-preview-heading">
        <span>Product Preview</span>
        <h2>Know What It Is. Know If It's Time.</h2>
        <p>See eligibility, timing, current status, and official-source links before you decide what to pursue.</p>
      </div>
      <div className="product-preview-layout">
        <div className="product-preview-gallery">
          <figure className="product-preview-main">
            <img
              src={programsScreenshot}
              alt="Programs filtered to Discovery Program, showing 55 of 109 Core programs and Akuna’s August Trading Sneak Peek."
              width="4224"
              height="3012"
              loading="lazy"
              decoding="async"
            />
            <figcaption>
              <strong>Program Library</strong>
              <span>Filter the Core library by program type, then compare eligibility and save your picks.</span>
            </figcaption>
          </figure>
          <figure className="product-preview-status">
            <img
              src={programStatusMixScreenshot}
              alt="Programs results labeled Opening Soon, Open Now, Monitoring, and Needs Confirmation."
              width="1125"
              height="2259"
              loading="lazy"
              decoding="async"
            />
            <figcaption>
              <strong>Status Signals</strong>
              <span>See what’s open, what’s coming up, and what still needs confirmation.</span>
            </figcaption>
          </figure>
        </div>
      </div>
    </section>
  );
}

function ProgramExampleSection({ opportunities: landingOpportunities }) {
  const examples = landingExampleProgramIds
    .map((programId) => landingOpportunities.find((opportunity) => opportunity.id === programId))
    .filter(Boolean);

  return (
    <section className="landing-program-showcase" aria-labelledby="landing-program-showcase-title">
      <div className="landing-program-showcase-heading">
        <span>Underclassman · College · New Grad</span>
        <h2 id="landing-program-showcase-title">Three different ways to start.</h2>
        <p>
          {coreOpportunities.length} curated programs include discovery experiences, selective fellowships,
          and distinctive alternatives to a conventional first job.
        </p>
      </div>
      <div className="landing-program-grid">
        {examples.map((program) => {
          const presentation = landingExamplePresentationById[program.id] ?? {
            stage: 'Early Career',
            summary: program.description,
          };
          const statusLabel = statusLabels[program.status] ?? 'Needs Confirmation';

          return (
            <article className="landing-program-card" key={program.id}>
              <div className="landing-program-card-status">
                <span className="landing-program-stage">{presentation.stage}</span>
                <span className={`status-pill status-${program.status}`}>{statusLabel}</span>
              </div>
              <div className="landing-program-card-title">
                <h3>{program.name}</h3>
                <p>{program.organization}</p>
              </div>
              <p className="landing-program-card-summary">{presentation.summary}</p>
              <a
                className="landing-program-source"
                href={program.applicationUrl || program.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Open the official source for ${program.name}`}
              >
                View official source <span aria-hidden="true">↗</span>
              </a>
            </article>
          );
        })}
      </div>
      <p className="landing-program-showcase-note">
        Statuses are checked against official sources. Uncertain openings are labeled Needs Confirmation.
      </p>
    </section>
  );
}

function WhyApplyFirstSection() {
  return (
    <section className="landing-difference" aria-label="What makes ApplyFirst different">
      <div className="landing-difference-heading">
        <span>Why ApplyFirst?</span>
        <h2>Programs Stay Visible Between Application Cycles.</h2>
        <p>
          See what is open now, what may return in another cycle, and what still needs
          confirmation. ApplyFirst tracks selected official
          sources and alerts matching students only after an opening is confirmed.
        </p>
      </div>
      <ProgramLifecycle />
    </section>
  );
}

function ProgramLifecycle() {
  const stages = [
    ['Discover', 'Learn what the program offers'],
    ['Between cycles', 'Keep it visible after applications close'],
    ['Monitoring', 'Check the selected official source'],
    ['Confirmed open', 'Update only with current evidence'],
    ['Matched alert', 'Email students who opted in'],
    ['Apply', 'Continue on the official site'],
  ];

  return (
    <ol className="program-lifecycle" aria-label="Illustrative ApplyFirst program lifecycle">
      {stages.map(([title, text], index) => (
        <li key={title} className={index === 2 ? 'active' : ''}>
          <span>{index + 1}</span>
          <strong>{title}</strong>
          <p>{text}</p>
        </li>
      ))}
    </ol>
  );
}

function CareerAgencySection() {
  const agencySignals = [
    {
      title: 'Explore An Industry',
      text: 'Use focused programs to experience a field before deciding where you want to build your career.',
    },
    {
      title: 'Find Early-Career Paths',
      text: 'Discover experiences designed for students who are still exploring their first career steps.',
    },
    {
      title: 'Gain Exposure',
      text: 'Programs can introduce you to new fields, mentors, peers, and workplace environments.',
    },
    {
      title: 'Choose For Yourself',
      text: 'Learn what kind of work, team, and environment fits you—not just where you could apply.',
    },
  ];

  return (
    <section className="career-agency" aria-label="Why early career programs matter">
      <div className="career-agency-copy">
        <span>Why It Matters</span>
        <h2>More Than A Résumé Line.</h2>
      </div>
      <div className="agency-map" aria-label="Early career program benefits">
        {agencySignals.map((signal) => (
          <article key={signal.title}>
            <span aria-hidden="true" />
            <strong>{signal.title}</strong>
            <p>{signal.text}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function FirstSessionGuide({ progress, savedCount, onBrowse, onFocusSetup, onDismiss }) {
  const steps = [
    {
      id: 'focused',
      label: '1',
      title: 'Set Your Focus',
      text: progress.focused ? 'Focus set.' : 'Choose year, role, and timing.',
      actionLabel: 'Set focus',
      onAction: onFocusSetup,
    },
    {
      id: 'alerted',
      label: '2',
      title: 'Enable Email Alerts',
      text: progress.alerted ? 'Alerts active.' : 'Add your email and consent.',
      actionLabel: 'Get alerts',
      onAction: onFocusSetup,
    },
    {
      id: 'browsed',
      label: '3',
      title: 'Review a Match',
      text: 'Check eligibility and the official source.',
      actionLabel: 'Browse',
      onAction: onBrowse,
    },
    {
      id: 'saved',
      label: '4',
      title: 'Save If Useful',
      text: savedCount ? `${savedCount} saved` : 'Keep a program for later.',
      actionLabel: savedCount ? 'Saved' : 'Save',
    },
  ];
  const completedCount = steps.filter((step) => progress[step.id]).length;
  const getStepContent = (step) => (
    <>
      <span className="first-session-number">{step.label}</span>
      <span className="first-session-step-copy">
        <strong>{step.title}</strong>
        <em>{step.text}</em>
      </span>
    </>
  );

  return (
    <section className="first-session-guide" aria-label="First ApplyFirst session guide">
      <div className="first-session-heading">
        <span>Start Here</span>
        <h2>First Visit Checklist</h2>
        <p>Complete the core flow once.</p>
        <div
          className="first-session-progress"
          style={{ '--progress': `${(completedCount / steps.length) * 100}%` }}
          aria-label={`${completedCount} of ${steps.length} onboarding steps complete`}
        />
      </div>
      <ol className="first-session-steps">
        {steps.map((step) => (
          <li key={step.id} className={progress[step.id] ? 'complete' : ''}>
            {step.onAction ? (
              <button type="button" onClick={step.onAction} title={step.text}>
                {getStepContent(step)}
              </button>
            ) : (
              <span className="first-session-step-static" title={step.text}>
                {getStepContent(step)}
              </span>
            )}
          </li>
        ))}
      </ol>
      <div className="first-session-actions">
        <strong>{completedCount}/{steps.length} complete</strong>
        <button type="button" onClick={onDismiss}>
          Hide
        </button>
      </div>
    </section>
  );
}

function Header({
  adminShortcut,
  activeView,
  onViewChange,
  showInternalTools,
  showReviewToolsToggle,
  onToggleInternalTools,
  onReturnToLanding,
}) {
  return (
    <header className={adminShortcut ? 'site-header has-admin' : 'site-header'}>
      <button className="brand" type="button" onClick={() => onViewChange('monitor')} aria-label="ApplyFirst home">
        <ApplyFirstMark />
        <span className="brand-copy">
          <strong>ApplyFirst</strong>
          <em>Career-launch programs, tracked early.</em>
        </span>
      </button>
      <nav aria-label="Page links">
        <div className="nav-tabs" role="group" aria-label="Primary views">
          <button
            className={activeView === 'monitor' ? 'active' : ''}
            type="button"
            onClick={() => onViewChange('monitor')}
          >
            Programs
          </button>
          <button
            className={activeView === 'alerts' ? 'active' : ''}
            type="button"
            onClick={() => onViewChange('alerts')}
          >
            My Focus
          </button>
          <button
            className={activeView === 'contribute' ? 'active' : ''}
            type="button"
            onClick={() => onViewChange('contribute')}
          >
            Suggest Updates
          </button>
          {showInternalTools && !adminShortcut ? (
            <button
              className={activeView === 'maintainer' ? 'active' : ''}
              type="button"
              onClick={() => onViewChange('maintainer')}
            >
              Review
            </button>
          ) : null}
        </div>
        <div className="nav-status" aria-label="Additional navigation">
          {adminShortcut && (
            <button type="button" className="admin-shortcut"
              aria-current={activeView === 'maintainer' ? 'page' : undefined}
              onClick={() => onViewChange('maintainer')}>
              Admin
            </button>
          )}
          {showInternalTools ? <span className="internal-status">Maintainer</span> : null}
          {showReviewToolsToggle ? (
            <button className="internal-tools-toggle" type="button" onClick={onToggleInternalTools}>
              {showInternalTools ? 'Hide Review' : 'Review Tools'}
            </button>
          ) : null}
          <button type="button" onClick={onReturnToLanding}>
            Sign out
          </button>
        </div>
      </nav>
    </header>
  );
}

function ApplyFirstMark() {
  return (
    <svg className="brand-mark" aria-hidden="true" viewBox="0 0 86 86" focusable="false">
      <path className="brand-mark-a" d="M8 63L38 12C40.2 8.2 45.8 8.2 48 12L78 63H60L54.6 53H31.4L26 63H8Z" />
      <path className="brand-mark-counter" d="M37 41H49L43 29L37 41Z" />
      <path className="brand-mark-underline" d="M30 70H56" />
    </svg>
  );
}

function ReviewModeControl({ enabled, onToggle }) {
  return (
    <section className="review-mode-control" aria-label="Maintainer mode control">
      <div>
        <span>Maintainer</span>
        <h2>Maintainer Mode</h2>
        <p>Shows source review, check logs, and local edit tools.</p>
      </div>
      <button className={enabled ? 'active' : ''} type="button" onClick={onToggle} aria-pressed={enabled}>
        {enabled ? 'On' : 'Off'}
      </button>
    </section>
  );
}

function MaintainerReviewConsole({ watchEndpoint, adminToken, onAdminTokenChange, openMetrics }) {
  const [status, setStatus] = useState(null);
  const [readinessQueue, setReadinessQueue] = useState(null);
  const [reviewHistory, setReviewHistory] = useState(null);
  const [newProgramQueue, setNewProgramQueue] = useState({
    candidates: [],
    counts: {},
    activeCount: 0,
    events: [],
  });
  const [discoveryCandidates, setDiscoveryCandidates] = useState([]);
  const [alertCandidates, setAlertCandidates] = useState([]);
  const [alertCandidateTotal, setAlertCandidateTotal] = useState(0);
  const [betaMetrics, setBetaMetrics] = useState(null);
  const [betaParticipants, setBetaParticipants] = useState(null);
  const [clientErrors, setClientErrors] = useState(null);
  const [betaParticipantsLoading, setBetaParticipantsLoading] = useState(false);
  const [searchResult, setSearchResult] = useState(null);
  const [sourceRunResult, setSourceRunResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [readinessActionByProgramId, setReadinessActionByProgramId] = useState({});
  const [newProgramActionById, setNewProgramActionById] = useState({});
  const [newProgramCreateLoading, setNewProgramCreateLoading] = useState(false);
  const [alertActionByCandidateId, setAlertActionByCandidateId] = useState({});
  const [alertResultByCandidateId, setAlertResultByCandidateId] = useState({});
  const [showAllAlertCandidates, setShowAllAlertCandidates] = useState(false);
  const [showMaintainerTools, setShowMaintainerTools] = useState(false);
  const [activeMaintainerSection, setActiveMaintainerSection] = useState('review');
  const [actionMessage, setActionMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [lastRefreshedAt, setLastRefreshedAt] = useState('');
  const [sourceRunDraft, setSourceRunDraft] = useState({
    programIds: '',
  });
  const [searchDraft, setSearchDraft] = useState({
    limit: '5',
    programIds: '',
    maxQueriesPerProgram: '3',
    maxResultsPerQuery: '5',
    force: false,
  });
  const workerBaseUrl = getWorkerBaseUrl(watchEndpoint);
  const canLoad = Boolean(workerBaseUrl && adminToken.trim());
  const pendingAlertTotal = alertCandidateTotal || alertCandidates.length;
  const visibleAlertCandidates = showAllAlertCandidates ? alertCandidates : alertCandidates.slice(0, 6);
  const hiddenAlertCandidateCount = Math.max(alertCandidates.length - visibleAlertCandidates.length, 0);
  const reviewEvents = reviewHistory ? buildReviewHistoryEvents(reviewHistory) : [];
  const readinessAttentionTotal = readinessQueue?.needsAttention ?? 0;
  const newProgramActionTotal = newProgramQueue.activeCount ?? 0;
  const maintainerActionTotal =
    newProgramActionTotal + readinessAttentionTotal + discoveryCandidates.length + pendingAlertTotal;

  const updateSearchDraft = (field, value) => {
    setSearchDraft((currentDraft) => ({
      ...currentDraft,
      [field]: value,
    }));
  };

  const updateSourceRunDraft = (field, value) => {
    setSourceRunDraft((currentDraft) => ({
      ...currentDraft,
      [field]: value,
    }));
  };

  const callAdminEndpoint = async (path, options = {}) => {
    const payload = await fetchMaintainerJson({
      workerBaseUrl,
      adminToken,
      path,
      method: options.method ?? 'GET',
      body: options.body,
    });

    return payload;
  };

  const loadQueues = async ({ quiet = false, showLoading = true } = {}) => {
    if (showLoading) {
      setLoading(true);
    }
    setErrorMessage('');
    if (!quiet) {
      setActionMessage('');
    }

    try {
      const [
        statusPayload,
        readinessPayload,
        historyPayload,
        newProgramPayload,
        discoveryPayload,
        alertPayload,
        metricsPayload,
        participantsPayload,
        clientErrorPayload,
      ] = await Promise.all([
        callAdminEndpoint('/watch/status'),
        callAdminEndpoint('/watch/readiness'),
        callAdminEndpoint('/watch/history'),
        callAdminEndpoint('/watch/program-candidates?status=all&limit=200').catch((error) => ({
          unavailable: true,
          error: error.message,
          candidates: [],
          counts: {},
          activeCount: 0,
          events: [],
        })),
        callAdminEndpoint('/watch/discovery/candidates?status=pending_review'),
        callAdminEndpoint('/watch/candidates'),
        callAdminEndpoint('/analytics/summary'),
        callAdminEndpoint('/analytics/participants?limit=50'),
        callAdminEndpoint('/analytics/client-errors?limit=20').catch((error) => ({
          unavailable: true,
          error: error.message,
          summary: {},
          recent: [],
        })),
      ]);

      setStatus(statusPayload);
      if (!status && openMetrics) setActiveMaintainerSection('insights');
      setReadinessQueue(readinessPayload);
      setReviewHistory(historyPayload);
      setNewProgramQueue(newProgramPayload);
      setDiscoveryCandidates(discoveryPayload.candidates ?? []);
      setAlertCandidates(alertPayload.candidates ?? []);
      setAlertCandidateTotal(alertPayload.totalPending ?? alertPayload.candidates?.length ?? 0);
      setBetaMetrics(metricsPayload);
      setBetaParticipants(participantsPayload);
      setClientErrors(clientErrorPayload);
      setLastRefreshedAt(new Date().toISOString());
      if (!quiet) {
        setActionMessage('Review queue refreshed.');
      }
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    if (!canLoad || activeMaintainerSection !== 'insights' || betaParticipantsLoading) {
      return undefined;
    }

    let disposed = false;
    let refreshInFlight = false;

    const refreshMetrics = async () => {
      if (refreshInFlight || document.hidden) return;
      refreshInFlight = true;

      try {
        const offset = betaParticipants?.offset ?? 0;
        const [payload, page] = await Promise.all([
          callAdminEndpoint('/analytics/summary'),
          callAdminEndpoint(`/analytics/participants?limit=50&offset=${offset}`),
        ]);
        if (!disposed) {
          setBetaMetrics(payload);
          setBetaParticipants(page);
          setLastRefreshedAt(payload.generatedAt || new Date().toISOString());
        }
      } catch (error) {
        if (!disposed) {
          setErrorMessage(`Metrics refresh failed: ${error.message}`);
        }
      } finally {
        refreshInFlight = false;
      }
    };

    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refreshMetrics();
    };

    refreshMetrics();
    const timer = window.setInterval(refreshMetrics, 60 * 1000);
    document.addEventListener('visibilitychange', refreshWhenVisible);

    return () => {
      disposed = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [activeMaintainerSection, adminToken, canLoad, workerBaseUrl, betaParticipantsLoading, betaParticipants?.offset]);

  const loadParticipantPage = async (offset) => {
    setBetaParticipantsLoading(true);
    setErrorMessage('');

    try {
      const payload = await callAdminEndpoint(`/analytics/participants?limit=50&offset=${Math.max(0, offset)}`);
      setBetaParticipants(payload);
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      setBetaParticipantsLoading(false);
    }
  };

  const updateParticipantSegment = async (workspaceId, testerSegment) => {
    setBetaParticipantsLoading(true);
    setErrorMessage('');

    try {
      await callAdminEndpoint('/analytics/participants/segment', {
        method: 'POST',
        body: { workspaceId, testerSegment },
      });
      setBetaParticipants((current) => current ? {
        ...current,
        participants: (current.participants ?? []).map((participant) => (
          participant.workspaceId === workspaceId
            ? { ...participant, testerSegment }
            : participant
        )),
      } : current);
      setActionMessage('Tester segment updated.');
      const metricsPayload = await callAdminEndpoint('/analytics/summary');
      setBetaMetrics(metricsPayload);
    } catch (error) {
      setErrorMessage(error.message);
      throw error;
    } finally {
      setBetaParticipantsLoading(false);
    }
  };

  const runSourceDryRun = async (programIdsOverride = null, actionProgramId = '') => {
    const programIds = programIdsOverride ?? parseProgramIds(sourceRunDraft.programIds);
    const scopedProgramId = actionProgramId || '';

    if (!programIds.length) {
      setErrorMessage('Add at least one program ID before running a source check.');
      return;
    }

    if (scopedProgramId) {
      setReadinessActionByProgramId((currentActions) => ({
        ...currentActions,
        [scopedProgramId]: 'source',
      }));
    } else {
      setLoading(true);
    }
    setErrorMessage('');
    setActionMessage('');

    try {
      const payload = await callAdminEndpoint('/watch/run', {
        method: 'POST',
        body: {
          programIds,
          dryRun: true,
        },
      });

      setSourceRunResult(payload);
      setActionMessage(`Source dry run checked ${payload.checked ?? 0} program${payload.checked === 1 ? '' : 's'}.`);
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      if (scopedProgramId) {
        setReadinessActionByProgramId((currentActions) => {
          const nextActions = { ...currentActions };
          delete nextActions[scopedProgramId];
          return nextActions;
        });
      } else {
        setLoading(false);
      }
    }
  };

  const runDiscoverySearch = async (dryRun, programIdsOverride = [], actionProgramId = '') => {
    const targetedProgramIds = programIdsOverride.length ? programIdsOverride.filter(Boolean) : parseProgramIds(searchDraft.programIds);
    const targetLabel =
      targetedProgramIds.length === 1 ? targetedProgramIds[0] : `${targetedProgramIds.length} targeted programs`;
    const scopedProgramId = actionProgramId || '';
    if (scopedProgramId) {
      setReadinessActionByProgramId((currentActions) => ({
        ...currentActions,
        [scopedProgramId]: 'url',
      }));
    } else {
      setLoading(true);
    }
    setErrorMessage('');
    setActionMessage('');

    try {
      const payload = await callAdminEndpoint('/watch/discovery/search', {
        method: 'POST',
        body: {
          limit: targetedProgramIds.length || Number(searchDraft.limit) || 5,
          maxQueriesPerProgram: Number(searchDraft.maxQueriesPerProgram) || 3,
          maxResultsPerQuery: Number(searchDraft.maxResultsPerQuery) || 5,
          force: targetedProgramIds.length ? true : Boolean(searchDraft.force),
          dryRun,
          programIds: targetedProgramIds,
        },
      });

      setSearchResult(payload);
      setActionMessage(
        dryRun && targetedProgramIds.length
          ? `Discovery dry run completed for ${targetLabel}.`
          : dryRun
            ? 'Discovery dry run completed.'
            : targetedProgramIds.length
              ? `Discovery saved ${payload.savedCandidates ?? 0} new and updated ${payload.updatedCandidates ?? 0} existing candidate${payload.updatedCandidates === 1 ? '' : 's'} for ${targetLabel}.`
              : `Discovery saved ${payload.savedCandidates ?? 0} new and updated ${payload.updatedCandidates ?? 0} existing candidate${payload.updatedCandidates === 1 ? '' : 's'}.`,
      );

      if (!dryRun) {
        await loadQueues({ quiet: true, showLoading: !scopedProgramId });
      }
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      if (scopedProgramId) {
        setReadinessActionByProgramId((currentActions) => {
          const nextActions = { ...currentActions };
          delete nextActions[scopedProgramId];
          return nextActions;
        });
      } else {
        setLoading(false);
      }
    }
  };

  const reviewDiscoveryCandidate = async (candidate, statusValue) => {
    if (
      statusValue === 'accepted' &&
      !window.confirm(
        candidate.program_id === exploreId
          ? 'Have you verified the US Summer 2027 Explore opening, class year and application requirements? This approves only this posting for live checks. The overview will stay monitored.'
          : `Accept this URL for ${candidate.programName || candidate.program_id}? This will replace the monitored source and queue an immediate source check.`,
      )
    ) {
      return;
    }

    setLoading(true);
    setErrorMessage('');
    setActionMessage('');

    try {
      await callAdminEndpoint(`/watch/discovery/candidates/${candidate.id}/review`, {
        method: 'POST',
        body: {
          status: statusValue,
          applyToOfficialSource: statusValue === 'accepted',
          reviewedBy: 'applyfirst-maintainer-console',
          reviewNote:
            statusValue === 'accepted'
              ? 'Accepted in maintainer console; source queued for verification.'
              : 'Rejected in maintainer console.',
        },
      });
      setActionMessage(`${candidate.programName || candidate.program_id} marked ${formatDisplayLabel(statusValue)}.`);
      await loadQueues({ quiet: true });
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      setLoading(false);
    }
  };

  const createNewProgramCandidate = async (draft) => {
    setNewProgramCreateLoading(true);
    setErrorMessage('');
    setActionMessage('');

    try {
      const payload = await callAdminEndpoint('/watch/program-candidates', {
        method: 'POST',
        body: {
          ...draft,
          roles: draft.roles.split(',').map((value) => value.trim()).filter(Boolean),
          classYears: draft.classYears.split(',').map((value) => value.trim()).filter(Boolean),
          createdBy: 'applyfirst-maintainer-console',
        },
      });
      setActionMessage(
        payload.created
          ? `${draft.programName} added to new-program review.`
          : `${draft.programName} already existed; its research evidence was refreshed.`,
      );
      await loadQueues({ quiet: true, showLoading: false });
      return true;
    } catch (error) {
      setErrorMessage(error.message);
      return false;
    } finally {
      setNewProgramCreateLoading(false);
    }
  };

  const reviewNewProgramCandidate = async (candidate, statusValue, reviewDraft) => {
    setNewProgramActionById((currentActions) => ({
      ...currentActions,
      [candidate.id]: statusValue,
    }));
    setErrorMessage('');
    setActionMessage('');

    try {
      await callAdminEndpoint(`/watch/program-candidates/${candidate.id}/review`, {
        method: 'POST',
        body: {
          status: statusValue,
          programId: reviewDraft.programId,
          confidence: reviewDraft.confidence,
          reviewNote: reviewDraft.reviewNote,
          reviewedBy: 'applyfirst-maintainer-console',
        },
      });
      setActionMessage(`${candidate.programName} moved to ${formatDisplayLabel(statusValue)}.`);
      await loadQueues({ quiet: true, showLoading: false });
      return true;
    } catch (error) {
      setErrorMessage(error.message);
      return false;
    } finally {
      setNewProgramActionById((currentActions) => {
        const nextActions = { ...currentActions };
        delete nextActions[candidate.id];
        return nextActions;
      });
    }
  };

  const sendAlertCandidate = async (candidate, dryRun) => {
    if (!dryRun && !window.confirm(`Send this alert to opted-in students watching ${candidate.programName}?`)) {
      return;
    }

    const actionLabel = dryRun ? 'dryRun' : 'send';
    setAlertActionByCandidateId((currentActions) => ({
      ...currentActions,
      [candidate.id]: actionLabel,
    }));
    setAlertResultByCandidateId((currentResults) => {
      const nextResults = { ...currentResults };
      delete nextResults[candidate.id];
      return nextResults;
    });
    setErrorMessage('');
    setActionMessage('');

    try {
      const payload = await callAdminEndpoint(`/watch/candidates/${candidate.id}/send`, {
        method: 'POST',
        body: { dryRun },
      });
      const sentCount = (payload.deliveries ?? []).filter((delivery) =>
        ['sent', 'queued', 'already_sent', 'ready'].includes(delivery.status),
      ).length;
      const failedCount = (payload.deliveries ?? []).filter((delivery) => delivery.status === 'failed').length;
      setAlertResultByCandidateId((currentResults) => ({
        ...currentResults,
        [candidate.id]: {
          tone: failedCount ? 'warning' : 'success',
          title: dryRun
            ? `${payload.recipients ?? sentCount} recipient${(payload.recipients ?? sentCount) === 1 ? '' : 's'} matched this alert.`
            : `${sentCount} delivery ${sentCount === 1 ? 'was' : 'attempts were'} recorded.`,
          detail: dryRun
            ? 'Preview only. No email was sent.'
            : failedCount
              ? `${failedCount} delivery ${failedCount === 1 ? 'needs' : 'need'} review.`
              : 'Email delivery was sent or already recorded.',
          deliveries: payload.deliveries ?? [],
          recipients: payload.recipients ?? 0,
          dryRun,
          generatedAt: new Date().toISOString(),
        },
      }));
      setActionMessage(
        dryRun
          ? `Dry run ready for ${sentCount} recipient${sentCount === 1 ? '' : 's'}.`
          : `Alert send attempted for ${sentCount} recipient${sentCount === 1 ? '' : 's'}.`,
      );
      if (!dryRun) {
        await loadQueues({ quiet: true, showLoading: false });
      }
    } catch (error) {
      setErrorMessage(error.message);
      setAlertResultByCandidateId((currentResults) => ({
        ...currentResults,
        [candidate.id]: {
          tone: 'error',
          title: 'Alert action failed.',
          detail: error.message,
          deliveries: [],
          dryRun,
          generatedAt: new Date().toISOString(),
        },
      }));
    } finally {
      setAlertActionByCandidateId((currentActions) => {
        const nextActions = { ...currentActions };
        delete nextActions[candidate.id];
        return nextActions;
      });
    }
  };

  const reviewAlertCandidate = async (candidate, decision) => {
    if (decision === 'dismiss' && !window.confirm(`Dismiss this alert candidate for ${candidate.programName}?`)) {
      return;
    }

    setAlertActionByCandidateId((currentActions) => ({
      ...currentActions,
      [candidate.id]: decision,
    }));
    setErrorMessage('');
    setActionMessage('');

    try {
      const payload = await callAdminEndpoint(`/watch/candidates/${candidate.id}/review`, {
        method: 'POST',
        body: {
          decision,
          reviewedBy: 'applyfirst-maintainer-console',
        },
      });
      setActionMessage(
        payload.status === 'approved_no_recipients'
          ? `${candidate.programName} approved; no students were waiting for this alert.`
          : `${candidate.programName} alert candidate dismissed.`,
      );
      await loadQueues({ quiet: true, showLoading: false });
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      setAlertActionByCandidateId((currentActions) => {
        const nextActions = { ...currentActions };
        delete nextActions[candidate.id];
        return nextActions;
      });
    }
  };

  const dismissAlertCandidateResult = (candidateId) => {
    setAlertResultByCandidateId((currentResults) => {
      const nextResults = { ...currentResults };
      delete nextResults[candidateId];
      return nextResults;
    });
  };

  const recordMonitoringAudit = async (audit) => {
    setErrorMessage('');
    await callAdminEndpoint('/analytics/monitoring-audits', { method: 'POST', body: audit });
    setActionMessage('Monitoring evidence saved.');
    await loadQueues({ quiet: true, showLoading: false });
  };

  const recordOperationalTime = async (entry) => {
    setErrorMessage('');
    await callAdminEndpoint('/analytics/operations', { method: 'POST', body: entry });
    setActionMessage('Operational time saved.');
    await loadQueues({ quiet: true, showLoading: false });
  };

  return (
    <section className="maintainer-review-view" aria-label="ApplyFirst maintainer review">
      <section className="maintainer-hero">
        <div>
          <span>{openMetrics ? 'Admin' : 'Maintainer Review'}</span>
          <h1 className="page-hero-title">{openMetrics ? 'Admin dashboard' : 'Review Sources And Alerts.'}</h1>
          <p>{openMetrics ? 'Track student activity, email activation and outreach in Beta Metrics.'
            : 'Resolve source issues, URL changes, and alerts before students see them.'}</p>
        </div>
        <form
          className="maintainer-access-card"
          onSubmit={(event) => {
            event.preventDefault();
            if (canLoad && !loading) {
              loadQueues();
            }
          }}
        >
          <label>
            <span>Admin Token</span>
            <input
              type="password"
              value={adminToken}
              onChange={(event) => onAdminTokenChange(event.target.value)}
              placeholder="Paste token for this session"
              autoComplete="off"
            />
          </label>
          <div className="maintainer-connection-state">
            <strong>{workerBaseUrl ? 'Watch Worker Connected' : 'Worker Not Configured'}</strong>
            <span>{lastRefreshedAt ? `Updated ${formatDateTime(lastRefreshedAt)}` : 'Enter token and press Enter'}</span>
          </div>
          <button type="submit" disabled={!canLoad || loading}>
            {loading ? 'Loading...' : status ? 'Refresh Queue' : openMetrics ? 'Open Beta Metrics' : 'Load Queue'}
          </button>
        </form>
      </section>

      {errorMessage ? <p className="maintainer-message error">{errorMessage}</p> : null}
      {actionMessage ? <p className="maintainer-message">{actionMessage}</p> : null}

      {!status ? (
        openMetrics ? null : <MaintainerEmptyState />
      ) : (
        <>
          <MaintainerReviewSummary
            status={status}
            newProgramCount={newProgramActionTotal}
            readinessCount={readinessAttentionTotal}
            discoveryCount={discoveryCandidates.length}
            alertCount={pendingAlertTotal}
            lastRefreshedAt={lastRefreshedAt}
          />

          <nav className="maintainer-section-tabs" aria-label="Maintainer workspaces">
            <button
              className={activeMaintainerSection === 'review' ? 'active' : ''}
              type="button"
              onClick={() => setActiveMaintainerSection('review')}
              aria-pressed={activeMaintainerSection === 'review'}
            >
              <span>Review</span>
              <strong>{maintainerActionTotal}</strong>
            </button>
            <button
              className={activeMaintainerSection === 'insights' ? 'active' : ''}
              type="button"
              onClick={() => setActiveMaintainerSection('insights')}
              aria-pressed={activeMaintainerSection === 'insights'}
            >
              <span>Beta Metrics</span>
            </button>
            <button
              className={activeMaintainerSection === 'activity' ? 'active' : ''}
              type="button"
              onClick={() => setActiveMaintainerSection('activity')}
              aria-pressed={activeMaintainerSection === 'activity'}
            >
              <span>Activity</span>
              <strong>{reviewEvents.length + (clientErrors?.recent?.length ?? 0)}</strong>
            </button>
          </nav>

          {activeMaintainerSection === 'review' ? (
            <section className="maintainer-section-stack" aria-label="Review queues">
              <NewProgramCandidateQueue
                queue={newProgramQueue}
                actionById={newProgramActionById}
                createLoading={newProgramCreateLoading}
                onCreate={createNewProgramCandidate}
                onTransition={reviewNewProgramCandidate}
              />

              {readinessQueue ? (
                <MonitoringReadinessQueue
                  queue={readinessQueue}
                  onCheckSource={(programId) => runSourceDryRun([programId], programId)}
                  onFindUrl={(programId) => {
                    updateSearchDraft('programIds', programId);
                    runDiscoverySearch(true, [programId], programId);
                  }}
                  readinessActions={readinessActionByProgramId}
                  loading={loading}
                  canLoad={canLoad}
                />
              ) : null}

              {discoveryCandidates.length ? (
                <DiscoveryCandidateReviewPanel
                  candidates={discoveryCandidates}
                  loading={loading}
                  onReviewCandidate={reviewDiscoveryCandidate}
                />
              ) : null}

              {pendingAlertTotal ? (
                <section className="maintainer-panel">
                  <div className="maintainer-panel-heading">
                    <div>
                      <span>Alert Review</span>
                      <h2>{pendingAlertTotal} Alert{pendingAlertTotal === 1 ? ' Needs' : 's Need'} Review</h2>
                    </div>
                    <p>Verify the source, preview recipients, then send.</p>
                  </div>
                  {pendingAlertTotal > alertCandidates.length ? (
                    <p className="maintainer-queue-note">
                      Showing the newest {alertCandidates.length} loaded alerts. Use the Worker API for deeper paging when the queue grows.
                    </p>
                  ) : null}
                  <div className="maintainer-card-list maintainer-alert-list">
                    {visibleAlertCandidates.map((candidate) => {
                      const activeAction = alertActionByCandidateId[candidate.id];
                      const actionResult = alertResultByCandidateId[candidate.id];
                      const isDryRunning = activeAction === 'dryRun';
                      const isSending = activeAction === 'send';
                      const isApproving = activeAction === 'approve';
                      const isDismissing = activeAction === 'dismiss';

                      return (
                        <article className={`maintainer-candidate-card ${activeAction ? 'is-busy' : ''}`} key={candidate.id}>
                          <div className="maintainer-card-header">
                            <div>
                              <span>{formatDisplayLabel(candidate.candidateType)}</span>
                              <h3>{candidate.programName || candidate.program_id}</h3>
                            </div>
                            {candidate.url ? (
                              <a href={candidate.url} target="_blank" rel="noreferrer">Official Source</a>
                            ) : null}
                          </div>
                          <p className="maintainer-card-note">{candidate.summary || candidate.title}</p>
                          <div className="maintainer-actions">
                            <button className="maintainer-primary-action" type="button" onClick={() => sendAlertCandidate(candidate, true)} disabled={loading || Boolean(activeAction)}>
                              {isDryRunning ? 'Checking...' : 'Preview Recipients'}
                            </button>
                            <button className="maintainer-danger-action" type="button" onClick={() => sendAlertCandidate(candidate, false)} disabled={loading || Boolean(activeAction)}>
                              {isSending ? 'Sending...' : 'Send This Alert'}
                            </button>
                            {actionResult?.dryRun && actionResult.recipients === 0 ? (
                              <button type="button" onClick={() => reviewAlertCandidate(candidate, 'approve')} disabled={loading || Boolean(activeAction)}>
                                {isApproving ? 'Approving...' : 'Approve, No Recipients'}
                              </button>
                            ) : null}
                            <button className="maintainer-danger-action" type="button" onClick={() => reviewAlertCandidate(candidate, 'dismiss')} disabled={loading || Boolean(activeAction)}>
                              {isDismissing ? 'Dismissing...' : 'Dismiss Candidate'}
                            </button>
                          </div>
                          {actionResult ? (
                            <AlertCandidateActionResult
                              result={actionResult}
                              onDismiss={() => dismissAlertCandidateResult(candidate.id)}
                            />
                          ) : null}
                        </article>
                      );
                    })}
                  </div>
                  {hiddenAlertCandidateCount ? (
                    <button className="maintainer-show-more" type="button" onClick={() => setShowAllAlertCandidates(true)}>
                      Show {hiddenAlertCandidateCount} More Pending Alert{hiddenAlertCandidateCount === 1 ? '' : 's'}
                    </button>
                  ) : showAllAlertCandidates && alertCandidates.length > 6 ? (
                    <button className="maintainer-show-more" type="button" onClick={() => setShowAllAlertCandidates(false)}>
                      Show Fewer Pending Alerts
                    </button>
                  ) : null}
                </section>
              ) : null}

              <section className="maintainer-panel maintainer-tools-panel">
                <div className="maintainer-tools-heading">
                  <div>
                    <span>Manual Tools</span>
                    <h2>Check A Specific Program</h2>
                    <p>Run a source check or search for a current URL.</p>
                  </div>
                  <button type="button" onClick={() => setShowMaintainerTools((isVisible) => !isVisible)}>
                    {showMaintainerTools ? 'Hide Tools' : 'Open Tools'}
                  </button>
                </div>
                {showMaintainerTools ? (
                  <section className="maintainer-ops-grid">
                <section className="maintainer-utility-panel">
                  <div className="maintainer-panel-heading">
                    <div>
                      <span>Source Checks</span>
                      <h2>Test Saved Pages</h2>
                    </div>
                    <p>Dry run one or more program IDs before trusting a watched page.</p>
                  </div>
                  <div className="source-run-form">
                    <label>
                      <span>Program IDs</span>
                      <textarea
                        value={sourceRunDraft.programIds}
                        onChange={(event) => updateSourceRunDraft('programIds', event.target.value)}
                        placeholder="swe-scholarships, virtu-womens-winternship-watch"
                      />
                    </label>
                    <button type="button" onClick={() => runSourceDryRun()} disabled={!canLoad || loading}>
                      Run Dry Check
                    </button>
                  </div>
                  {sourceRunResult ? <SourceRunSummary result={sourceRunResult} /> : null}
                </section>

                <section className="maintainer-utility-panel">
                  <div className="maintainer-panel-heading">
                    <div>
                      <span>Source URLs</span>
                      <h2>Find Updated Pages</h2>
                    </div>
                    <p>Search official pages for specific programs and save candidates for review.</p>
                  </div>
                  <div className="maintainer-search-form">
                    <label>
                      <span>Programs</span>
                      <input
                        type="number"
                        min="1"
                        max="20"
                        value={searchDraft.limit}
                        onChange={(event) => updateSearchDraft('limit', event.target.value)}
                      />
                    </label>
                    <label className="maintainer-wide-field">
                      <span>Target Program IDs</span>
                      <input
                        type="text"
                        value={searchDraft.programIds}
                        onChange={(event) => updateSearchDraft('programIds', event.target.value)}
                        placeholder="Optional: virtu-womens-winternship-watch"
                      />
                    </label>
                    <label>
                      <span>Queries</span>
                      <input
                        type="number"
                        min="1"
                        max="8"
                        value={searchDraft.maxQueriesPerProgram}
                        onChange={(event) => updateSearchDraft('maxQueriesPerProgram', event.target.value)}
                      />
                    </label>
                    <label>
                      <span>Results</span>
                      <input
                        type="number"
                        min="1"
                        max="10"
                        value={searchDraft.maxResultsPerQuery}
                        onChange={(event) => updateSearchDraft('maxResultsPerQuery', event.target.value)}
                      />
                    </label>
                    <label className="maintainer-checkbox">
                      <input
                        type="checkbox"
                        checked={searchDraft.force}
                        onChange={(event) => updateSearchDraft('force', event.target.checked)}
                      />
                      <span>Force search</span>
                    </label>
                  </div>
                  <div className="maintainer-actions">
                    <button type="button" onClick={() => runDiscoverySearch(true)} disabled={!canLoad || loading}>
                      Dry Run Search
                    </button>
                    <button type="button" onClick={() => runDiscoverySearch(false)} disabled={!canLoad || loading}>
                      Save Candidates
                    </button>
                  </div>
                  {searchResult ? <DiscoverySearchSummary result={searchResult} /> : null}
                </section>
                  </section>
                ) : null}
              </section>
            </section>
          ) : null}

          {activeMaintainerSection === 'insights' && betaMetrics ? (
            <BetaMetricsPanel
              metrics={betaMetrics}
              refreshedAt={lastRefreshedAt}
              participants={betaParticipants}
              participantsLoading={betaParticipantsLoading}
              onParticipantPageChange={loadParticipantPage}
              onParticipantSegmentChange={updateParticipantSegment}
              onRecordAudit={recordMonitoringAudit}
              onRecordTime={recordOperationalTime}
            />
          ) : null}

          {activeMaintainerSection === 'activity' ? (
            <section className="maintainer-section-stack" aria-label="Maintainer activity and reliability">
              {clientErrors ? <ClientErrorLogPanel payload={clientErrors} /> : null}
              {reviewHistory ? <ReviewHistoryPanel history={reviewHistory} events={reviewEvents} /> : null}
            </section>
          ) : null}
        </>
      )}
    </section>
  );
}

function BetaMetricsPanel({
  metrics,
  refreshedAt,
  participants,
  participantsLoading,
  onParticipantPageChange,
  onParticipantSegmentChange,
  onRecordAudit,
  onRecordTime,
}) {
  const funnel = Object.fromEntries((metrics.funnel ?? []).map((item) => [item.eventName, item.participants]));
  const outcomes = Object.fromEntries((metrics.outcomes ?? []).map((item) => [item.outcome, item.participants]));
  const engagement = Object.fromEntries(
    (metrics.alertEngagement ?? []).map((item) => [item.action, item]),
  );
  const studentValue = metrics.studentValue ?? {};
  const independent = metrics.independentUsability ?? {};
  const reliability = metrics.reliability ?? {};
  const operations = metrics.operations ?? {};
  const invitations = metrics.invitations ?? {};
  const waitlist = metrics.waitlist ?? {};
  const lifecycle = metrics.programLifecycle ?? {};
  const lifecycleApplications = lifecycle.applications ?? {};
  const lifecycleWatches = lifecycle.watches ?? {};
  const lifecyclePersistence = lifecycle.persistentValue ?? {};
  const proactiveDelivery = metrics.proactiveDelivery ?? {};
  const metricFreshness = metrics.metricFreshness ?? {};
  const proactiveSummary = proactiveDelivery.summary ?? {};
  const proactiveValue = proactiveDelivery.studentValue ?? {};
  const proactiveEngagement = Object.fromEntries(
    (proactiveDelivery.engagement ?? []).filter(row => row.deliveryFormat === 'all').map(row => [row.action, row]),
  );
  const proactiveDownstreamStat = eventName => {
    const row = proactiveDelivery.downstream?.find(item => item.eventName === eventName && item.entrySource === 'email');
    return { records: row?.events ?? 0, students: row?.students ?? 0 };
  };
  const waitlistPipeline = waitlist.pipeline ?? {};
  const activation = studentValue.eligibleActivation ?? {};
  const discovery = studentValue.newToStudentDiscovery ?? {};
  const externalActions = studentValue.externalActions ?? {};
  const timelyAction = studentValue.timelyExternalAction ?? {};
  const leadTime = studentValue.discoveryLeadTime ?? {};
  const sourceFreshness = reliability.sourceFreshness ?? {};
  const accuracy = reliability.informationAccuracy ?? {};
  const knownOpenings = reliability.knownOpenings ?? {};
  const relevantWindow = independent.relevantWindowReturn ?? {};
  const studentValueMetrics = [
    {
      label: 'Relevance Responses',
      value: activation.denominator ?? 0,
      detail: 'Workspaces with explicit relevance feedback',
    },
    {
      label: 'Found Relevant',
      value: studentValue.foundRelevant ?? 0,
      detail: 'Students reporting at least one relevant program',
    },
    {
      label: 'New Discovery',
      value: discovery.students ?? 0,
      detail: `${formatCountOf(discovery.programPairs, discovery.denominator)} answered relevant program pairs`,
    },
    {
      label: 'External Action',
      value: externalActions.students ?? 0,
      detail: `${externalActions.programPairs ?? 0} self-reported program pairs · ${externalActions.submissions ?? 0} submitted`,
    },
    {
      label: 'Timely Action',
      value: timelyAction.status === 'available'
        ? formatCountOf(timelyAction.programPairs, timelyAction.denominator)
        : 'N/A',
      detail: 'External actions before a verified deadline',
    },
    {
      label: 'Discovery Lead Time',
      value: leadTime.status === 'available' ? `${leadTime.median} days` : 'N/A',
      detail: leadTime.status === 'available'
        ? `${leadTime.count} observations · ${leadTime.min}-${leadTime.max} day range`
        : 'Requires a verified fixed deadline',
    },
  ];
  const journeyRows = [
    ['Viewed first login setup', funnel.setup_viewed ?? 0],
    ['Chose Browse without alerts', funnel.browse_without_alerts ?? 0],
    ['Viewed A Program', funnel.program_viewed ?? 0],
    ['Saved A Program', funnel.program_saved ?? 0],
    ['Recorded an alert setup event', funnel.alerts_enabled ?? 0],
    ['Visited An Official Source', funnel.official_source_clicked ?? 0],
  ];
  const combinedProgramInsights = mergeProgramInsights(metrics.topPrograms, studentValue.programEvidence);
  const relevanceBreakdown = (lifecycle.relevance ?? []).map((row) => ({
    label: formatDisplayLabel(row.value),
    students: row.students,
    records: row.programPairs,
  }));
  const applicationOutcomeBreakdown = (lifecycleApplications.outcomes ?? []).map((row) => ({
    label: applicationOutcomeOptions.find((option) => option.value === row.value)?.label ?? formatDisplayLabel(row.value),
    students: row.students,
    records: row.attempts,
  }));
  const explicitRelevancePairs = relevanceBreakdown.reduce((total, row) => total + Number(row.records || 0), 0);
  const applicationAttemptCount = applicationOutcomeBreakdown.reduce((total, row) => total + Number(row.records || 0), 0);

  return (
    <section className="maintainer-panel beta-metrics-panel" aria-label="Beta product metrics">
      <BetaOverview overview={metrics.overview} setupPaths={metrics.setupPaths} updated={formatDateTime(refreshedAt || metrics.generatedAt)}
        waiting={waitlistPipeline.available ? waitlistPipeline.stillWaiting : null} />
      <BetaEngagement engagement={metrics.engagement} studentValue={studentValue} />
      <MetricExplorer>
        <section aria-label="Outreach">
          <BetaMetricSection title="Email activation reminders" description="One personal reminder per student. Activation can happen through any setup path. Timing alone cannot tell us what prompted it.">
            <AlertReminderOutreach rows={metrics.alertReminders} formatTime={formatDateTime} />
          </BetaMetricSection>
          <BetaMetricSection title="Invitation outreach" description="Joins are credited to the last email before signup. Alerts, saves and Watches show current activity.">
            <InvitationOutreach rows={metrics.outreach} />
          </BetaMetricSection>
          <BetaMetricSection title="Beta Intake" description="Waitlist interest reconciled with private invitations without storing raw email in analytics.">
            <dl className="beta-evidence-grid">
              <BetaEvidenceMetric metric={{
                label: 'Interested',
                value: waitlistPipeline.available ? waitlistPipeline.interested : 'N/A',
                detail: waitlistPipeline.available
                  ? `${waitlist.total ?? 0} waitlist submission${waitlist.total === 1 ? '' : 's'}`
                  : 'Capture database is unavailable',
              }} />
              <BetaEvidenceMetric metric={{
                label: 'Pending Email Confirmation',
                value: waitlist.available ? waitlist.pendingConfirmation ?? 0 : 'N/A',
                detail: 'Excluded from demand and invitation metrics until confirmed',
              }} />
              <BetaEvidenceMetric metric={{
                label: 'Invited From Waitlist',
                value: waitlistPipeline.available ? waitlistPipeline.invitedFromWaitlist : 'N/A',
                detail: `${invitations.invited ?? 0} total beta invite${invitations.invited === 1 ? '' : 's'} across all cohorts`,
              }} />
              <BetaEvidenceMetric metric={{
                label: 'Joined From Waitlist',
                value: waitlistPipeline.available ? waitlistPipeline.openedFromWaitlist : 'N/A',
                detail: `${invitations.opened ?? 0} of ${invitations.invited ?? 0} invited addresses joined across all cohorts`,
              }} />
              <BetaEvidenceMetric metric={{
                label: 'Still Waiting',
                value: waitlistPipeline.available ? waitlistPipeline.stillWaiting : 'N/A',
                detail: 'Interested students without a sent or active invitation',
              }} />
            </dl>
          </BetaMetricSection>
          <BetaMetricSection title="Email & Watch Status" description="Current student workspaces. A Watch records interest. Email also requires an active subscription and an eligible program update.">
            <dl className="beta-evidence-grid">
              <BetaEvidenceMetric metric={{
                label: 'Joined',
                value: metrics.workspaces?.total ?? 'N/A',
                detail: 'Student workspaces across all cohorts',
              }} />
              <BetaEvidenceMetric metric={{
                label: 'Email active',
                value: formatCountOf(operations.activeAlertProfiles, metrics.workspaces?.total),
                detail: 'Current email consent and subscription',
              }} />
              <BetaEvidenceMetric metric={{
                label: 'Watching programs',
                value: operations.explicitWatchers ?? 'N/A',
                detail: `${operations.explicitWatchPairs ?? 0} current Watches`,
              }} />
              <BetaEvidenceMetric metric={{
                label: 'Watching without email',
                value: formatCountOf(operations.watchersWithoutEmail, operations.explicitWatchers),
                detail: `${operations.watchesWithoutEmail ?? 0} Watches without active email`,
              }} />
            </dl>
          </BetaMetricSection>
        </section>
        <section aria-label="Programs">
          <ProgramRanking programs={combinedProgramInsights} nameFor={getBetaMetricProgramName} />
          <BetaMetricSection
            title="Program Lifecycle"
            description="Relevance judgments, application events, and active watches are counted independently."
          >
            <dl className="beta-compact-metrics">
              <BetaEvidenceMetric metric={{
                label: 'Explicit Relevance',
                value: explicitRelevancePairs,
                detail: 'Student-program judgments; inferred application relevance excluded',
              }} />
              <BetaEvidenceMetric metric={{
                label: 'Application Attempts',
                value: applicationAttemptCount,
                detail: `${lifecycleApplications.repeatProgramPairs ?? 0} repeat-cycle program pair${lifecycleApplications.repeatProgramPairs === 1 ? '' : 's'}`,
              }} />
              <BetaEvidenceMetric metric={{
                label: 'Current Watches',
                value: lifecycleWatches.programPairs ?? 0,
                detail: `${lifecycleWatches.students ?? 0} student${lifecycleWatches.students === 1 ? '' : 's'} watching`,
              }} />
            </dl>
            <div className="beta-metric-columns">
              <MetricBreakdownList title="Relevance" rows={relevanceBreakdown} emptyLabel="No explicit relevance responses yet." />
              <MetricBreakdownList title="Application Outcomes" rows={applicationOutcomeBreakdown} emptyLabel="No application attempts yet." />
            </div>
            <dl className="beta-compact-metrics">
              <BetaEvidenceMetric metric={{
                label: 'Applied + Watching',
                value: lifecyclePersistence.appliedAndWatching ?? 0,
                detail: 'Student-program pairs still monitored after an application',
              }} />
              <BetaEvidenceMetric metric={{
                label: 'Not Selected + Watching',
                value: lifecyclePersistence.notSelectedAndWatching ?? 0,
                detail: 'Non-selection did not end monitoring',
              }} />
              <BetaEvidenceMetric metric={{
                label: 'Future Cycle + Watching',
                value: lifecyclePersistence.futureCycleAndWatching ?? 0,
                detail: 'Explicit future-cycle fit with an active watch',
              }} />
              <BetaEvidenceMetric metric={{
                label: 'Named-Cycle Reapplications',
                value: lifecycleApplications.namedCycleReapplicationPairs ?? 0,
                detail: 'Pairs with attempts recorded in more than one named cycle',
              }} />
            </dl>
          </BetaMetricSection>
        </section>
        <section aria-label="Outcomes & delivery">
          <h3 className="bo-history">Product evidence · Last {metrics.periodDays ?? 30} days</h3>
          <BetaMetricSection title="Student Value" description="Useful decisions and observable next steps. Missing responses remain unknown.">
            <dl className="beta-evidence-grid">
              {studentValueMetrics.map((metric) => <BetaEvidenceMetric metric={metric} key={metric.label} />)}
            </dl>
            <CohortOutcomeList rows={studentValue.testerSegments} />
          </BetaMetricSection>
          <BetaMetricSection
            title="Proactive Delivery"
            description="Observed delivery journeys. Entry source is context, not proof that an email caused the action."
          >
            <dl className="beta-evidence-grid">
              <BetaEvidenceMetric metric={{
                label: 'Sent / Attempted',
                value: formatCountOf(proactiveSummary.sent ?? 0, proactiveSummary.attemptedDeliveries ?? 0),
                detail: `Sent to ${proactiveSummary.reachedRecipients ?? 0} student workspaces · ${proactiveSummary.failed ?? 0} failed · ${proactiveSummary.skipped ?? 0} skipped · ${proactiveSummary.unsubscribedRecipients ?? 0} unsubscribed`,
              }} />
              <BetaEvidenceMetric metric={{
                label: 'Matched / Evaluated',
                value: formatCountOf(
                  proactiveSummary.eligibleRecipientEvaluations ?? 0,
                  proactiveSummary.consideredRecipientEvaluations ?? 0,
                ),
                detail: `${proactiveSummary.noMatch ?? 0} no strong match · ${proactiveSummary.duplicateSuppressed ?? 0} duplicate sends blocked; all runs, including repeat evaluations`,
              }} />
              <BetaEvidenceMetric metric={{
                label: 'Immediate / Digest',
                value: `${proactiveSummary.immediate ?? 0} / ${proactiveSummary.digest ?? 0}`,
                detail: 'Sent messages by format',
              }} />
              <BetaEvidenceMetric metric={{
                label: 'Official-Source Clicks',
                value: proactiveEngagement.source_clicked?.events ?? 0,
                detail: `${proactiveEngagement.source_clicked?.recipients ?? 0} distinct student workspaces`,
              }} />
              <BetaEvidenceMetric metric={{
                label: 'Program Opens',
                value: proactiveEngagement.program_opened?.events ?? 0,
                detail: 'ApplyFirst detail views opened from a delivery link',
              }} />
              <BetaEvidenceMetric metric={{
                label: 'Relevant After Delivery',
                value: formatCountOf(
                  proactiveValue.relevantProgramItems ?? 0,
                  proactiveValue.deliveredProgramItems ?? 0,
                ),
                detail: 'Explicit this-cycle or future-cycle judgments only',
              }} />
              <BetaEvidenceMetric metric={{
                label: 'New Relevant Discovery',
                value: formatCountOf(
                  proactiveValue.newRelevantProgramItems ?? 0,
                  proactiveValue.awarenessAnsweredItems ?? 0,
                ),
                detail: 'Relevant programs explicitly reported as new to the student',
              }} />
            </dl>
            <div className="beta-metric-columns">
              <MetricBreakdownList
                title="One-Tap Feedback"
                rows={['useful', 'not_relevant', 'already_knew', 'inaccurate'].map((action) => ({
                  label: formatDisplayLabel(action),
                  students: proactiveEngagement[action]?.recipients ?? 0,
                  records: proactiveEngagement[action]?.events ?? 0,
                }))}
                emptyLabel="No proactive-delivery feedback yet."
              />
              <MetricBreakdownList
                title="Observed Next Actions"
                rows={[
                  { label: 'Saved', ...proactiveDownstreamStat('program_saved') },
                  { label: 'Watched', ...proactiveDownstreamStat('watch_started') },
                  { label: 'Official Source', ...proactiveDownstreamStat('official_source_clicked') },
                  { label: 'Application Attempt', ...proactiveDownstreamStat('application_recorded') },
                ]}
                emptyLabel="No downstream delivery-context actions yet."
              />
            </div>
          </BetaMetricSection>
        </section>
        <section aria-label="Operations">
          <MonitoringOverview reliability={reliability} />
          <details className="beta-metrics-details">
            <summary>Audit coverage, accuracy and timing</summary>
            <BetaMetricSection title="Trust & Reliability" description="Whether students can depend on source data and alerts.">
              <dl className="beta-compact-metrics">
                <BetaEvidenceMetric metric={{
                  label: 'Fresh Sources',
                  value: formatCountOf(sourceFreshness.numerator, sourceFreshness.denominator),
                  detail: `${sourceFreshness.due ?? 0} active or warmup sources due`,
                }} />
                <BetaEvidenceMetric metric={{
                  label: 'Audited Accuracy',
                  value: accuracy.denominator ? formatCountOf(accuracy.numerator, accuracy.denominator) : 'N/A',
                  detail: `${accuracy.auditedRecords ?? 0} audited records`,
                }} />
                <BetaEvidenceMetric metric={{
                  label: 'Confirmed Alert Accuracy',
                  value: accuracy.byField?.alertCorrect?.denominator
                    ? formatCountOf(accuracy.byField.alertCorrect.numerator, accuracy.byField.alertCorrect.denominator)
                    : 'N/A',
                  detail: 'Maintainer-confirmed alert audits',
                }} />
                <BetaEvidenceMetric metric={{
                  label: 'Known Openings Detected',
                  value: knownOpenings.denominator ? formatCountOf(knownOpenings.numerator, knownOpenings.denominator) : 'N/A',
                  detail: 'Maintainer-audited known openings',
                }} />
                <BetaEvidenceMetric metric={{
                  label: 'Incorrect Alert Reports',
                  value: engagement.inaccurate?.events ?? 0,
                  detail: `${engagement.inaccurate?.participants ?? 0} watcher${engagement.inaccurate?.participants === 1 ? '' : 's'} · ${reliability.deliveries?.sent ?? 0} sent deliveries`,
                }} />
                <BetaEvidenceMetric metric={{
                  label: 'Detection To Alert',
                  value: reliability.notificationLatency?.all?.status === 'available'
                    ? `${reliability.notificationLatency.all.median}h median`
                    : 'N/A',
                  detail: `${formatLatencyPath(reliability.notificationLatency?.automatic, 'auto')} · ${formatLatencyPath(reliability.notificationLatency?.manual, 'manual')}`,
                }} />
                <BetaEvidenceMetric metric={{
                  label: 'Correction Time',
                  value: reliability.correctionTime?.status === 'available'
                    ? `${reliability.correctionTime.median}h median`
                    : 'N/A',
                  detail: `${reliability.corrections?.resolved ?? 0} of ${reliability.corrections?.recorded ?? 0} correction records resolved`,
                }} />
                <BetaEvidenceMetric metric={{
                  label: 'Delivery Failures',
                  value: reliability.deliveries?.failed ?? 0,
                  detail: `${reliability.deliveries?.total ?? 0} delivery attempts`,
                }} />
              </dl>
            </BetaMetricSection>
          </details>
          <BetaMetricSection title="Monitoring workload" description="Current coverage, review volume and time spent maintaining the beta.">
            <dl className="beta-operations-strip">
              <BetaEvidenceMetric metric={{ label: 'Enabled sources', value: operations.monitoredPrograms ?? 0, detail: 'Official pages monitored' }} />
              <BetaEvidenceMetric metric={{ label: 'Excluded Email Records', value: (operations.internalEmailProfiles ?? 0) + (operations.unlinkedEmailRequests ?? 0), detail: `${operations.internalEmailProfiles ?? 0} internal profiles · ${operations.unlinkedEmailRequests ?? 0} unlinked requests` }} />
              <BetaEvidenceMetric metric={{ label: 'Explicit Watches', value: operations.explicitWatchPairs ?? 0, detail: `${operations.explicitWatchers ?? 0} student${operations.explicitWatchers === 1 ? '' : 's'} · ${operations.explicitlyWatchedPrograms ?? 0} program${operations.explicitlyWatchedPrograms === 1 ? '' : 's'}` }} />
              <BetaEvidenceMetric metric={{ label: 'Manual Alert Review', value: formatCountOf(reliability.alertCandidates?.manualReview, reliability.alertCandidates?.total), detail: `${reliability.alertCandidates?.automatic ?? 0} automatic · ${reliability.alertCandidates?.total ?? 0} total` }} />
              <BetaEvidenceMetric metric={{
                label: 'Human Time / 7d',
                value: operations.time7Days?.status === 'available' ? formatMinutes(operations.time7Days.total) : 'N/A',
                detail: operations.time7Days?.status === 'available'
                  ? `${operations.time7Days.entryCount} manually logged entr${operations.time7Days.entryCount === 1 ? 'y' : 'ies'}`
                  : 'No time entries logged for this period',
              }} />
            </dl>
          </BetaMetricSection>
          <BetaEvidenceEntryForms onRecordAudit={onRecordAudit} onRecordTime={onRecordTime} />
        </section>
        <section aria-label="Diagnostics">
          <h3 className="bo-history">Product diagnostics · Last {metrics.periodDays ?? 30} days</h3>
          <div className="beta-metrics-detail-grid">
            <section>
              <h3>Student Journey</h3>
              {journeyRows.map(([label, value]) => (
                <p key={label}><strong>{value}</strong><span>{label}</span>
                  <MetricBar value={value} max={Math.max(...journeyRows.map(row => row[1]))} />
                </p>
              ))}
            </section>
            <section>
              <h3>Secondary Signals</h3>
              <dl>
                <div><dt>Started Watching</dt><dd>{funnel.watch_started ?? 0}</dd></div>
                <div><dt>Saved Focus</dt><dd>{funnel.focus_saved ?? 0}</dd></div>
                <div><dt>Submitted An Update</dt><dd>{funnel.contribution_submitted ?? 0}</dd></div>
                <div><dt>Alert Marked Useful</dt><dd>{engagement.useful?.events ?? 0}</dd></div>
                <div><dt>Historical: Applied Earlier</dt><dd>{outcomes.applied_earlier ?? 0}</dd></div>
                <div><dt>Waitlist Demand</dt><dd>{metrics.waitlist?.uniqueEmails ?? '-'}</dd></div>
                <div><dt>Pending Confirmation</dt><dd>{metrics.waitlist?.pendingConfirmation ?? '-'}</dd></div>
              </dl>
            </section>
            <section>
              <h3>Data Freshness</h3>
              <dl>
                <div><dt>Product Activity</dt><dd>{metricFreshness.latestProductActivityAt ? formatDateTime(metricFreshness.latestProductActivityAt) : 'No data'}</dd></div>
                <div><dt>Source Check</dt><dd>{metricFreshness.latestSourceCheckAt ? formatDateTime(metricFreshness.latestSourceCheckAt) : 'No data'}</dd></div>
                <div><dt>Proactive Delivery</dt><dd>{metricFreshness.latestProactiveDeliveryAt ? formatDateTime(metricFreshness.latestProactiveDeliveryAt) : 'No data'}</dd></div>
                <div><dt>Waitlist Signup</dt><dd>{metricFreshness.latestWaitlistSignupAt ? formatDateTime(metricFreshness.latestWaitlistSignupAt) : 'No data'}</dd></div>
              </dl>
            </section>
          </div>
          <BetaSegmentationDetails
            studentSegments={studentValue.segments}
            opportunityCategories={studentValue.opportunityCategories}
            waitlistSegments={metrics.waitlist?.segments}
          />
          <BetaMetricSection title="Independent Usability" description="Whether students can get value without high-touch coaching.">
            <dl className="beta-compact-metrics">
              <BetaEvidenceMetric metric={{
                label: 'First Useful Decision',
                value: independent.timeToFirstUsefulDecision?.status === 'available'
                  ? `${independent.timeToFirstUsefulDecision.median}h median`
                  : 'N/A',
                detail: independent.timeToFirstUsefulDecision?.status === 'available'
                  ? `${independent.timeToFirstUsefulDecision.count} students · ${independent.timeToFirstUsefulDecision.min}-${independent.timeToFirstUsefulDecision.max}h range`
                  : 'No eligible decisions yet',
              }} />
              <BetaEvidenceMetric metric={{
                label: 'Relevant-Window Return',
                value: relevantWindow.status === 'available'
                  ? formatCountOf(relevantWindow.returnedStudents, relevantWindow.eligibleStudents)
                  : 'N/A',
                detail: relevantWindow.status === 'available'
                  ? `${relevantWindow.eligibleAlerts} mature alerts · ${relevantWindow.immatureAlerts} still observing`
                  : 'No mature relevant alert window',
              }} />
              <BetaEvidenceMetric metric={{
                label: 'Save, Focus & Alert Events',
                value: metrics.workspaces?.savedFocusAndAlertEvents30Days ?? 'N/A',
                detail: 'Workspaces recording all three actions in 30 days',
              }} />
              <BetaEvidenceMetric metric={{
                label: 'Activity on multiple days',
                value: independent.ordinaryReturn30Days ?? 0,
                detail: 'Workspaces with events on at least two UTC dates',
              }} />
            </dl>
            <MetricBreakdownList title="Support Used" rows={studentValue.supportLevels} emptyLabel="No support context recorded yet." />
          </BetaMetricSection>
          <MetricBreakdownList title="Friction Categories" rows={studentValue.frictionCategories} emptyLabel="No friction has been categorized yet." />
        </section>
        <section aria-label="Participants">
          {participants && (participants.total ?? participants.participants?.length ?? 0) > 0 ? (
            <BetaParticipantActivityPanel
              payload={participants}
              loading={participantsLoading}
              onPageChange={onParticipantPageChange}
              onSegmentChange={onParticipantSegmentChange}
            />
          ) : <p>{participantsLoading ? 'Loading participants…' : participants ? 'No workspaces yet.' : 'Participant data unavailable.'}</p>}
        </section>
      </MetricExplorer>
    </section>
  );
}

function BetaMetricSection({ title, description, children }) {
  return (
    <section className="beta-metric-section">
      <div className="beta-metric-section-heading">
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
      {children}
    </section>
  );
}

function BetaEvidenceMetric({ metric }) {
  return (
    <div className="beta-evidence-metric">
      <dt>{metric.label}</dt>
      <dd>
        <strong>{metric.value}</strong>
        <span>{metric.detail}</span>
      </dd>
    </div>
  );
}

function MetricBreakdownList({ title, rows = [], emptyLabel }) {
  const peak = Math.max(0, ...rows.map(row => row.students));
  return (
    <section className="beta-breakdown-list">
      <h4>{title}</h4>
      {rows.length ? rows.map((row) => (
        <p key={row.label}>
          <span>{formatDisplayLabel(row.label)}</span>
          <strong>{row.students} student{row.students === 1 ? '' : 's'} · {row.records} record{row.records === 1 ? '' : 's'}</strong>
          <MetricBar value={row.students} max={peak} />
        </p>
      )) : <p>{emptyLabel}</p>}
    </section>
  );
}

function CohortOutcomeList({ rows = [] }) {
  if (!rows.length) return null;

  return (
    <section className="beta-cohort-outcomes">
      <h4>Value By Tester Group</h4>
      <div>
        {rows.map((row) => (
          <article key={row.testerSegment}>
            <strong>{testerSegmentOptions.find((option) => option.value === row.testerSegment)?.label ?? formatDisplayLabel(row.testerSegment)}</strong>
            <span>{row.students} student{row.students === 1 ? '' : 's'}</span>
            <p>{row.eligibleActivated} recorded a decision · {row.foundRelevant} found relevant · {row.newDiscoveryStudents} new discovery · {row.externalActionStudents} external action</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function BetaSegmentationDetails({ studentSegments = [], opportunityCategories = [], waitlistSegments = {} }) {
  const classRoleRows = studentSegments.slice(0, 8).map((row) => ({
    label: `${row.classYear} / ${row.roleTrack}`,
    value: `${row.students} student${row.students === 1 ? '' : 's'} · ${row.records} decision${row.records === 1 ? '' : 's'}`,
  }));
  const categoryRows = opportunityCategories.slice(0, 8).map((row) => ({
    label: row.label,
    value: `${row.relevantStudents} relevant · ${row.externalActionStudents} external action`,
  }));
  const waitlistRows = [
    ...(waitlistSegments?.classYears ?? []).map(row => ({ label: `Year · ${row.label}`, value: row.students })),
    ...(waitlistSegments?.interests ?? []).map(row => ({ label: `Interest · ${row.label}`, value: row.students })),
  ];

  return (
    <div className="beta-segment-diagnostics">
      <SimpleMetricRows title="Class Year / Role" rows={classRoleRows} emptyLabel="No voluntary profile segments yet." />
      <SimpleMetricRows title="Opportunity Categories" rows={categoryRows} emptyLabel="No category decisions yet." />
      <SimpleMetricRows title="Waitlist Context" rows={waitlistRows} emptyLabel="Waitlist segments are unavailable." />
    </div>
  );
}

function SimpleMetricRows({ title, rows, emptyLabel }) {
  return (
    <section>
      <h4>{title}</h4>
      {rows.length ? rows.map((row, index) => (
        <p key={`${row.label}-${index}`}><span>{row.label}</span><strong>{row.value}</strong></p>
      )) : <p><span>{emptyLabel}</span></p>}
    </section>
  );
}

function mergeProgramInsights(eventRows = [], evidenceRows = []) {
  const rowsByProgram = new Map();

  for (const row of eventRows ?? []) rowsByProgram.set(row.programId, { ...row });
  for (const row of evidenceRows ?? []) {
    rowsByProgram.set(row.programId, { ...(rowsByProgram.get(row.programId) ?? {}), ...row });
  }

  return [...rowsByProgram.values()].sort(
    (left, right) =>
      (right.externalActionStudents ?? 0) - (left.externalActionStudents ?? 0) ||
      (right.relevantStudents ?? 0) - (left.relevantStudents ?? 0) ||
      (right.saves ?? 0) - (left.saves ?? 0) ||
      (right.uniqueViewers ?? right.views ?? 0) - (left.uniqueViewers ?? left.views ?? 0),
  );
}

function formatCountOf(value = 0, total = 0) {
  return total ? `${value} of ${total}` : 'N/A';
}

function formatMinutes(value = 0) {
  if (!value) return '0h';
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  return hours ? `${hours}h${minutes ? ` ${minutes}m` : ''}` : `${minutes}m`;
}

function formatLatencyPath(metric, label) {
  return metric?.status === 'available'
    ? `${metric.median}h ${label} (${metric.count})`
    : `${label} N/A`;
}

function BetaEvidenceEntryForms({ onRecordAudit, onRecordTime }) {
  const [auditDraft, setAuditDraft] = useState({
    programId: '',
    auditType: 'known_opening',
    eventAt: '',
    verifiedDeadlineAt: '',
    detected: '',
    detectedAt: '',
    alertCandidateId: '',
    statusCorrect: '',
    deadlineCorrect: '',
    eligibilityCorrect: '',
    urlCorrect: '',
    freshnessCorrect: '',
    alertCorrect: '',
    evidenceUrl: '',
    evidenceNote: '',
  });
  const [timeDraft, setTimeDraft] = useState({
    category: 'monitoring_review',
    minutes: '',
    periodDate: new Date().toISOString().slice(0, 10),
    note: '',
  });
  const [auditState, setAuditState] = useState('idle');
  const [timeState, setTimeState] = useState('idle');
  const updateAudit = (field, value) => setAuditDraft((current) => ({ ...current, [field]: value }));
  const updateTime = (field, value) => setTimeDraft((current) => ({ ...current, [field]: value }));
  const toNullableBoolean = (value) => value === '' ? null : value === 'true';

  const submitAudit = async (event) => {
    event.preventDefault();
    setAuditState('saving');
    try {
      const payload = {
        ...auditDraft,
        detected: toNullableBoolean(auditDraft.detected),
        statusCorrect: toNullableBoolean(auditDraft.statusCorrect),
        deadlineCorrect: toNullableBoolean(auditDraft.deadlineCorrect),
        eligibilityCorrect: toNullableBoolean(auditDraft.eligibilityCorrect),
        urlCorrect: toNullableBoolean(auditDraft.urlCorrect),
        freshnessCorrect: toNullableBoolean(auditDraft.freshnessCorrect),
        alertCorrect: toNullableBoolean(auditDraft.alertCorrect),
      };
      if (auditDraft.auditType === 'correction') {
        payload.reportedAt = auditDraft.eventAt;
        payload.resolvedAt = auditDraft.verifiedDeadlineAt;
        payload.eventAt = '';
        payload.verifiedDeadlineAt = '';
      }
      await onRecordAudit(payload);
      setAuditState('saved');
    } catch {
      setAuditState('error');
    }
  };

  const submitTime = async (event) => {
    event.preventDefault();
    setTimeState('saving');
    try {
      await onRecordTime({ ...timeDraft, minutes: Number(timeDraft.minutes) });
      setTimeDraft((current) => ({ ...current, minutes: '', note: '' }));
      setTimeState('saved');
    } catch {
      setTimeState('error');
    }
  };

  return (
    <details className="beta-evidence-entry">
      <summary>Record Manual Beta Evidence</summary>
      <p>Use this only for verified monitoring audits or approximate maintainer time.</p>
      <div className="beta-evidence-entry-grid">
        <form onSubmit={submitAudit}>
          <h4>Monitoring Audit</h4>
          <label>
            <span>Program ID</span>
            <input required list="beta-audit-programs" value={auditDraft.programId} onChange={(event) => updateAudit('programId', event.target.value)} />
            <datalist id="beta-audit-programs">
              {opportunities.map((opportunity) => <option value={opportunity.id} key={opportunity.id}>{opportunity.name}</option>)}
            </datalist>
          </label>
          <label>
            <span>Audit Type</span>
            <select value={auditDraft.auditType} onChange={(event) => updateAudit('auditType', event.target.value)}>
              <option value="known_opening">Known Opening</option>
              <option value="information_accuracy">Information Accuracy</option>
              <option value="correction">Correction</option>
            </select>
          </label>
          {auditDraft.auditType === 'known_opening' ? (
            <>
              <label><span>Verified Opening</span><input type="datetime-local" value={auditDraft.eventAt} onChange={(event) => updateAudit('eventAt', event.target.value)} /></label>
              <label><span>Verified Deadline</span><input type="datetime-local" value={auditDraft.verifiedDeadlineAt} onChange={(event) => updateAudit('verifiedDeadlineAt', event.target.value)} /></label>
              <BooleanAuditSelect label="Did ApplyFirst Detect It?" value={auditDraft.detected} onChange={(value) => updateAudit('detected', value)} />
              {auditDraft.detected === 'true' ? (
                <>
                  <label><span>First Verified Detection</span><input type="datetime-local" value={auditDraft.detectedAt} onChange={(event) => updateAudit('detectedAt', event.target.value)} /></label>
                  <label><span>Alert Candidate ID</span><input value={auditDraft.alertCandidateId} onChange={(event) => updateAudit('alertCandidateId', event.target.value)} /></label>
                </>
              ) : null}
            </>
          ) : null}
          {auditDraft.auditType === 'information_accuracy' ? (
            <div className="beta-audit-accuracy-grid">
              <BooleanAuditSelect label="Status Correct" value={auditDraft.statusCorrect} onChange={(value) => updateAudit('statusCorrect', value)} />
              <BooleanAuditSelect label="Deadline Correct" value={auditDraft.deadlineCorrect} onChange={(value) => updateAudit('deadlineCorrect', value)} />
              <BooleanAuditSelect label="Eligibility Correct" value={auditDraft.eligibilityCorrect} onChange={(value) => updateAudit('eligibilityCorrect', value)} />
              <BooleanAuditSelect label="URL Correct" value={auditDraft.urlCorrect} onChange={(value) => updateAudit('urlCorrect', value)} />
              <BooleanAuditSelect label="Freshness Correct" value={auditDraft.freshnessCorrect} onChange={(value) => updateAudit('freshnessCorrect', value)} />
              <BooleanAuditSelect label="Alert Correct" value={auditDraft.alertCorrect} onChange={(value) => updateAudit('alertCorrect', value)} />
            </div>
          ) : null}
          {auditDraft.auditType === 'correction' ? (
            <>
              <label><span>Reported</span><input type="datetime-local" value={auditDraft.eventAt} onChange={(event) => updateAudit('eventAt', event.target.value)} /></label>
              <label><span>Resolved</span><input type="datetime-local" value={auditDraft.verifiedDeadlineAt} onChange={(event) => updateAudit('verifiedDeadlineAt', event.target.value)} /></label>
            </>
          ) : null}
          <label><span>Evidence URL</span><input type="url" value={auditDraft.evidenceUrl} onChange={(event) => updateAudit('evidenceUrl', event.target.value)} /></label>
          <label><span>Short Note</span><textarea value={auditDraft.evidenceNote} onChange={(event) => updateAudit('evidenceNote', event.target.value)} /></label>
          <button type="submit" disabled={!onRecordAudit || auditState === 'saving'}>{auditState === 'saving' ? 'Saving...' : 'Save Audit'}</button>
          {auditState === 'saved' ? <small>Audit saved.</small> : auditState === 'error' ? <small>Audit could not be saved.</small> : null}
        </form>
        <form onSubmit={submitTime}>
          <h4>Human Time</h4>
          <label>
            <span>Work Type</span>
            <select value={timeDraft.category} onChange={(event) => updateTime('category', event.target.value)}>
              <option value="monitoring_review">Monitoring / Review</option>
              <option value="data_correction">Correcting Data</option>
              <option value="user_support">Supporting Students</option>
            </select>
          </label>
          <label><span>Minutes</span><input required min="1" max="1440" type="number" value={timeDraft.minutes} onChange={(event) => updateTime('minutes', event.target.value)} /></label>
          <label><span>Date</span><input required type="date" value={timeDraft.periodDate} onChange={(event) => updateTime('periodDate', event.target.value)} /></label>
          <label><span>Optional Note</span><textarea value={timeDraft.note} onChange={(event) => updateTime('note', event.target.value)} /></label>
          <button type="submit" disabled={!onRecordTime || timeState === 'saving'}>{timeState === 'saving' ? 'Saving...' : 'Save Time'}</button>
          {timeState === 'saved' ? <small>Time saved.</small> : timeState === 'error' ? <small>Time could not be saved.</small> : null}
        </form>
      </div>
    </details>
  );
}

function BooleanAuditSelect({ label, value, onChange }) {
  return (
    <label>
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">Not Audited</option>
        <option value="true">Yes</option>
        <option value="false">No</option>
      </select>
    </label>
  );
}

function getBetaMetricProgramName(programId) {
  const opportunity = opportunities.find((item) => item.id === programId);

  if (opportunity) {
    return getOpportunityDisplayTitle(opportunity);
  }

  const acronyms = new Set(['ai', 'hrt', 'mlh', 'nasa', 'nsf', 'pm', 'swe', 'vc']);

  return String(programId || '')
    .replace(/[-_]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      const normalizedWord = word.toLowerCase();

      return acronyms.has(normalizedWord)
        ? normalizedWord.toUpperCase()
        : `${normalizedWord.charAt(0).toUpperCase()}${normalizedWord.slice(1)}`;
    })
    .join(' ');
}

function BetaParticipantActivityPanel({ payload, loading, onPageChange, onSegmentChange }) {
  const participantRows = payload.participants ?? [];
  const firstVisible = participantRows.length ? payload.offset + 1 : 0;
  const lastVisible = payload.offset + participantRows.length;

  return (
    <section className="beta-participant-details">
      <div className="bd-heading">
        <h3>Participant activity</h3>
        <small>{payload.total ?? participantRows.length} workspace{(payload.total ?? participantRows.length) === 1 ? '' : 's'}</small>
      </div>
      <div className="beta-participant-intro">
        <p>Includes internal workspaces for review. Student totals exclude the Other group. Email status reflects current subscriptions.</p>
        <span>Showing {firstVisible}-{lastVisible} of {payload.total ?? participantRows.length} workspaces.</span>
      </div>
      {participantRows.length ? (
        <div className="beta-participant-table-wrap">
          <table className="beta-participant-table">
            <thead>
              <tr>
                <th scope="col">Invite</th>
                <th scope="col">Tester Group</th>
                <th scope="col">Last Active</th>
                <th scope="col">Activity</th>
                <th scope="col">Programs</th>
                <th scope="col">Setup</th>
                <th scope="col">Value</th>
                <th scope="col">Support</th>
              </tr>
            </thead>
            <tbody>
              {participantRows.map((participant) => {
                const hasActivity =
                  participant.programViews > 0 ||
                  participant.currentSaves > 0 ||
                  participant.programsSaved > 0 ||
                  participant.programsWatched > 0 ||
                  participant.currentWatches > 0 ||
                  participant.focusCompleted ||
                  participant.alertsEnabled ||
                  participant.sourceClicks > 0 ||
                  participant.contributions > 0;
                return (
                  <tr key={participant.workspaceId}>
                    <td data-label="Invite">
                      <strong>{participant.codeLabel}</strong>
                      <span>{participant.testerSegment === 'other' ? 'Internal' : hasActivity ? 'Explored' : 'No tracked actions'}</span>
                    </td>
                    <td data-label="Tester group">
                      <label className="beta-participant-segment">
                        <span className="sr-only">Tester group for {participant.codeLabel}</span>
                        <select
                          value={participant.testerSegment || 'unknown'}
                          onChange={(event) => onSegmentChange(participant.workspaceId, event.target.value)}
                          disabled={loading || !onSegmentChange}
                        >
                          {testerSegmentOptions.map((option) => (
                            <option value={option.value} key={option.value}>{option.label}</option>
                          ))}
                        </select>
                      </label>
                    </td>
                    <td data-label="Last active">
                      <strong>{formatDateTime(participant.latestActivityAt)}</strong>
                      <span>{participant.activeDays} active day{participant.activeDays === 1 ? '' : 's'}</span>
                    </td>
                    <td data-label="Activity">
                      <strong>{participant.sessions} session{participant.sessions === 1 ? '' : 's'}</strong>
                      <span>{participant.programViews} program view{participant.programViews === 1 ? '' : 's'}</span>
                    </td>
                    <td data-label="Programs">
                      <strong>{participant.currentSaves ?? 'N/A'} saved · {participant.currentWatches ?? 'N/A'} watching</strong>
                      <span>{participant.sourceClicks} official source click{participant.sourceClicks === 1 ? '' : 's'}</span>
                    </td>
                    <td data-label="Setup">
                      <strong className={participant.alertsEnabled ? 'bd-active' : participant.currentWatches > 0 ? 'bd-warning' : ''}>{participant.alertsEnabled ? 'Email active' : participant.currentWatches > 0 ? 'Watching without email' : 'Email inactive'}</strong>
                      <span>{participant.focusCompleted ? 'Focus save recorded' : 'No Focus save event'}</span>
                    </td>
                    <td data-label="Value">
                      <strong>{participant.eligibleActivated ? 'Decision recorded' : 'No decision date recorded'}</strong>
                      <span>{participant.relevantPrograms ?? 0} relevant · {participant.newDiscoveries ?? 0} newly discovered</span>
                      <span>{participant.relevantWindowEligible ? (participant.relevantWindowReturned ? 'Returned after a relevant alert' : 'No return after mature alert yet') : 'Relevant-window return: N/A'}</span>
                    </td>
                    <td data-label="Support">
                      <strong>{participant.latestSupportLevel ? formatDisplayLabel(participant.latestSupportLevel) : 'Not recorded'}</strong>
                      <span>{participant.externalActions ?? 0} external action{participant.externalActions === 1 ? '' : 's'} · {formatDisplayLabel(participant.latestActionState || 'none')}</span>
                      <span>Legacy check-in: {formatBetaOutcome(participant.latestOutcome)}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="maintainer-empty">No student workspaces have been opened yet.</p>
      )}
      {payload.offset > 0 || payload.hasMore ? (
        <div className="beta-participant-pagination" aria-label="Participant activity pages">
          <button
            type="button"
            onClick={() => onPageChange(Math.max(0, payload.offset - payload.limit))}
            disabled={loading || !onPageChange || payload.offset === 0}
          >
            Previous
          </button>
          <span>{loading ? 'Loading...' : `${firstVisible}-${lastVisible} of ${payload.total}`}</span>
          <button
            type="button"
            onClick={() => onPageChange(payload.offset + payload.limit)}
            disabled={loading || !onPageChange || !payload.hasMore}
          >
            Next
          </button>
        </div>
      ) : null}
    </section>
  );
}

function formatBetaOutcome(outcome) {
  const outcomeLabels = {
    found_relevant_program: 'Found A Relevant Program',
    applied_earlier: 'Applied Earlier',
    not_yet: 'Not Yet',
  };

  return outcomeLabels[outcome] || 'No Outcome Yet';
}

function formatPercent(value, total) {
  if (!total) {
    return '0%';
  }

  return `${Math.round((value / total) * 100)}%`;
}

function MaintainerReviewSummary({
  status,
  newProgramCount,
  readinessCount,
  discoveryCount,
  alertCount,
  lastRefreshedAt,
}) {
  const actionTotal = newProgramCount + readinessCount + discoveryCount + alertCount;
  const primaryStatus = actionTotal
    ? `${actionTotal} Item${actionTotal === 1 ? '' : 's'} Need Review`
    : 'Nothing Needs Review';
  const primaryDetail = actionTotal
    ? 'Resolve these before sending student alerts.'
    : 'Source monitoring continues in the background.';
  const primaryTasks = [
    {
      label: 'New Programs',
      value: newProgramCount,
      action: newProgramCount ? 'Qualify Research' : 'Clear',
      detail: newProgramCount ? 'Verify, add, then connect monitoring.' : 'No research leads waiting.',
      tone: newProgramCount ? 'attention' : 'calm',
    },
    {
      label: 'Source Checks',
      value: readinessCount,
      action: readinessCount ? 'Review Sources' : 'Clear',
      detail: readinessCount ? 'Check failed or uncertain sources.' : 'No source issues.',
      tone: readinessCount ? 'attention' : 'calm',
    },
    {
      label: 'New URLs',
      value: discoveryCount,
      action: discoveryCount ? 'Compare URLs' : 'Clear',
      detail: discoveryCount ? 'Accept or reject discovered pages.' : 'No URLs to review.',
      tone: discoveryCount ? 'attention' : 'calm',
    },
    {
      label: 'Alerts',
      value: alertCount,
      action: alertCount ? 'Preview And Send' : 'Clear',
      detail: alertCount ? 'Check recipients before sending.' : 'No alerts to review.',
      tone: alertCount ? 'attention' : 'calm',
    },
  ];

  return (
    <section className="maintainer-summary-panel" aria-label="Maintainer review summary">
      <div className="maintainer-summary-heading">
        <div>
          <span>Review Summary</span>
          <h2>{primaryStatus}</h2>
          <p>{primaryDetail}</p>
        </div>
        <time dateTime={lastRefreshedAt || undefined}>
          {lastRefreshedAt ? `Updated ${formatDateTime(lastRefreshedAt)}` : 'Live state pending'}
        </time>
      </div>
      <div className="maintainer-primary-tasks">
        {primaryTasks.map((task) => (
          <article className={`maintainer-task-card ${task.tone}`} key={task.label}>
            <strong>{task.value}</strong>
            <div>
              <span>{task.label}</span>
              <h3>{task.action}</h3>
              <p>{task.detail}</p>
            </div>
          </article>
        ))}
      </div>
      <div className="maintainer-system-row" aria-label="Worker status">
        <MaintainerMetric label="Active Watches" value={status?.activeWatchRequests ?? status?.watchRequests ?? '-'} />
        <MaintainerMetric label="Monitored Sources" value={status?.officialSources ?? '-'} />
        <MaintainerMetric label="Checks Due" value={status?.dueSources ?? '-'} />
        <MaintainerMetric label="Alert Deliveries" value={status?.alertDeliveries ?? '-'} />
      </div>
    </section>
  );
}

function NewProgramCandidateQueue({ queue, actionById, createLoading, onCreate, onTransition }) {
  const [showForm, setShowForm] = useState(false);
  const [candidateDraft, setCandidateDraft] = useState(defaultNewProgramCandidate);
  const [reviewDrafts, setReviewDrafts] = useState({});
  const candidates = queue?.candidates ?? [];
  const counts = queue?.counts ?? {};
  const activeCandidates = candidates.filter((candidate) => ['candidate', 'verified', 'added'].includes(candidate.status));
  const completedCandidates = candidates.filter((candidate) => ['monitored', 'rejected'].includes(candidate.status));
  const stages = [
    { id: 'candidate', label: 'Candidate' },
    { id: 'verified', label: 'Verified' },
    { id: 'added', label: 'Added' },
    { id: 'monitored', label: 'Monitored' },
  ];

  const updateCandidateDraft = (field, value) => {
    setCandidateDraft((current) => ({ ...current, [field]: value }));
  };

  const getReviewDraft = (candidate) => reviewDrafts[candidate.id] ?? {
    programId: candidate.programId ?? '',
    reviewNote: '',
    confidence: candidate.confidence ?? 'needs_review',
  };

  const updateReviewDraft = (candidate, field, value) => {
    setReviewDrafts((current) => {
      const currentDraft = current[candidate.id] ?? {
        programId: candidate.programId ?? '',
        reviewNote: '',
        confidence: candidate.confidence ?? 'needs_review',
      };

      return {
        ...current,
        [candidate.id]: {
          ...currentDraft,
          [field]: value,
        },
      };
    });
  };

  const submitCandidate = async (event) => {
    event.preventDefault();
    const created = await onCreate(candidateDraft);

    if (created) {
      setCandidateDraft(defaultNewProgramCandidate);
      setShowForm(false);
    }
  };

  const transitionCandidate = async (candidate, statusValue) => {
    const reviewDraft = getReviewDraft(candidate);
    const changed = await onTransition(candidate, statusValue, reviewDraft);

    if (changed) {
      setReviewDrafts((current) => {
        const next = { ...current };
        delete next[candidate.id];
        return next;
      });
    }
  };

  if (queue?.unavailable) {
    return (
      <section className="maintainer-panel new-program-panel">
        <div className="maintainer-panel-heading">
          <div>
            <span>New Program Research</span>
            <h2>Candidate Queue Not Deployed Yet</h2>
          </div>
          <p>Apply migration 016 and deploy the Watch Worker to enable this queue.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="maintainer-panel new-program-panel" aria-label="New program candidate queue">
      <div className="new-program-heading">
        <div className="maintainer-panel-heading">
          <div>
            <span>New Program Research</span>
            <h2>{activeCandidates.length ? `${activeCandidates.length} Lead${activeCandidates.length === 1 ? '' : 's'} Need Action` : 'Research Queue Is Clear'}</h2>
          </div>
          <p>Verify the program, add it to the library, then connect its official source.</p>
        </div>
        <button className="new-program-add-button" type="button" onClick={() => setShowForm((current) => !current)}>
          {showForm ? 'Close Form' : 'Add Research Candidate'}
        </button>
      </div>

      <div className="new-program-stage-strip" aria-label="New program workflow stages">
        {stages.map((stage, index) => (
          <div className={counts[stage.id] ? 'active' : ''} key={stage.id}>
            <small>0{index + 1}</small>
            <strong>{counts[stage.id] ?? 0}</strong>
            <span>{stage.label}</span>
          </div>
        ))}
      </div>

      {showForm ? (
        <form className="new-program-form" onSubmit={submitCandidate}>
          <div className="new-program-form-heading">
            <div>
              <strong>Add A Research Lead</strong>
              <p>Use an official source. Saving the lead does not publish it.</p>
            </div>
            <span>Required fields are marked *</span>
          </div>
          <div className="new-program-form-grid">
            <label>
              <span>Program Name *</span>
              <input required value={candidateDraft.programName} onChange={(event) => updateCandidateDraft('programName', event.target.value)} />
            </label>
            <label>
              <span>Organization *</span>
              <input required value={candidateDraft.organization} onChange={(event) => updateCandidateDraft('organization', event.target.value)} />
            </label>
            <label className="new-program-wide-field">
              <span>Official Program Page *</span>
              <input type="url" required value={candidateDraft.officialUrl} onChange={(event) => updateCandidateDraft('officialUrl', event.target.value)} placeholder="https://..." />
            </label>
            <label>
              <span>Opportunity Type</span>
              <select value={candidateDraft.opportunityType} onChange={(event) => updateCandidateDraft('opportunityType', event.target.value)}>
                <option value="">Choose type</option>
                {newProgramOpportunityTypes.map((type) => <option value={type} key={type}>{type}</option>)}
              </select>
            </label>
            <label>
              <span>Confidence</span>
              <select value={candidateDraft.confidence} onChange={(event) => updateCandidateDraft('confidence', event.target.value)}>
                <option value="needs_review">Needs Review</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </label>
            <label className="new-program-wide-field">
              <span>Official Evidence *</span>
              <textarea required value={candidateDraft.evidenceNote} onChange={(event) => updateCandidateDraft('evidenceNote', event.target.value)} placeholder="What does the official page confirm? Include current dates when available." />
            </label>
            <label className="new-program-wide-field">
              <span>Why It Fits ApplyFirst *</span>
              <textarea required value={candidateDraft.fitReason} onChange={(event) => updateCandidateDraft('fitReason', event.target.value)} placeholder="Explain why this is a special early-career program rather than a standard internship listing." />
            </label>
          </div>
          <details className="new-program-more-fields">
            <summary>More Program Context</summary>
            <div className="new-program-form-grid">
              <label><span>Role Areas</span><input value={candidateDraft.roles} onChange={(event) => updateCandidateDraft('roles', event.target.value)} placeholder="SWE, PM, Quant" /></label>
              <label><span>Class Years</span><input value={candidateDraft.classYears} onChange={(event) => updateCandidateDraft('classYears', event.target.value)} placeholder="Freshman, Sophomore" /></label>
              <label><span>Location</span><input value={candidateDraft.location} onChange={(event) => updateCandidateDraft('location', event.target.value)} /></label>
              <label><span>Format</span><input value={candidateDraft.format} onChange={(event) => updateCandidateDraft('format', event.target.value)} placeholder="Remote, in person, hybrid" /></label>
              <label><span>Duration</span><input value={candidateDraft.duration} onChange={(event) => updateCandidateDraft('duration', event.target.value)} /></label>
              <label><span>Application Status</span><input value={candidateDraft.applicationStatus} onChange={(event) => updateCandidateDraft('applicationStatus', event.target.value)} /></label>
              <label><span>Deadline</span><input value={candidateDraft.deadline} onChange={(event) => updateCandidateDraft('deadline', event.target.value)} /></label>
              <label><span>Evidence Date</span><input type="date" value={candidateDraft.evidenceDate} onChange={(event) => updateCandidateDraft('evidenceDate', event.target.value)} /></label>
              <label>
                <span>Research Source</span>
                <select value={candidateDraft.source} onChange={(event) => updateCandidateDraft('source', event.target.value)}>
                  <option value="maintainer_research">Maintainer Research</option>
                  <option value="scheduled_research">Scheduled Research</option>
                  <option value="student_suggestion">Student Suggestion</option>
                  <option value="trusted_list">Trusted List</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <label>
                <span>Duplicate Check</span>
                <select value={candidateDraft.duplicateType} onChange={(event) => updateCandidateDraft('duplicateType', event.target.value)}>
                  <option value="new_program">New Program</option>
                  <option value="new_subprogram">New Subprogram</option>
                  <option value="existing_cycle">Existing Program Cycle</option>
                  <option value="updated_url">Updated URL</option>
                  <option value="low_confidence_lead">Low-Confidence Lead</option>
                </select>
              </label>
              <label className="new-program-wide-field"><span>Related Program ID</span><input value={candidateDraft.duplicateProgramId} onChange={(event) => updateCandidateDraft('duplicateProgramId', event.target.value)} /></label>
            </div>
          </details>
          <div className="maintainer-actions">
            <button className="maintainer-primary-action" type="submit" disabled={createLoading}>
              {createLoading ? 'Saving...' : 'Save Candidate'}
            </button>
          </div>
        </form>
      ) : null}

      {activeCandidates.length ? (
        <div className="new-program-candidate-list">
          {activeCandidates.map((candidate) => {
            const reviewDraft = getReviewDraft(candidate);
            const activeAction = actionById[candidate.id];
            const needsProgramId = ['verified', 'added'].includes(candidate.status);

            return (
              <article className={`new-program-candidate-card stage-${candidate.status}`} key={candidate.id}>
                <div className="new-program-card-heading">
                  <div>
                    <span>{formatDisplayLabel(candidate.status)}</span>
                    <h3>{candidate.programName}</h3>
                    <p>{candidate.organization}</p>
                  </div>
                  <a href={candidate.officialUrl} target="_blank" rel="noreferrer">Official Source</a>
                </div>
                <dl className="new-program-facts">
                  <div><dt>Type</dt><dd>{candidate.opportunityType || 'Needs classification'}</dd></div>
                  <div><dt>Confidence</dt><dd>{formatDisplayLabel(reviewDraft.confidence)}</dd></div>
                  <div><dt>Evidence</dt><dd>{candidate.evidenceDate ? formatDateTime(candidate.evidenceDate) : 'Date not recorded'}</dd></div>
                  <div><dt>Source</dt><dd>{formatDisplayLabel(candidate.source)}</dd></div>
                </dl>
                <div className="new-program-research-notes">
                  <p><strong>Official evidence</strong>{candidate.evidenceNote}</p>
                  <p><strong>ApplyFirst fit</strong>{candidate.fitReason}</p>
                </div>
                <div className="new-program-review-controls">
                  <label>
                    <span>Review Note *</span>
                    <textarea value={reviewDraft.reviewNote} onChange={(event) => updateReviewDraft(candidate, 'reviewNote', event.target.value)} placeholder="Record what you checked and why this stage is justified." />
                  </label>
                  {candidate.status === 'candidate' ? (
                    <label>
                      <span>Verified Confidence</span>
                      <select value={reviewDraft.confidence} onChange={(event) => updateReviewDraft(candidate, 'confidence', event.target.value)}>
                        <option value="needs_review">Needs Review</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                      </select>
                    </label>
                  ) : null}
                  {needsProgramId ? (
                    <label>
                      <span>Library Program ID *</span>
                      <input value={reviewDraft.programId} onChange={(event) => updateReviewDraft(candidate, 'programId', event.target.value.toLowerCase())} placeholder="program-id-from-opportunities" />
                    </label>
                  ) : null}
                </div>
                <div className="maintainer-actions new-program-actions">
                  {candidate.status === 'candidate' ? (
                    <>
                      <button type="button" disabled={!reviewDraft.reviewNote.trim() || reviewDraft.confidence === 'needs_review' || Boolean(activeAction)} onClick={() => transitionCandidate(candidate, 'verified')}>
                        {activeAction === 'verified' ? 'Verifying...' : 'Mark Verified'}
                      </button>
                      <button className="maintainer-danger-action" type="button" disabled={!reviewDraft.reviewNote.trim() || Boolean(activeAction)} onClick={() => transitionCandidate(candidate, 'rejected')}>Reject</button>
                    </>
                  ) : null}
                  {candidate.status === 'verified' ? (
                    <>
                      <button type="button" disabled={!reviewDraft.reviewNote.trim() || !reviewDraft.programId.trim() || Boolean(activeAction)} onClick={() => transitionCandidate(candidate, 'added')}>
                        {activeAction === 'added' ? 'Updating...' : 'Mark Added'}
                      </button>
                      <button className="maintainer-secondary-action" type="button" disabled={!reviewDraft.reviewNote.trim() || Boolean(activeAction)} onClick={() => transitionCandidate(candidate, 'candidate')}>Return To Candidate</button>
                    </>
                  ) : null}
                  {candidate.status === 'added' ? (
                    <>
                      <button type="button" disabled={!reviewDraft.reviewNote.trim() || !reviewDraft.programId.trim() || Boolean(activeAction)} onClick={() => transitionCandidate(candidate, 'monitored')}>
                        {activeAction === 'monitored' ? 'Checking Source...' : 'Confirm Monitoring'}
                      </button>
                      <button className="maintainer-secondary-action" type="button" disabled={!reviewDraft.reviewNote.trim() || Boolean(activeAction)} onClick={() => transitionCandidate(candidate, 'verified')}>Return To Verified</button>
                    </>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <p className="maintainer-empty">No new-program leads need a decision.</p>
      )}

      {completedCandidates.length ? (
        <details className="new-program-completed">
          <summary>{completedCandidates.length} Completed Or Rejected</summary>
          <div>
            {completedCandidates.map((candidate) => (
              <article key={candidate.id}>
                <span>{formatDisplayLabel(candidate.status)}</span>
                <strong>{candidate.programName}</strong>
                <small>{candidate.programId || candidate.organization}</small>
              </article>
            ))}
          </div>
        </details>
      ) : null}
    </section>
  );
}

function DiscoveryCandidateReviewPanel({ candidates, loading, onReviewCandidate }) {
  return (
    <section className="maintainer-panel maintainer-candidate-review-panel">
      <div className="maintainer-panel-heading">
        <div>
          <span>URL Review</span>
          <h2>{candidates.length} URL{candidates.length === 1 ? ' Needs' : 's Need'} Review</h2>
        </div>
        <p>Compare both pages. Accept only an official, current source.</p>
      </div>
      <div className="maintainer-card-list">
        {candidates.length ? (
          candidates.map((candidate) => (
            <article className="maintainer-candidate-card" key={candidate.id}>
              <div className="maintainer-card-header">
                <div>
                  <span>{formatDisplayLabel(candidate.confidence)}</span>
                  <h3>{candidate.programName || candidate.program_id}</h3>
                  <p>{candidate.title || 'Untitled candidate'}</p>
                </div>
                <div className="candidate-link-row">
                  <a href={candidate.candidate_url} target="_blank" rel="noreferrer">
                    Candidate
                  </a>
                  {candidate.currentOfficialUrl ? (
                    <a href={candidate.currentOfficialUrl} target="_blank" rel="noreferrer">
                      Current
                    </a>
                  ) : null}
                </div>
              </div>
              <dl className="candidate-source-compare">
                <div>
                  <dt>Candidate Host</dt>
                  <dd>{getDisplayHost(candidate.candidate_url)}</dd>
                </div>
                <div>
                  <dt>Current Host</dt>
                  <dd>{getDisplayHost(candidate.currentOfficialUrl)}</dd>
                </div>
                <div>
                  <dt>Query</dt>
                  <dd>{candidate.discovery_query || '-'}</dd>
                </div>
              </dl>
              <p className="maintainer-card-note">{candidate.reason || 'Needs maintainer review.'}</p>
              {candidate.snippet ? <blockquote>{stripHtml(candidate.snippet)}</blockquote> : null}
              <div className="candidate-decision-row">
                <ul className="candidate-review-checklist" aria-label="Review checks before accepting">
                  <li>Official owner</li>
                  <li>Current cycle</li>
                  <li>Audience matches</li>
                </ul>
                <div className="maintainer-actions">
                  <button type="button" onClick={() => onReviewCandidate(candidate, 'accepted')} disabled={loading}>
                    {candidate.program_id === exploreId ? 'Verify Explore posting' : 'Accept & Queue Check'}
                  </button>
                  <button type="button" onClick={() => onReviewCandidate(candidate, 'rejected')} disabled={loading}>
                    Reject URL
                  </button>
                </div>
              </div>
            </article>
          ))
        ) : (
          <p className="maintainer-empty">No pending discovery candidates.</p>
        )}
      </div>
    </section>
  );
}

function MaintainerEmptyState() {
  const steps = [
    'Enter the Worker admin token.',
    'Press Enter or select Load Queue.',
    'Resolve the flagged sources, URLs, and alerts.',
  ];

  return (
    <section className="maintainer-panel maintainer-empty-state" aria-label="Maintainer start state">
      <div>
        <span>Start Here</span>
        <h2>Load The Review Queue.</h2>
        <p>ApplyFirst will load the items that need a maintainer decision.</p>
      </div>
      <ol>
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
    </section>
  );
}

function AlertCandidateActionResult({ result, onDismiss }) {
  const deliveries = result.deliveries ?? [];
  const previewDeliveries = deliveries.slice(0, 3);
  const hiddenDeliveryCount = Math.max(deliveries.length - previewDeliveries.length, 0);

  return (
    <section className={`alert-action-result ${result.tone}`} aria-label="Alert action result">
      <div className="alert-action-result-heading">
        <strong>{result.title}</strong>
        <button type="button" onClick={onDismiss} aria-label="Hide alert action result" title="Hide result">
          x
        </button>
      </div>
      <p>{result.detail}</p>
      {previewDeliveries.length ? (
        <ul>
          {previewDeliveries.map((delivery, index) => (
            <li key={`${delivery.destination}-${delivery.status}-${index}`}>
              <span>{formatDisplayLabel(delivery.status)}</span>
              <em>{delivery.channel || 'email'} / {delivery.destination || 'recipient hidden'}</em>
              {delivery.errorMessage ? <small>{delivery.errorMessage}</small> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {hiddenDeliveryCount ? <p>{hiddenDeliveryCount} more delivery result{hiddenDeliveryCount === 1 ? '' : 's'} hidden.</p> : null}
      <time className="alert-action-result-time" dateTime={result.generatedAt}>
        Previewed {formatDateTime(result.generatedAt)}
      </time>
    </section>
  );
}

function MonitoringReadinessQueue({ queue, onCheckSource, onFindUrl, readinessActions, loading, canLoad }) {
  const groups = queue.groups ?? [];
  const attentionGroup = groups.find((group) => group.key === 'attention');
  const attentionItems = attentionGroup?.items ?? [];
  const trackingGroups = groups.filter((group) => group.key !== 'attention');
  const trackingCount = trackingGroups.reduce((total, group) => total + (group.items?.length ?? 0), 0);

  return (
    <section className="maintainer-panel monitoring-readiness-panel" aria-label="Monitoring readiness queue">
      <div className="maintainer-panel-heading readiness-heading">
        <div>
          <span>Review Queue</span>
          <h2>{queue.needsAttention ?? 0} Program{queue.needsAttention === 1 ? ' Needs' : 's Need'} Review</h2>
        </div>
        <p>Resolve these source or URL issues. Routine tracking is listed below.</p>
      </div>
      {attentionItems.length ? (
        <div className="readiness-action-list">
          {attentionItems.map((item) => (
            <ReadinessItemCard
              item={item}
              key={item.programId}
              onCheckSource={onCheckSource}
              onFindUrl={onFindUrl}
              activeAction={readinessActions[item.programId] ?? ''}
              loading={loading}
              canLoad={canLoad}
            />
          ))}
        </div>
      ) : (
        <div className="maintainer-clear-state">
          <strong>No source issues need review.</strong>
          <span>Tracking continues in the background.</span>
        </div>
      )}
      {trackingGroups.length ? (
        <details className="readiness-tracking-details">
          <summary>View Tracking Status <span>{trackingCount}</span></summary>
          <div className="readiness-groups">
        {trackingGroups.map((group) => (
          <section className="readiness-group" key={group.key}>
            <div className="readiness-group-heading">
              <div>
                <span>{group.label}</span>
                <strong>{group.items?.length ?? 0}</strong>
              </div>
              <p>{getReadinessGroupDescription(group.key)}</p>
            </div>
            <div className="readiness-item-list">
              {group.items?.length ? (
                group.items
                  .slice(0, 4)
                  .map((item) => (
                    <ReadinessItemCard
                      item={item}
                      key={item.programId}
                      onCheckSource={onCheckSource}
                      onFindUrl={onFindUrl}
                      activeAction={readinessActions[item.programId] ?? ''}
                      loading={loading}
                      canLoad={canLoad}
                    />
                  ))
              ) : (
                <p className="maintainer-empty">Nothing in this group.</p>
              )}
            </div>
          </section>
        ))}
          </div>
        </details>
      ) : null}
    </section>
  );
}

function ReadinessItemCard({ item, onCheckSource, onFindUrl, activeAction, loading, canLoad }) {
  const isCheckingSource = activeAction === 'source';
  const isFindingUrl = activeAction === 'url';
  const hasLocalAction = Boolean(activeAction);

  return (
    <article className={`readiness-item-card source-state-${getSourceStateTone(item.state)}${hasLocalAction ? ' is-busy' : ''}`}>
      <div className="readiness-item-header">
        <div>
          <span>{item.state}</span>
          <h3>{item.programName}</h3>
        </div>
        <a href={item.url} target="_blank" rel="noreferrer">
          Source
        </a>
      </div>
      <p>{item.action}</p>
      {item.lastErrorMessage ? (
        <div className="readiness-item-diagnostics" role="note">
          <span><strong>Live Check:</strong> {item.lastErrorMessage}</span>
          <span><strong>Last Verified:</strong> {formatDateTime(item.lastVerifiedAt)}</span>
          <span><strong>Last Successful Fetch:</strong> {formatDateTime(item.lastSuccessfulCheckAt)}</span>
        </div>
      ) : null}
      <div className="readiness-item-footer">
        <dl>
          <div>
            <dt>Watchers</dt>
            <dd>{item.activeWatchCount ?? 0}</dd>
          </div>
          <div>
            <dt>Phase</dt>
            <dd>{formatDisplayLabel(item.schedulePhase || '-')}</dd>
          </div>
          <div>
            <dt>Next</dt>
            <dd>{formatDateTime(item.nextCheckAt)}</dd>
          </div>
        </dl>
        <div className="readiness-item-actions">
          <button type="button" onClick={() => onCheckSource(item.programId)} disabled={!canLoad || loading || hasLocalAction}>
            {isCheckingSource ? 'Checking...' : 'Check Source'}
          </button>
          <button type="button" onClick={() => onFindUrl(item.programId)} disabled={!canLoad || loading || hasLocalAction}>
            {isFindingUrl ? 'Finding...' : 'Find URL'}
          </button>
        </div>
      </div>
    </article>
  );
}

function getReadinessGroupDescription(key) {
  switch (key) {
    case 'attention':
      return 'Needs action: review alerts, accept exact source URLs, or resolve unclear sources.';
    case 'ready':
      return 'Tracking: open or deadline signals worth watching, but not necessarily blocked.';
    case 'closed':
      return 'Tracking: safe to keep watching, but not alert-worthy right now.';
    default:
      return 'Tracking: healthy monitored records waiting for their useful window.';
  }
}

function MaintainerMetric({ label, value }) {
  return (
    <span className="maintainer-metric">
      <strong>{value}</strong>
      {label}
    </span>
  );
}

function ClientErrorLogPanel({ payload }) {
  const [showAllErrors, setShowAllErrors] = useState(false);
  const recentErrors = payload.recent ?? [];
  const visibleErrors = showAllErrors ? recentErrors : recentErrors.slice(0, 5);
  const hiddenErrorCount = Math.max(recentErrors.length - visibleErrors.length, 0);
  const summary = payload.summary ?? {};

  return (
    <section className="maintainer-panel client-error-panel" aria-label="Client reliability log">
      <div className="maintainer-panel-heading client-error-heading">
        <div>
          <span>Reliability</span>
          <h2>Student-Side Errors</h2>
        </div>
        <p>Sanitized failures from synced beta workspaces. Invite codes and personal details are removed.</p>
      </div>

      {payload.unavailable ? (
        <p className="client-error-unavailable">
          Client error reporting is unavailable. {payload.error || 'Check the Worker deployment and D1 migration.'}
        </p>
      ) : null}

      <div className="client-error-summary" aria-label="Client error summary">
        <span>
          <strong>{summary.occurrences7Days ?? 0}</strong>
          Errors In 7 Days
        </span>
        <span>
          <strong>{summary.affectedWorkspaces7Days ?? 0}</strong>
          Students Affected
        </span>
        <span>
          <strong>{summary.occurrences30Days ?? 0}</strong>
          Errors In 30 Days
        </span>
      </div>

      <div className="client-error-list">
        {visibleErrors.length ? (
          visibleErrors.map((error) => (
            <article className="client-error-item" key={error.id}>
              <div className="client-error-topline">
                <div>
                  <strong>{formatClientOperation(error.operation)}</strong>
                  <span>{error.codeLabel || 'Unknown Workspace'}</span>
                </div>
                <time dateTime={error.lastSeenAt}>{formatDateTime(error.lastSeenAt)}</time>
              </div>
              <p>{error.message || 'No diagnostic message was provided.'}</p>
              <div className="client-error-meta">
                {error.httpStatus ? <span>HTTP {error.httpStatus}</span> : null}
                {error.view ? <span>{formatDisplayLabel(error.view)}</span> : null}
                {error.programId ? <span>{error.programId}</span> : null}
                <span>{error.occurrenceCount ?? 1} Occurrence{error.occurrenceCount === 1 ? '' : 's'}</span>
              </div>
              {error.stack || error.componentStack ? (
                <details className="client-error-details">
                  <summary>Technical Details</summary>
                  {error.errorName ? <strong>{error.errorName}</strong> : null}
                  {error.stack ? <pre>{error.stack}</pre> : null}
                  {error.componentStack ? <pre>{error.componentStack}</pre> : null}
                  <small>Fingerprint: {String(error.fingerprint || '').slice(0, 12)}</small>
                </details>
              ) : null}
            </article>
          ))
        ) : (
          <p className="maintainer-empty">No student-side errors have been reported.</p>
        )}
      </div>

      {hiddenErrorCount ? (
        <button className="review-history-toggle" type="button" onClick={() => setShowAllErrors(true)}>
          Show {hiddenErrorCount} More Error{hiddenErrorCount === 1 ? '' : 's'}
        </button>
      ) : showAllErrors && recentErrors.length > 5 ? (
        <button className="review-history-toggle" type="button" onClick={() => setShowAllErrors(false)}>
          Show Fewer Errors
        </button>
      ) : null}
    </section>
  );
}

function formatClientOperation(operation) {
  const labels = {
    application_attempt_save: 'Mark Applied Failed',
    application_attempts_load: 'Application History Load Failed',
    application_outcome_save: 'Outcome Update Failed',
    invite_verification: 'Invite Verification Failed',
    program_evidence_load: 'Program Activity Load Failed',
    program_relevance_save: 'Relevance Save Failed',
    program_watches_load: 'Watch List Load Failed',
    program_watch_save: 'Watch Update Failed',
    react_render: 'Page Render Failed',
    runtime_error: 'Browser Runtime Error',
    unhandled_promise: 'Unhandled Browser Request',
    workspace_load: 'Workspace Load Failed',
    workspace_save: 'Workspace Sync Failed',
  };

  return labels[operation] || formatDisplayLabel(operation || 'Client Error');
}

function ReviewHistoryPanel({ history, events: providedEvents }) {
  const [activeHistoryFilter, setActiveHistoryFilter] = useState('all');
  const [showExpandedHistory, setShowExpandedHistory] = useState(false);
  const allEvents = providedEvents ?? buildReviewHistoryEvents(history);
  const attentionCount = allEvents.filter((event) => event.needsAttention).length;
  const latestEvent = allEvents[0];
  const filters = [
    { id: 'all', label: 'All', count: allEvents.length },
    { id: 'attention', label: 'Needs Review', count: attentionCount },
    { id: 'source', label: 'Sources', count: allEvents.filter((event) => event.category === 'source').length },
    { id: 'alert', label: 'Alerts', count: allEvents.filter((event) => event.category === 'alert').length },
  ];
  const filteredEvents = filterReviewHistoryEvents(allEvents, activeHistoryFilter);
  const compactHistory = filteredEvents.length > 5;
  const visibleHistoryCount = compactHistory && !showExpandedHistory ? 4 : 12;
  const events = filteredEvents.slice(0, visibleHistoryCount);
  const hiddenHistoryCount = Math.max(filteredEvents.length - events.length, 0);

  return (
    <section className="maintainer-panel review-history-panel" aria-label="Maintainer review history">
      <div className="maintainer-panel-heading review-history-heading">
        <div>
          <span>Audit Trail</span>
          <h2>Recent Maintainer Activity</h2>
        </div>
        <p>Review the latest search runs, source checks, URL decisions, and alert attempts in one timeline.</p>
      </div>

      <div className="review-history-toolbar">
        <div className="review-history-kpis" aria-label="Review history summary">
          <span>
            <strong>{allEvents.length}</strong>
            Recent Events
          </span>
          <span className={attentionCount ? 'needs-attention' : ''}>
            <strong>{attentionCount}</strong>
            Need Review
          </span>
          <span>
            <strong>{latestEvent ? formatDateTime(latestEvent.timestamp) : '-'}</strong>
            Latest
          </span>
        </div>
        <div className="review-history-filters" role="group" aria-label="Filter audit trail">
          {filters.map((filter) => (
            <button
              className={activeHistoryFilter === filter.id ? 'active' : ''}
              type="button"
              key={filter.id}
              onClick={() => setActiveHistoryFilter(filter.id)}
            >
              {filter.label}
              <span>{filter.count}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="review-history-list">
        {events.length ? (
          <>
            {events.map((event) => (
              <article className={`history-event ${event.kind} ${event.tone}`} key={event.id}>
                <span className="history-event-marker" aria-hidden="true" />
                <div className="history-event-body">
                  <div className="history-event-topline">
                    <span>{event.type}</span>
                    <time dateTime={event.timestamp}>{formatDateTime(event.timestamp)}</time>
                  </div>
                  <strong>{event.title}</strong>
                  <p>{event.description}</p>
                  {event.meta.length ? (
                    <div className="history-event-meta">
                      {event.meta.map((item) => (
                        <span key={item}>{item}</span>
                      ))}
                    </div>
                  ) : null}
                </div>
              </article>
            ))}
            {hiddenHistoryCount ? (
              <button className="review-history-toggle" type="button" onClick={() => setShowExpandedHistory(true)}>
                Show {hiddenHistoryCount} More Recent Event{hiddenHistoryCount === 1 ? '' : 's'}
              </button>
            ) : showExpandedHistory && compactHistory ? (
              <button className="review-history-toggle" type="button" onClick={() => setShowExpandedHistory(false)}>
                Show Fewer Events
              </button>
            ) : null}
          </>
        ) : (
          <p className="maintainer-empty">
            {activeHistoryFilter === 'attention'
              ? 'No recent events need review.'
              : 'No review history yet. Run search, review a URL, or check a source to start the audit trail.'}
          </p>
        )}
      </div>
    </section>
  );
}

function buildReviewHistoryEvents(history) {
  const searchRuns = (history.searchRuns ?? []).map((run) => ({
    id: `search-${run.id}`,
    kind: 'history-event-search',
    category: 'search',
    tone: run.status === 'completed' && !Number(run.errorCount || 0) ? 'neutral' : 'attention',
    needsAttention: run.status !== 'completed' || Number(run.errorCount || 0) > 0,
    type: 'Search Run',
    title: `${formatDisplayLabel(run.provider)} ${run.dryRun ? 'Dry Run' : 'Search'}`,
    description: `${run.searchedPrograms} program${run.searchedPrograms === 1 ? '' : 's'}, ${run.searchedQueries} quer${run.searchedQueries === 1 ? 'y' : 'ies'}, ${run.keptCandidates} kept, ${run.ignoredResults} ignored.`,
    meta: [
      formatDisplayLabel(run.status),
      run.force ? 'Forced' : '',
      run.programNames?.length ? run.programNames.join(', ') : '',
    ].filter(Boolean),
    timestamp: run.createdAt,
  }));

  const reviewedUrls = (history.reviewedUrls ?? []).map((candidate) => ({
    id: `url-${candidate.id}`,
    kind: candidate.status === 'accepted' ? 'history-event-accepted' : 'history-event-review',
    category: 'url',
    tone: candidate.status === 'accepted' ? 'success' : 'neutral',
    needsAttention: false,
    type: 'URL Decision',
    title: candidate.programName || candidate.programId || 'Discovered URL',
    description: candidate.reviewNote || candidate.reason || 'Reviewed discovered URL candidate.',
    meta: [formatDisplayLabel(candidate.status), getDisplayHost(candidate.candidateUrl)].filter(Boolean),
    timestamp: candidate.reviewedAt || candidate.updatedAt,
  }));

  const sourceChecks = (history.sourceChecks ?? []).map((check) => ({
    id: `check-${check.id}`,
    kind: check.newAlertCandidate || check.changed ? 'history-event-source-active' : 'history-event-source',
    category: 'source',
    tone: getSourceCheckNeedsAttention(check) ? 'attention' : 'neutral',
    needsAttention: getSourceCheckNeedsAttention(check),
    type: 'Source Check',
    title: check.programName || check.programId || 'Program source',
    description: check.note ? summarizeSentence(check.note, 150) : check.reviewDecision || 'Source checked.',
    meta: [
      formatDisplayLabel(check.result),
      check.reviewDecision,
      check.changed ? 'Changed' : 'No Material Change',
    ].filter(Boolean),
    timestamp: check.createdAt,
  }));

  const alertDeliveries = (history.alertDeliveries ?? []).map((delivery) => ({
    id: `delivery-${delivery.id}`,
    kind: delivery.status === 'sent' ? 'history-event-delivery-sent' : 'history-event-delivery',
    category: 'alert',
    tone: delivery.status === 'sent' ? 'success' : 'attention',
    needsAttention: !['sent', 'queued', 'already_sent', 'ready'].includes(String(delivery.status || '').toLowerCase()),
    type: 'Alert Attempt',
    title: delivery.programName || delivery.programId || 'Tracked program',
    description: delivery.errorMessage || `${formatDisplayLabel(delivery.channel)} alert to ${delivery.destination || 'masked destination'}.`,
    meta: [formatDisplayLabel(delivery.status), delivery.destination].filter(Boolean),
    timestamp: delivery.sentAt || delivery.createdAt,
  }));

  return [...searchRuns, ...reviewedUrls, ...sourceChecks, ...alertDeliveries].sort(
    (first, second) => getTimestamp(second.timestamp) - getTimestamp(first.timestamp),
  );
}

function filterReviewHistoryEvents(events, filter) {
  switch (filter) {
    case 'attention':
      return events.filter((event) => event.needsAttention);
    case 'source':
    case 'alert':
      return events.filter((event) => event.category === filter);
    default:
      return events;
  }
}

function getSourceCheckNeedsAttention(check) {
  const reviewDecision = String(check.reviewDecision || '').toLowerCase();
  const result = String(check.result || '').toLowerCase();
  const suggestedStatus = String(check.suggestedStatus || '').toLowerCase();

  return (
    Boolean(check.newAlertCandidate) ||
    Boolean(check.changed) ||
    reviewDecision.includes('manual') ||
    result.includes('needs') ||
    suggestedStatus.includes('review')
  );
}

function getTimestamp(value) {
  const parsed = value ? Date.parse(value) : Number.NaN;
  return Number.isNaN(parsed) ? 0 : parsed;
}

function summarizeSentence(value, maxLength) {
  if (!value || value.length <= maxLength) {
    return value || '';
  }

  return `${value.slice(0, maxLength).trim()}...`;
}

function DiscoverySearchSummary({ result }) {
  const programs = result.results ?? [];
  const keptCount = programs.reduce((total, program) => total + (program.candidates?.length ?? 0), 0);
  const ignoredCount = programs.reduce(
    (total, program) => total + (program.queries ?? []).reduce((queryTotal, query) => queryTotal + (query.ignored ?? 0), 0),
    0,
  );

  return (
    <section className="discovery-search-summary" aria-label="Discovery search result summary">
      <div className="discovery-summary-heading">
        <span>{result.provider}</span>
        <strong>{result.searchedQueries} Queries Reviewed</strong>
        <p>
          Found {result.foundResults} results, saved {result.savedCandidates ?? 0}, updated{' '}
          {result.updatedCandidates ?? 0}.
        </p>
      </div>
      <div className="discovery-summary-metrics">
        <MaintainerMetric label="Kept" value={keptCount} />
        <MaintainerMetric label="Ignored" value={ignoredCount} />
        <MaintainerMetric label="Errors" value={result.errorCount ?? 0} />
      </div>
      {programs.length ? (
        <div className="discovery-program-audit-list">
          {programs.map((program) => (
            <article className="discovery-program-audit" key={program.programId}>
              <div className="discovery-program-heading">
                <div>
                  <span>{program.programId}</span>
                  <h3>{program.programName}</h3>
                </div>
                <strong>{program.candidates?.length ?? 0} Kept</strong>
              </div>
              {program.candidates?.length ? (
                <ul className="discovery-kept-list" aria-label={`${program.programName} kept candidates`}>
                  {program.candidates.map((candidate) => (
                    <li key={`${program.programId}-${candidate.url}`}>
                      <div>
                        <a href={candidate.url} target="_blank" rel="noreferrer">
                          {candidate.title || candidate.url}
                        </a>
                        <span>{formatDisplayLabel(candidate.confidence)}</span>
                      </div>
                      <p>{candidate.reason || 'Needs maintainer review.'}</p>
                      {candidate.matchType || candidate.signals?.length ? (
                        <em>{[candidate.matchType, ...(candidate.signals ?? [])].filter(Boolean).join(' / ')}</em>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
              <ul className="discovery-query-audit-list" aria-label={`${program.programName} query audit`}>
                {(program.queries ?? []).map((query) => (
                  <li key={`${program.programId}-${query.query}`}>
                    <div>
                      <strong>{query.query}</strong>
                      <span>
                        {query.kept ?? 0} kept / {query.ignored ?? 0} ignored
                      </span>
                    </div>
                    {query.error ? <p className="source-check-error">Error: {query.error}</p> : null}
                    {query.ignoredSamples?.length ? (
                      <ul className="discovery-ignored-list">
                        {query.ignoredSamples.map((sample) => (
                          <li key={`${query.query}-${sample.url || sample.title || sample.filter}`}>
                            <span>{formatDisplayLabel(sample.filter)}</span>
                            <p>{sample.reason}</p>
                            {sample.title ? <em>{sample.title}</em> : null}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      ) : (
        <p>No programs were searched.</p>
      )}
    </section>
  );
}

function SourceRunSummary({ result }) {
  const checks = result.checks ?? [];

  return (
    <section className="source-run-summary" aria-label="Source dry run summary">
      <div className="source-run-metrics" aria-label="Source dry run metrics">
        <MaintainerMetric label="Checked" value={result.checked ?? checks.length} />
        <MaintainerMetric label="Manual Review" value={result.manualReview ?? '-'} />
        <MaintainerMetric label="Alert Candidates" value={result.alertCandidates ?? '-'} />
        <MaintainerMetric label="Writes Skipped" value={result.writesSkipped ? 'Yes' : 'No'} />
      </div>
      <div className="source-check-list">
        {checks.length ? (
          checks.map((check) => (
            <article className={`source-check-card source-state-${getSourceStateTone(check.sourceState)}`} key={check.programId}>
              <div className="source-check-card-heading">
                <div>
                  <span>{check.programId}</span>
                  <h3>{check.name || check.programId}</h3>
                </div>
                <strong>{check.sourceState || formatDisplayLabel(check.status || check.reviewDecision)}</strong>
              </div>
              <p>{check.sourceAction || 'Review the official source before deciding whether to update this record.'}</p>
              <dl>
                <div>
                  <dt>Result</dt>
                  <dd>{check.result || '-'}</dd>
                </div>
                <div>
                  <dt>Decision</dt>
                  <dd>{check.reviewDecision || '-'}</dd>
                </div>
                <div>
                  <dt>Status</dt>
                  <dd>{formatDisplayLabel(check.status || '-')}</dd>
                </div>
                <div>
                  <dt>Next Check</dt>
                  <dd>{formatDateTime(check.nextCheckAt)}</dd>
                </div>
              </dl>
              {check.detectedSignal ? <em>Signal: {check.detectedSignal}</em> : null}
              {check.error ? <em className="source-check-error">Error: {check.error}</em> : null}
              {check.url ? (
                <a href={check.url} target="_blank" rel="noreferrer">
                  Open Official Source
                </a>
              ) : null}
            </article>
          ))
        ) : (
          <p className="maintainer-empty">No source checks returned.</p>
        )}
      </div>
    </section>
  );
}

async function fetchMaintainerJson({ workerBaseUrl, adminToken, path, method = 'GET', body }) {
  if (!workerBaseUrl) {
    throw new Error('Set VITE_WATCH_ENDPOINT before using the maintainer console.');
  }

  if (!adminToken.trim()) {
    throw new Error('Paste the Worker admin token for this session.');
  }

  const headers = {
    Authorization: `Bearer ${adminToken.trim()}`,
  };

  if (body) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(`${workerBaseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(payload.error || `Worker returned HTTP ${response.status}.`);
  }

  return payload;
}

function parseProgramIds(value) {
  return String(value ?? '')
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function getSourceStateTone(sourceState) {
  const normalized = String(sourceState ?? '').toLowerCase();

  if (normalized.includes('open') && !normalized.includes('old')) {
    return 'open';
  }

  if (normalized.includes('closed') || normalized.includes('old') || normalized.includes('monitor')) {
    return 'monitor';
  }

  if (normalized.includes('exact') || normalized.includes('deadline') || normalized.includes('warmup')) {
    return 'watch';
  }

  if (normalized.includes('error') || normalized.includes('review')) {
    return 'review';
  }

  return 'neutral';
}

function formatDateTime(value) {
  if (!value) {
    return '-';
  }

  // SQLite datetime('now') is UTC even though the string has no suffix.
  const date = new Date(typeof value === 'string' && /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d(?:\.\d+)?$/.test(value)
    ? value.replace(' ', 'T') + 'Z' : value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  });
}

function getWorkerBaseUrl(endpoint) {
  const value = String(endpoint ?? '').trim().replace(/\/+$/, '');

  if (!value) {
    return '';
  }

  return value.endsWith('/watch') ? value.slice(0, -6) : value;
}

function stripHtml(value) {
  return cleanText(String(value ?? '').replace(/<[^>]+>/g, ' ')).slice(0, 320);
}

function VerificationQueuePanel({ queueItems, onSelect }) {
  const queuePreview = queueItems.slice(0, 6);

  return (
    <section className="verification-queue-panel" id="verification" aria-label="Source review queue">
      <div className="queue-heading">
        <div className="panel-heading">
          <span>Source Review</span>
          <h2>What to Confirm Before Real Alerts</h2>
        </div>
        <p>
          Prioritized by underclassmen fit, recommendation value, source coverage, and missing official-cycle
          details. These are the records to check before sending public notifications.
        </p>
      </div>
      <div className="verification-queue-list" role="list">
        {queuePreview.map(({ opportunity, priority, readiness }) => (
          <article className="verification-queue-item" key={opportunity.id} role="listitem">
            <div>
              <span className={`queue-priority queue-${priority.label.toLowerCase().replaceAll(' ', '-')}`}>
                {priority.label}
              </span>
              <h3>{opportunity.name}</h3>
              <p>{opportunity.organization}</p>
            </div>
            <dl>
              <div>
                <dt>Blockers</dt>
                <dd>{readiness.missing.length ? readiness.missing.join(', ') : 'Ready for Monitoring'}</dd>
              </div>
              <div>
                <dt>Reason</dt>
                <dd>{priority.reason}</dd>
              </div>
            </dl>
            <button type="button" onClick={() => onSelect(opportunity.id)}>
              Review record
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}

function AlertSetupPanel({
  focusSync,
  emailStatus, checkingEmail, onRetry,
  alertPrefs,
  setAlertPrefs,
  onFocusChange,
  matchCount,
  alertMatches,
  savedOpportunities,
  watchIntentOpportunities,
  alertStrategy,
  betaAlertSetup,
  onBetaAlertSetupSave,
  waitlistIntent,
  alertEndpoint,
  watchEndpoint,
  accessCode,
}) {
  const getPreferenceCardClassName = (value) =>
    `alert-preference-card${isPreferenceUnset(value) ? ' is-missing' : ' is-complete'}`;

  const updatePref = (key, value) => {
    onFocusChange();
    setAlertPrefs((currentPrefs) => ({
      ...currentPrefs,
      [key]: value,
    }));
  };

  return (
    <section className="alert-setup-panel">
      <section className="focus-section focus-required-section" aria-label="Required focus setup">
        <div className="focus-section-heading">
          <div>
            <span>Step 1</span>
            <h2>Tell ApplyFirst What To Match</h2>
          </div>
        </div>
        {waitlistIntent ? (
          <p className="preference-source-note signup-prefill" role="status">
            We filled in available details from your waitlist signup. Review them before activating alerts.
          </p>
        ) : null}
        <div className="alert-preference-layout">
          <article className={getPreferenceCardClassName(alertPrefs.classYear)}>
            <div className="preference-card-heading">
              <span>Class Year <span className="preference-required-mark" aria-label="required field">*</span></span>
            </div>
            <FilterSelect
              label="Class Year"
              value={alertPrefs.classYear}
              onChange={(value) => updatePref('classYear', value)}
              options={filterOptions.classYears}
              placeholder="Choose Class Year"
              includeAll={false}
            />
          </article>
          <article className={getPreferenceCardClassName(alertPrefs.roleTrack)}>
            <div className="preference-card-heading">
              <span>Role Interest <span className="preference-required-mark" aria-label="required field">*</span></span>
            </div>
            <FilterSelect
              label="Role Interest"
              value={alertPrefs.roleTrack}
              onChange={(value) => updatePref('roleTrack', value)}
              options={filterOptions.roleTracks}
              placeholder="Choose Role Interest"
              includeAll={false}
            />
          </article>
          <article className={getPreferenceCardClassName(alertPrefs.sendTiming)}>
            <div className="preference-card-heading">
              <span>Alert Timing <span className="preference-required-mark" aria-label="required field">*</span></span>
            </div>
            <FilterSelect
              label="Timing Preference"
              value={alertPrefs.sendTiming}
              onChange={(value) => updatePref('sendTiming', value)}
              options={Object.keys(sendTimingLabels)}
              labels={sendTimingLabels}
              placeholder="Choose Timing"
              includeAll={false}
            />
          </article>
        </div>
      </section>
      <BetaAlertSystem focusSync={focusSync}
        emailStatus={emailStatus}
        checkingEmail={checkingEmail}
        onRetry={onRetry}
        alertPrefs={alertPrefs}
        alertStrategy={alertStrategy}
        matches={alertMatches}
        savedOpportunities={savedOpportunities}
        watchIntentOpportunities={watchIntentOpportunities}
        betaAlertSetup={betaAlertSetup}
        onSave={onBetaAlertSetupSave}
        waitlistIntent={waitlistIntent}
        captureEndpoint={alertEndpoint}
        watchEndpoint={watchEndpoint}
        accessCode={accessCode}
      />
    </section>
  );
}

function BetaAlertSystem({
  focusSync,
  welcome,
  emailStatus, checkingEmail, onRetry,
  alertPrefs,
  alertStrategy,
  matches,
  savedOpportunities,
  watchIntentOpportunities = [],
  betaAlertSetup,
  onSave,
  waitlistIntent,
  captureEndpoint = '',
  watchEndpoint = '',
  accessCode = '',
}) {
  const textAlertsAvailable = textAlertsEnabled;
  const [firstName, setFirstName] = useState(waitlistIntent?.firstName ?? betaAlertSetup?.firstName ?? '');
  const [lastName, setLastName] = useState(waitlistIntent?.lastName ?? betaAlertSetup?.lastName ?? '');
  const [email, setEmail] = useState(waitlistIntent?.email ?? betaAlertSetup?.email ?? '');
  const [phoneNumber, setPhoneNumber] = useState(betaAlertSetup?.phoneNumber ?? '');
  const [contactMethod, setContactMethod] = useState(betaAlertSetup?.contactMethod ?? 'email');
  const [submitState, setSubmitState] = useState('idle');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const effectiveContactMethod = textAlertsAvailable ? contactMethod : 'email';

  useEffect(() => {
    if (!waitlistIntent) return;
    setFirstName(current => current || waitlistIntent.firstName || '');
    setLastName(current => current || waitlistIntent.lastName || '');
    setEmail(current => current || waitlistIntent.email || '');
  }, [waitlistIntent]);

  const requiredFields = [
    { label: welcome ? 'class year' : 'Class Year', value: alertPrefs.classYear },
    { label: welcome ? 'career interest' : 'Role Interest', value: alertPrefs.roleTrack },
    { label: welcome ? 'alert timing' : 'Alert Timing', value: alertPrefs.sendTiming },
  ];
  const missingSetupFields = requiredFields
    .filter((field) => isPreferenceUnset(field.value))
    .map((field) => field.label);
  const hasIncompleteSetup = missingSetupFields.length > 0;
  const hasPreviewFocus = ![alertPrefs.classYear, alertPrefs.roleTrack].some(isPreferenceUnset);
  const hasEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const hasName = Boolean(firstName.trim() && lastName.trim());
  const hasPhone = Boolean(phoneNumber.trim());
  const hasContact = effectiveContactMethod === 'phone' ? hasPhone : hasEmail;
  const missingSetupSummary =
    missingSetupFields.length > 1
      ? `${missingSetupFields.slice(0, -1).join(', ')} and ${missingSetupFields.at(-1)}`
      : missingSetupFields[0];
  const alertReadyMatches = matches.filter(item => emailStatus
    ? emailStatus.readyIds.includes(item.id) : getMonitoringReadiness(item).alertable);
  const coveredMatches = uniqueOpportunitiesById(matches);
  const coveredPreview = [...coveredMatches]
    .map(program => ({ ...program, ready: alertReadyMatches.includes(program) }))
    .sort((a, b) => Number(b.ready) - Number(a.ready))
    .slice(0, 3);
  const watchedPrograms = uniqueOpportunitiesById(watchIntentOpportunities);
  const matchingNeedsSourceCheck = Math.max(coveredMatches.length - alertReadyMatches.length, 0);
  const currentWatchSetup = {
    classYear: alertPrefs.classYear,
    roleTrack: alertPrefs.roleTrack,
    priority: alertPrefs.priority || 'all',
    sendTiming: alertPrefs.sendTiming,
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    email: email.trim(),
    phoneNumber: phoneNumber.trim(),
    contactMethod,
    watchedProgramIds: watchedPrograms.map((item) => item.id),
  };
  const hasUnsavedWatchSetupChanges =
    Boolean(betaAlertSetup) && !watchSetupMatches(betaAlertSetup, currentWatchSetup);
  const isSavedWatchSetupCurrent = Boolean(emailStatus?.active && betaAlertSetup) &&
    emailStatus.sendTiming === alertPrefs.sendTiming && !hasUnsavedWatchSetupChanges;
  const savedSetupHasIdentity = Boolean(betaAlertSetup?.firstName && betaAlertSetup?.lastName);
  const shouldCollectIdentity = !isSavedWatchSetupCurrent || savedSetupHasIdentity;
  const [requireChallenge, setRequireChallenge] = useState(false);
  const confirmedLink = Boolean(welcome && !requireChallenge && effectiveContactMethod === 'email' &&
    canUseConfirmedLink(accessCode, waitlistIntent, email));
  const needsTurnstile = Boolean(!confirmedLink && captureEndpoint && email.trim() && !turnstileToken);
  const conflictMessage = 'Your email settings weren’t changed. Review the latest settings before submitting again.';
  const setupActionMessage = submitState === 'conflict' || !focusSync.revision && watchEndpoint
    ? conflictMessage
    : !watchEndpoint ? 'Email activation is unavailable in this preview.'
    : checkingEmail ? 'Checking your email settings…'
    : hasIncompleteSetup
    ? `Choose ${missingSetupSummary} first.`
      : !hasName
        ? 'Add your first and last name.'
      : !hasContact
      ? effectiveContactMethod === 'phone'
        ? 'Add a phone number to receive text alerts.'
        : 'Enter a valid email address.'
      : needsTurnstile
        ? 'Complete the verification before starting alerts.'
      : '';
  const setupButtonLabel =
    submitState === 'submitting'
      ? 'Saving...'
      : isSavedWatchSetupCurrent
        ? 'Email alerts on'
        : emailStatus?.active
          ? 'Update email alerts'
          : 'Activate email alerts';
  const setupButtonClassName = isSavedWatchSetupCurrent
    ? 'is-saved'
    : betaAlertSetup && hasUnsavedWatchSetupChanges
      ? 'is-dirty'
      : '';
  const setupButtonDisabled = !focusSync.revision ||
    !watchEndpoint || checkingEmail || hasIncompleteSetup || !hasName || !hasContact || needsTurnstile || submitState === 'submitting' || isSavedWatchSetupCurrent;
  const shouldShowSetupStatus = setupButtonDisabled && !isSavedWatchSetupCurrent;

  const createSetupPayload = (captureStatus) => ({
    classYear: alertPrefs.classYear,
    roleTrack: alertPrefs.roleTrack,
    priority: alertPrefs.priority || 'all',
    sendTiming: alertPrefs.sendTiming,
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    email: email.trim(),
    phoneNumber: phoneNumber.trim(),
    contactMethod: effectiveContactMethod,
    matchCount: matches.length,
    alertReadyCount: alertReadyMatches.length,
    savedCount: savedOpportunities.length,
    needsSourceCheck: matchingNeedsSourceCheck,
    matchingProgramIds: matches.map((item) => item.id),
    alertReadyProgramIds: alertReadyMatches.map((item) => item.id),
    savedProgramIds: savedOpportunities.map((item) => item.id),
    watchedProgramIds: watchedPrograms.map((item) => item.id),
    watchedPrograms: watchedPrograms.map((item) => ({
      id: item.id,
      name: item.name,
      organization: item.organization,
      url: item.previousUrl || item.url,
      readiness: getMonitoringReadiness(item).status,
      reason: 'Selected for alerts',
    })),
    captureStatus,
  });

  const saveSetup = async () => {
    const hasRemoteEndpoint = Boolean((captureEndpoint && email.trim()) || watchEndpoint);
    const payload = createSetupPayload(hasRemoteEndpoint ? 'Submitting' : 'Saved Locally');
    const prioritySummary =
      payload.priority === 'all' ? 'All Recommendations' : priorityLabels[payload.priority] ?? payload.priority;
    const preferenceSummary = `${payload.classYear} / ${payload.roleTrack} / ${prioritySummary} / ${sendTimingLabels[payload.sendTiming] ?? payload.sendTiming}`;
    const watchedProgramNames = payload.watchedPrograms.map((program) => program.name).filter(Boolean);
    const notificationConsentText =
      'I agree to receive ApplyFirst recommendations based on My Focus and alerts for programs I explicitly watch, including those outside my interests. I can unsubscribe at any time.';

    if (hasRemoteEndpoint) {
      if (needsTurnstile) {
        setSubmitState('verificationRequired');
        return;
      }

      setSubmitState('submitting');
      welcome?.trackSetup(welcome.flow, 'setup_attempted');
      try {
        let watchSaved = false;
        let savedRevision;
        let captureHandled = false;
        if (watchEndpoint) {
          const activation = await postJson(watchEndpoint, {
            accessCode,
            alertRevision: focusSync.revision,
            sessionId: focusSync.sessionId,
            setupFlow: welcome?.flow,
            workspaceRevision: focusSync.workspaceRevision,
            firstName: payload.firstName, lastName: payload.lastName,
            ...(confirmedLink ? { confirmedLink } : { turnstileToken }),
            source: 'applyfirst-watch-request',
            email: payload.email,
            classYear: payload.classYear,
            roleTrack: payload.roleTrack,
            priority: payload.priority,
            sendTiming: payload.sendTiming,
            phoneNumber: payload.phoneNumber,
            contactMethod: payload.contactMethod,
            preferenceSummary,
            notificationMode: 'Beta Watch Request',
            notificationConsentAt: new Date().toISOString(),
            notificationConsentText,
            matchCount: payload.matchCount,
            alertReadyCount: payload.alertReadyCount,
            savedCount: payload.savedCount,
            needsSourceCheck: payload.needsSourceCheck,
            matchingProgramIds: payload.matchingProgramIds,
            alertReadyProgramIds: payload.alertReadyProgramIds,
            savedProgramIds: payload.savedProgramIds,
            watchedProgramIds: payload.watchedProgramIds,
            watchedPrograms: payload.watchedPrograms,
            requestedAt: new Date().toISOString(),
          });
          if (activation?.status !== 'active' || !activation.workspaceLinked) throw new Error('Email activation was not confirmed.');
          watchSaved = true;
          savedRevision = activation.alertRevision;
          captureHandled = activation.captureHandled === true;
        }

        if (!captureHandled && !confirmedLink && captureEndpoint && payload.email) {
          try {
            await postJson(captureEndpoint, {
              source: 'applyfirst-beta-email-alert',
              firstName: payload.firstName,
              lastName: payload.lastName,
              email: payload.email,
              classYear: payload.classYear,
              interest: payload.roleTrack,
              school: '',
              note: `Beta email alert setup. Focus matches: ${payload.matchCount}. Alert-ready: ${payload.alertReadyCount}. Priority Watches: ${watchedProgramNames.join(', ') || 'None'}.`,
              preferenceSummary,
              notificationMode: 'Beta Email Alerts',
              emailConsentAt: new Date().toISOString(),
              emailConsentText: notificationConsentText,
              savedAt: new Date().toISOString(),
              turnstileToken,
            });
          } catch (error) {
            if (!watchSaved) throw error;
            logClientIssue('watch_setup_capture', error, { accessCode, view: 'focus' });
          }
        }

        setTurnstileResetKey((current) => current + 1);
        onSave({ ...createSetupPayload('Email setup submitted'), activated: watchSaved, alertRevision: savedRevision });
        setSubmitState('submitted');
        return;
      } catch (error) {
        welcome?.trackSetup(welcome.flow, error.status === 409 ? 'setup_conflict' : 'setup_failed');
        setTurnstileResetKey((current) => current + 1);
        if (error.status === 409) {
          setSubmitState('conflict');
          focusSync.onConflict();
          return;
        }
        logClientIssue('watch_setup_save', error, { accessCode, view: 'focus' });
        if (confirmedLink) {
          setRequireChallenge(true);
          onRetry?.();
        }
        setSubmitState('submissionError');
        return;
      }
    }

    onSave(payload);
    setSubmitState('savedLocal');
  };

  if (welcome) {
    return (
      <WelcomeSetup {...welcome} mark={<ApplyFirstMark />} prefs={alertPrefs} options={filterOptions}
        timingLabels={sendTimingLabels} signup={waitlistIntent}
        firstName={firstName} lastName={lastName} email={email}
        setFirstName={setFirstName} setLastName={setLastName} setEmail={setEmail}
        disabled={setupButtonDisabled || !emailStatus} busy={submitState === 'submitting'}
        failed={submitState === 'submissionError'} onActivate={saveSetup}
        message={needsTurnstile && !hasIncompleteSetup && hasName && hasContact ? '' : setupActionMessage}
        onRetry={!checkingEmail && !emailStatus ? onRetry : null}>
        {!confirmedLink && captureEndpoint && hasEmail && (
          <TurnstileVerification action="waitlist" onTokenChange={setTurnstileToken} resetKey={turnstileResetKey} />
        )}
      </WelcomeSetup>
    );
  }

  return (
    <section className="beta-alert-system" id="watch-plan" aria-label="Opening alert setup">
      <div className="watch-plan-header">
        <div className="beta-alert-copy">
          <span>Step 2</span>
          <h3>Set up email alerts</h3>
          <p>
            {hasPreviewFocus
              ? 'Your timing applies to both Watch alerts and My Focus. Recommendations may arrive in a digest.'
              : 'Finish your focus fields first, then add contact info.'}
          </p>
        </div>
        {shouldShowSetupStatus ? (
          <div className="setup-status-pill needs-action" aria-label="Alert setup status">
            <strong>Still Needed</strong>
            <span>{setupActionMessage}</span>
          </div>
        ) : null}
      </div>

      <div className="beta-alert-actions">
        {shouldCollectIdentity ? (
          <div className="beta-alert-identity-fields">
            <label>
              <span>First Name *</span>
              <input
                autoComplete="given-name"
                value={firstName}
                onChange={(event) => setFirstName(event.target.value)}
                maxLength={80}
              />
            </label>
            <label>
              <span>Last Name *</span>
              <input
                autoComplete="family-name"
                value={lastName}
                onChange={(event) => setLastName(event.target.value)}
                maxLength={80}
              />
            </label>
          </div>
        ) : null}
        <div className="contact-method-control" role="group" aria-label="Alert delivery method">
          <button
            className={contactMethod === 'email' ? 'active' : ''}
            type="button"
            onClick={() => setContactMethod('email')}
          >
            Email
          </button>
          <button
            className={effectiveContactMethod === 'phone' ? 'active' : 'unavailable'}
            type="button"
            onClick={() => {
              if (textAlertsAvailable) {
                setContactMethod('phone');
              }
            }}
            disabled={!textAlertsAvailable}
            aria-disabled={!textAlertsAvailable}
            title="Text alerts are not available for this beta yet."
          >
            Text <span>Soon</span>
          </button>
        </div>
        {effectiveContactMethod === 'phone' ? (
          <label>
            <span>Phone For Text Alerts</span>
            <input
              type="tel"
              value={phoneNumber}
              onChange={(event) => setPhoneNumber(event.target.value)}
              placeholder="+1 555 123 4567"
            />
          </label>
        ) : (
          <label>
            <span>Alert email address</span>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
            />
          </label>
        )}
        <p className="beta-alert-consent">
          By activating email, you agree to My Focus recommendations and alerts for programs you watch, including those outside your interests. Unsubscribe anytime.
        </p>
        {captureEndpoint && email.trim() && !isSavedWatchSetupCurrent ? (
          <TurnstileVerification action="waitlist" onTokenChange={setTurnstileToken} resetKey={turnstileResetKey} />
        ) : null}
        <button
          className={setupButtonClassName}
          type="button"
          onClick={saveSetup}
          disabled={setupButtonDisabled}
          title={shouldShowSetupStatus ? setupActionMessage : undefined}
        >
          {setupButtonLabel}
        </button>
        {submitState === 'submissionError' ? (
          <p className="form-helper form-error">Alerts were not activated. Try again.</p>
        ) : submitState === 'conflict' && !shouldShowSetupStatus ? (
          <p className="form-helper" role="alert">{conflictMessage}</p>
        ) : null}
      </div>

      <WatchSetupReceipt emailStatus={emailStatus} checking={checkingEmail}
        dirty={hasUnsavedWatchSetupChanges} onRetry={watchEndpoint ? onRetry : null} />

      <section className="alert-preview-panel" aria-label="Alert coverage preview">
        <aside className="alert-preview-sidebar">
          <span>Step 3</span>
          <strong>Preview Your Coverage</strong>
          <p>Watch alerts follow your selections. Unwatched programs can still appear in My Focus if they match your preferences.</p>
          <dl className="alert-preview-stats" aria-label="Alert coverage summary">
            <div>
              <dt>Matches</dt>
              <dd>{hasPreviewFocus ? coveredMatches.length : 'Pending'}</dd>
            </div>
            <div>
              <dt>Source-Ready</dt>
              <dd>{hasPreviewFocus ? alertReadyMatches.length : 'Pending'}</dd>
            </div>
            <div>
              <dt>Watching</dt>
              <dd>{watchedPrograms.length}</dd>
            </div>
          </dl>
        </aside>
        <div className="alert-preview-main">
          <BetaAlertFeed
            coveredPrograms={coveredPreview}
            coveredProgramCount={coveredMatches.length}
            watchedPrograms={watchedPrograms}
            hasPreviewFocus={hasPreviewFocus}
          />
        </div>
      </section>
    </section>
  );
}

function WatchSetupReceipt({ emailStatus, checking, dirty, onRetry }) {
  return (
    <section className="watch-setup-receipt" data-active={Boolean(emailStatus?.active && !checking)} aria-label="Email delivery status" role="status">
      <div>
        <strong>{checking ? 'Checking email settings…' : !emailStatus ? 'Email status unverified'
          : emailStatus.active ? 'Email alerts on' : 'Email alerts off'}</strong>
        {!checking && emailStatus?.active && <p>
          Your current settings cover {timingDescription(emailStatus.sendTiming)}.
          {dirty ? ' Save your changes to update delivery.' : ' Emails depend on verification, eligibility and frequency limits.'}
        </p>}
        {!checking && emailStatus && !emailStatus.active && <p>Saving or watching a program does not activate email.</p>}
        {!checking && !emailStatus && onRetry && <button type="button" onClick={onRetry}>Check again</button>}
      </div>
    </section>
  );
}

function watchSetupMatches(savedSetup, currentSetup) {
  const normalizedSaved = normalizeWatchSetupForComparison(savedSetup);
  const normalizedCurrent = normalizeWatchSetupForComparison(currentSetup);

  if (!normalizedSaved.firstName && !normalizedSaved.lastName) {
    normalizedCurrent.firstName = '';
    normalizedCurrent.lastName = '';
  }

  return JSON.stringify(normalizedSaved) === JSON.stringify(normalizedCurrent);
}

function normalizeWatchSetupForComparison(setup = {}) {
  const contactMethod = setup.contactMethod || 'email';

  return {
    classYear: setup.classYear || '',
    roleTrack: setup.roleTrack || '',
    priority: setup.priority || 'all',
    sendTiming: setup.sendTiming || '',
    firstName: String(setup.firstName ?? '').trim(),
    lastName: String(setup.lastName ?? '').trim(),
    contactMethod,
    contact:
      contactMethod === 'phone'
        ? String(setup.phoneNumber ?? '').trim()
        : String(setup.email ?? '').trim().toLowerCase(),
  };
}

function BetaAlertFeed({ coveredPrograms, coveredProgramCount, watchedPrograms, hasPreviewFocus }) {
  const [showAllWatches, setShowAllWatches] = useState(false);
  const coveredItems = coveredPrograms.slice(0, 3).map((program) => {
    return {
      id: program.id,
      name: program.name,
      organization: program.organization,
      status: program.ready ? 'Source-ready' : 'Monitoring only',
      timing: program.openDate,
    };
  });
  const priorityItems = (showAllWatches ? watchedPrograms : watchedPrograms.slice(0, 3)).map((program) => ({
    id: program.id,
    name: program.name,
    organization: program.organization,
    status: program.notice.label,
    timing: program.openDate,
  }));

  return (
    <section className="beta-alert-feed" aria-label="Programs covered by alerts">
      <div className="alert-program-table">
        <div className="alert-program-table-heading">
          <span>Alert Coverage</span>
        </div>
        <div className="alert-program-groups">
          <section className="alert-program-section selected" aria-label="Programs covered by My Focus">
            <div className="alert-program-section-heading">
              <span>Covered By My Focus</span>
              <strong>{hasPreviewFocus ? `${coveredProgramCount} ${coveredProgramCount === 1 ? 'Match' : 'Matches'}` : 'Set Focus First'}</strong>
            </div>
            {coveredItems.length ? (
              <div className="alert-program-list" role="list">
                {coveredItems.map((item) => (
                  <article className="alert-program-row selected" key={item.id} role="listitem">
                    <div>
                      <strong>{item.name}</strong>
                      <em>{item.organization}</em>
                    </div>
                    <small>{item.timing}</small>
                    <span className="alert-program-status">{item.status}</span>
                  </article>
                ))}
              </div>
            ) : (
              <p className="beta-alert-feed-empty">
                {hasPreviewFocus
                  ? 'No programs currently match these focus settings.'
                  : 'Set focus fields to preview matching programs.'}
              </p>
            )}
          </section>
          <section className="alert-program-section suggested" aria-label="Watching">
            <div className="alert-program-section-heading">
              <span>Watching</span>
              <strong>{priorityItems.length ? `${watchedPrograms.length} ${watchedPrograms.length === 1 ? 'Program' : 'Programs'}` : 'Optional'}</strong>
            </div>
            {priorityItems.length ? (
              <div className="alert-program-list" role="list">
                {priorityItems.map((item) => (
                  <article className="alert-program-row suggested" key={item.id} role="listitem">
                    <div>
                      <strong>{item.name}</strong>
                      <em>{item.organization}</em>
                    </div>
                    <small>{item.timing}</small>
                    <span className="alert-program-status">{item.status}</span>
                  </article>
                ))}
              </div>
            ) : (
              <p className="beta-alert-feed-empty">Choose Watch in Programs to follow updates separately from My Focus.</p>
            )}
            {watchedPrograms.length > 3 && (
              <button className="detail-feedback-link" type="button" aria-expanded={showAllWatches}
                onClick={() => setShowAllWatches(value => !value)}>
                {showAllWatches ? 'Show fewer' : 'Show all watched programs'}
              </button>
            )}
          </section>
        </div>
      </div>
    </section>
  );
}

function BetaOutcomeCheckIn({ outcome, onChange }) {
  const options = [
    { value: 'found_relevant_program', label: 'Found A Relevant Program' },
    { value: 'applied_earlier', label: 'Applied Earlier' },
    { value: 'not_yet', label: 'Not Yet' },
  ];

  return (
    <section className="beta-outcome-check-in" aria-label="ApplyFirst beta progress check-in">
      <div>
        <span>Beta Check-In</span>
        <h2>What Has ApplyFirst Helped You Do?</h2>
        <p>One answer helps us improve discovery and opening alerts.</p>
      </div>
      <div className="beta-outcome-options" role="group" aria-label="Choose your current ApplyFirst outcome">
        {options.map((option) => (
          <button
            className={outcome === option.value ? 'active' : ''}
            type="button"
            key={option.value}
            onClick={() => onChange(option.value)}
            aria-pressed={outcome === option.value}
          >
            {option.label}
          </button>
        ))}
      </div>
      {outcome ? <small>Saved. You can update this as your recruiting season changes.</small> : null}
    </section>
  );
}

function ContributeView({ contributions, opportunities, captureEndpoint = '', onSubmit }) {
  const [programDraft, setProgramDraft] = useState(() => createProgramSubmissionDraft());
  const [feedbackDraft, setFeedbackDraft] = useState(() => createFeedbackDraft(opportunities));
  const [programSubmitState, setProgramSubmitState] = useState('idle');
  const [feedbackSubmitState, setFeedbackSubmitState] = useState('idle');
  const [programTurnstileToken, setProgramTurnstileToken] = useState('');
  const [feedbackTurnstileToken, setFeedbackTurnstileToken] = useState('');
  const [programTurnstileResetKey, setProgramTurnstileResetKey] = useState(0);
  const [feedbackTurnstileResetKey, setFeedbackTurnstileResetKey] = useState(0);

  const updateProgramDraft = (field, value) => {
    setProgramDraft((currentDraft) => ({
      ...currentDraft,
      [field]: value,
    }));
  };

  const updateFeedbackDraft = (field, value) => {
    setFeedbackDraft((currentDraft) => ({
      ...currentDraft,
      [field]: value,
    }));
  };

  const submitProgram = async (event) => {
    event.preventDefault();
    if (captureEndpoint && !programTurnstileToken) {
      setProgramSubmitState('verificationRequired');
      return;
    }
    setProgramSubmitState('submitting');
    const result = await onSubmit('program', programDraft, { turnstileToken: programTurnstileToken });
    setProgramSubmitState(result);
    setProgramTurnstileResetKey((current) => current + 1);
    setProgramDraft(createProgramSubmissionDraft());
  };

  const submitFeedback = async (event) => {
    event.preventDefault();
    if (captureEndpoint && !feedbackTurnstileToken) {
      setFeedbackSubmitState('verificationRequired');
      return;
    }
    setFeedbackSubmitState('submitting');
    const result = await onSubmit('feedback', feedbackDraft, { turnstileToken: feedbackTurnstileToken });
    setFeedbackSubmitState(result);
    setFeedbackTurnstileResetKey((current) => current + 1);
    setFeedbackDraft(createFeedbackDraft(opportunities));
  };

  return (
    <section className="contribute-view" aria-label="ApplyFirst contribution center">
      <section className="contribute-hero">
        <div>
          <span>Suggest Updates</span>
          <h1 className="page-hero-title">Suggest a Program or Fix.</h1>
          <p>
            <span>Suggest missing programs, flag stale details, or request future alerts.</span>
            <span>Every submission is reviewed before library changes.</span>
          </p>
        </div>
      </section>

      <section className="contribute-grid">
        <form className="contribution-card contribution-form" onSubmit={submitProgram}>
          <div className="panel-heading">
            <span>Submit Program</span>
            <h2>Add an Opportunity to Track</h2>
          </div>
          <label>
            <span>Program Name <span className="preference-required-mark" aria-label="required field">*</span></span>
            <input
              value={programDraft.name}
              onChange={(event) => updateProgramDraft('name', event.target.value)}
              placeholder="Program, fellowship, scholarship, event..."
              required
            />
          </label>
          <label>
            <span>Official Link <span className="preference-required-mark" aria-label="required field">*</span></span>
            <input
              type="url"
              value={programDraft.url}
              onChange={(event) => updateProgramDraft('url', event.target.value)}
              placeholder="https://..."
              required
            />
          </label>
          <label>
            <span>Best Fit <span className="preference-required-mark" aria-label="required field">*</span></span>
            <select value={programDraft.track} onChange={(event) => updateProgramDraft('track', event.target.value)} required>
              <option value="">Choose Best Fit</option>
              <option>Software Engineering</option>
              <option>Product Management</option>
              <option>Design</option>
              <option>Quant / Finance</option>
              <option>Access & Prep</option>
              <option>Scholarship / Funding</option>
              <option>Not Sure Yet</option>
            </select>
          </label>
          <label>
            <span>Why Should ApplyFirst Watch It? <span className="preference-required-mark" aria-label="required field">*</span></span>
            <textarea
              value={programDraft.reason}
              onChange={(event) => updateProgramDraft('reason', event.target.value)}
              placeholder="Who is it useful for, when does it usually open, or why does it matter?"
              required
            />
          </label>
          {captureEndpoint ? (
            <TurnstileVerification
              action="contribution"
              onTokenChange={setProgramTurnstileToken}
              resetKey={programTurnstileResetKey}
            />
          ) : null}
          <button type="submit" disabled={programSubmitState === 'submitting' || (captureEndpoint && !programTurnstileToken)}>
            {programSubmitState === 'submitting' ? 'Saving...' : 'Save Submission'}
          </button>
          <SubmissionHelper state={programSubmitState} captureEndpoint={captureEndpoint} />
        </form>

        <form className="contribution-card contribution-form" onSubmit={submitFeedback}>
          <div className="panel-heading">
            <span>Report Update</span>
            <h2>Flag Stale or Confusing Info</h2>
          </div>
          <label>
            <span>Related Program</span>
            <select value={feedbackDraft.programId} onChange={(event) => updateFeedbackDraft('programId', event.target.value)}>
              <option value="">General Feedback</option>
              {opportunities.map((opportunity) => (
                <option key={opportunity.id} value={opportunity.id}>
                  {opportunity.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Issue Type <span className="preference-required-mark" aria-label="required field">*</span></span>
            <select value={feedbackDraft.issueType} onChange={(event) => updateFeedbackDraft('issueType', event.target.value)} required>
              <option value="">Choose Issue Type</option>
              {feedbackIssueTypes.map((issueType) => (
                <option key={issueType}>{issueType}</option>
              ))}
            </select>
          </label>
          <label>
            <span>What Should Be Fixed? <span className="preference-required-mark" aria-label="required field">*</span></span>
            <textarea
              value={feedbackDraft.note}
              onChange={(event) => updateFeedbackDraft('note', event.target.value)}
              placeholder="Share the source, correction, what felt unclear, or what you expected to happen."
              required
            />
          </label>
          {captureEndpoint ? (
            <TurnstileVerification
              action="contribution"
              onTokenChange={setFeedbackTurnstileToken}
              resetKey={feedbackTurnstileResetKey}
            />
          ) : null}
          <button type="submit" disabled={feedbackSubmitState === 'submitting' || (captureEndpoint && !feedbackTurnstileToken)}>
            {feedbackSubmitState === 'submitting' ? 'Saving...' : 'Save Feedback'}
          </button>
          <SubmissionHelper state={feedbackSubmitState} captureEndpoint={captureEndpoint} />
        </form>

      </section>
    </section>
  );
}

function createProgramSubmissionDraft() {
  return {
    name: '',
    url: '',
    track: '',
    reason: '',
  };
}

function SubmissionHelper({ state, captureEndpoint }) {
  if (state === 'submitted') {
    return <p className="form-helper">Submitted for Review.</p>;
  }

  if (state === 'localFallback') {
    return <p className="form-helper">Saved here for now. We may ask you to submit again later.</p>;
  }

  if (state === 'verificationRequired') {
    return <p className="form-helper form-error">Complete the verification before submitting.</p>;
  }

  if (!captureEndpoint) {
    return <p className="form-helper">Saved in this browser for now.</p>;
  }

  return null;
}

function createFeedbackDraft() {
  return {
    programId: '',
    issueType: '',
    note: '',
  };
}

function WaitlistPanel({
  context = 'setup',
  alertPrefs,
  alertStrategy,
  waitlistIntent,
  captureEndpoint = '',
  onSave,
  onReset,
  confirmationState = '',
}) {
  const [draft, setDraft] = useState(() => createWaitlistDraft(alertPrefs));
  const [submitState, setSubmitState] = useState('idle');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const isLandingContext = context === 'landing';
  const isSetupContext = !isLandingContext;
  const emailConsentText = isLandingContext
    ? 'By joining, you agree to receive ApplyFirst beta access and opportunity updates by email. Unsubscribe anytime.'
    : 'By saving, you agree to receive ApplyFirst beta access and opportunity updates by email. Unsubscribe anytime.';
  const confirmationPending = waitlistIntent?.captureStatus === 'Confirmation Email Sent';
  const confirmationComplete = isLandingContext && confirmationState === 'confirmed';
  const showSavedState = Boolean(waitlistIntent) || confirmationComplete;

  useEffect(() => {
    if (!waitlistIntent) {
      setDraft(createWaitlistDraft(alertPrefs));
    }
  }, [alertPrefs, waitlistIntent]);

  useEffect(() => {
    if (confirmationComplete && waitlistIntent && waitlistIntent.captureStatus !== 'Email Confirmed') {
      onSave({
        ...waitlistIntent,
        captureStatus: 'Email Confirmed',
      });
    }
  }, [confirmationComplete, onSave, waitlistIntent]);

  const preferenceSummary = [
    isPreferenceUnset(alertPrefs.classYear)
      ? 'Class Year Not Selected'
      : formatDisplayLabel(alertPrefs.classYear === 'all' ? 'All class years' : alertPrefs.classYear),
    isPreferenceUnset(alertPrefs.roleTrack)
      ? 'Role Interest Not Selected'
      : alertPrefs.roleTrack === 'all'
        ? 'All Role Tracks'
        : alertPrefs.roleTrack,
    isPreferenceUnset(alertPrefs.priority) || alertPrefs.priority === 'all'
      ? 'All Recommendations'
      : priorityLabels[alertPrefs.priority] ?? alertPrefs.priority,
    isPreferenceUnset(alertPrefs.sendTiming) ? 'Timing Not Selected' : sendTimingLabels[alertPrefs.sendTiming],
  ].join(' / ');
  const updateDraft = (field, value) => {
    setDraft((currentDraft) => ({
      ...currentDraft,
      [field]: value,
    }));
  };
  const updateReferralSource = (value) => {
    setDraft((currentDraft) => ({
      ...currentDraft,
      referralSource: value,
      referralDetail: '',
    }));
  };
  const saveDraft = async (event) => {
    event.preventDefault();
    const payload = {
      ...draft,
      preferenceSummary,
      notificationMode: alertStrategy.modeLabel,
      emailConsentAt: new Date().toISOString(),
      emailConsentText,
    };

    if (captureEndpoint) {
      if (!turnstileToken) {
        setSubmitState('verificationRequired');
        return;
      }

      setSubmitState('submitting');
      try {
        const response = await fetch(captureEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            source: isLandingContext ? 'applyfirst-waitlist' : 'applyfirst-contact-preference',
            ...payload,
            turnstileToken,
          }),
        });

        const result = await response.json().catch(() => ({}));
        if (!response.ok) {
          throw new Error('Waitlist endpoint returned an error.');
        }

        onSave({
          ...payload,
          captureStatus: result.confirmationRequired ? 'Confirmation Email Sent' : 'Submitted to Waitlist Endpoint',
        });
        setTurnstileResetKey((current) => current + 1);
        setSubmitState(result.confirmationRequired ? 'confirmationPending' : 'submitted');
        return;
      } catch {
        setTurnstileResetKey((current) => current + 1);
        if (isLandingContext) {
          setSubmitState('submissionError');
          return;
        }
        onSave({
          ...payload,
          captureStatus: 'Saved Locally After Endpoint Issue',
        });
        setSubmitState('localFallback');
        return;
      }
    }

    onSave({
      ...payload,
      captureStatus: 'Saved Locally',
    });
    setSubmitState('savedLocal');
  };

  return (
    <section
      className={`waitlist-panel ${isSetupContext ? 'updates-waitlist-panel' : ''}`}
      id="waitlist"
      aria-label="ApplyFirst waitlist"
    >
      <div className="waitlist-copy">
        <span>{isLandingContext ? 'Early Access' : 'Optional Contact'}</span>
        <h3>
          {confirmationComplete
            ? 'Email Confirmed'
            : confirmationPending
              ? 'Confirm Your Email'
              : waitlistIntent
            ? isLandingContext
              ? 'You Are on the List'
              : 'Your Contact Preference Is Saved'
            : isLandingContext
              ? 'Join the ApplyFirst Waitlist'
              : 'Get Beta Follow-Up'}
        </h3>
        {isLandingContext && confirmationState === 'expired' ? (
          <p className="waitlist-confirmation-message error">
            This confirmation link expired. Submit the form again for a new link.
          </p>
        ) : null}
        {isLandingContext && confirmationState === 'invalid' ? (
          <p className="waitlist-confirmation-message error">
            This confirmation link is not valid. Submit the form again if you still want to join.
          </p>
        ) : null}
        {!isLandingContext ? (
          <p>
            This is optional. Add an email only if you want ApplyFirst to reach out when live reminders or beta testing
            are ready.
          </p>
        ) : null}
        {isLandingContext && !confirmationComplete && !confirmationPending && !waitlistIntent ? (
          <p>
            Join for private-beta access to the program library. After you are invited, you decide whether to start
            personalized opening alerts.
          </p>
        ) : null}
      </div>
      {showSavedState ? (
        <div className={`waitlist-saved ${confirmationComplete ? 'confirmed' : confirmationPending ? 'pending' : ''}`}>
          <strong>
            {confirmationComplete
              ? 'Your email is confirmed'
              : [waitlistIntent?.firstName, waitlistIntent?.lastName].filter(Boolean).join(' ')
                || waitlistIntent?.email
                || 'Contact Saved'}
          </strong>
          {waitlistIntent?.email ? <span>{waitlistIntent.email}</span> : null}
          {confirmationComplete ? (
            <p>You are on the ApplyFirst waitlist. We will email you when beta access is available.</p>
          ) : confirmationPending ? (
            <p>Open the confirmation link we sent to finish joining the waitlist. The link expires in 48 hours.</p>
          ) : (
            <>
              <span>{waitlistIntent?.savedAt ? `Saved ${waitlistIntent.savedAt.slice(0, 10)}` : 'Saved Locally'}</span>
              <em>{waitlistIntent?.captureStatus ?? 'Saved Locally'}</em>
              <p>{waitlistIntent?.note || 'No Notes Added.'}</p>
            </>
          )}
          {confirmationComplete ? (
            <a className="waitlist-return-link" href="/">Return to ApplyFirst</a>
          ) : (
            <button type="button" onClick={onReset}>
              {isLandingContext ? 'Use a Different Email' : 'Edit Contact Preference'}
            </button>
          )}
        </div>
      ) : (
        <form className="waitlist-form" onSubmit={saveDraft}>
          <label>
            <span>
              First name <span className="preference-required-mark" aria-label="required field">*</span>
            </span>
            <input
              autoComplete="given-name"
              value={draft.firstName}
              onChange={(event) => updateDraft('firstName', event.target.value)}
              placeholder="First name"
              maxLength={80}
              required
            />
          </label>
          <label>
            <span>
              Last name <span className="preference-required-mark" aria-label="required field">*</span>
            </span>
            <input
              autoComplete="family-name"
              value={draft.lastName}
              onChange={(event) => updateDraft('lastName', event.target.value)}
              placeholder="Last name"
              maxLength={80}
              required
            />
          </label>
          <label>
            <span>
              {isLandingContext ? 'Email for future updates' : 'Email'}{' '}
              <span className="preference-required-mark" aria-label="required field">*</span>
            </span>
            <input
              type="email"
              autoComplete="email"
              value={draft.email}
              onChange={(event) => updateDraft('email', event.target.value)}
              placeholder="you@example.com"
              required
            />
          </label>
          {isLandingContext ? (
            <>
              <label>
                <span>
                  Class year <span className="preference-required-mark" aria-label="required field">*</span>
                </span>
                <select
                  value={draft.classYear}
                  onChange={(event) => updateDraft('classYear', event.target.value)}
                  required
                >
                  <option value="">Select class year</option>
                  <option value="High school">High school</option>
                  <option value="Freshman">Freshman</option>
                  <option value="Sophomore">Sophomore</option>
                  <option value="Junior">Junior</option>
                  <option value="Senior">Senior</option>
                  <option value="Graduate student">Graduate student</option>
                  <option value="Recent graduate">Recent graduate</option>
                  <option value="Other / not sure">Other / not sure</option>
                </select>
              </label>
              <label>
                <span>
                  Primary interest <span className="preference-required-mark" aria-label="required field">*</span>
                </span>
                <select
                  value={draft.interest}
                  onChange={(event) => updateDraft('interest', event.target.value)}
                  required
                >
                  <option value="">Select primary interest</option>
                  <option value="Software Engineering">Software Engineering</option>
                  <option value="Product Management">Product Management</option>
                  <option value="Design">Design</option>
                  <option value="Quant / Finance">Quant / Finance</option>
                  <option value="Access & Prep">Fellowships, funding, and prep</option>
                  <option value="Not sure yet">Not sure yet</option>
                </select>
              </label>
              <label>
                <span>School (optional)</span>
                <input
                  autoComplete="organization"
                  value={draft.school}
                  onChange={(event) => updateDraft('school', event.target.value)}
                  placeholder="College or university"
                  maxLength={160}
                />
              </label>
            </>
          ) : null}
          <label>
            <span>How did you hear about this? (optional)</span>
            <select
              value={draft.referralSource}
              onChange={(event) => updateReferralSource(event.target.value)}
            >
              <option value="">Select an option</option>
              <option value="APIA Scholars">APIA Scholars</option>
              <option value="Kelly’s LinkedIn">Kelly’s LinkedIn</option>
              <option value="Friend or classmate">Friend or classmate</option>
              <option value="Other">Other</option>
            </select>
          </label>
          {draft.referralSource === 'Friend or classmate' || draft.referralSource === 'Other' ? (
            <label>
              <span>
                {draft.referralSource === 'Friend or classmate'
                  ? 'Who referred you? (optional)'
                  : 'Where did you hear about ApplyFirst? (optional)'}
              </span>
              <input
                value={draft.referralDetail}
                onChange={(event) => updateDraft('referralDetail', event.target.value)}
                placeholder={draft.referralSource === 'Friend or classmate' ? 'Their full name' : ''}
                maxLength={160}
              />
            </label>
          ) : null}
          <label className="waitlist-note">
            <span>
              {isLandingContext
                ? 'Anything specific to watch? (optional)'
                : 'What should ApplyFirst watch for you? (optional)'}
            </span>
            <textarea
              value={draft.note}
              onChange={(event) => updateDraft('note', event.target.value)}
              placeholder={isLandingContext ? '' : 'Example: freshman SWE discovery programs, conference funding, PM fellowships...'}
            />
          </label>
          {captureEndpoint && (!isLandingContext || draft.email.trim()) ? (
            <TurnstileVerification action="waitlist" onTokenChange={setTurnstileToken} resetKey={turnstileResetKey} />
          ) : null}
          <button type="submit" disabled={submitState === 'submitting' || (captureEndpoint && !turnstileToken)}>
            {submitState === 'submitting' ? 'Saving...' : isLandingContext ? 'Join Waitlist' : 'Save Contact Preference'}
          </button>
          <p className="waitlist-consent">
            {emailConsentText}{' '}
            <a href="?view=privacy">Privacy &amp; Data Use</a>.
          </p>
          {submitState === 'localFallback' ? (
            <p className="form-helper">Saved here for now. We may ask you to submit again later.</p>
          ) : null}
          {submitState === 'verificationRequired' ? (
            <p className="form-helper form-error">Complete the verification before joining.</p>
          ) : null}
          {submitState === 'submissionError' ? (
            <p className="form-helper form-error">
              We could not submit your request or send the confirmation email. Please try again.
            </p>
          ) : null}
          {!captureEndpoint ? (
            <p className="form-helper">
              {isLandingContext ? 'Saved in this browser for now.' : 'Saved in this browser for now.'}
            </p>
          ) : null}
        </form>
      )}
    </section>
  );
}

function createWaitlistDraft(alertPrefs) {
  return {
    firstName: '',
    lastName: '',
    email: '',
    classYear: '',
    interest: '',
    school: '',
    referralSource: '',
    referralDetail: '',
    note: '',
  };
}

function ReadinessPanel({ readinessPercent, recordCount, verifiedCount, target }) {
  const mvpComplete = recordCount >= target;
  const readinessItems = [
    { label: 'Curated Program Library', complete: true },
    { label: 'Filters for Class Year and Role', complete: true },
    { label: 'Saved Program List', complete: true },
    { label: `${target}+ programs included`, complete: recordCount >= target },
    { label: 'Official-page checks underway', complete: verifiedCount >= target },
  ];

  return (
    <section className="readiness-panel">
      <div className="panel-heading">
        <span>Preview Coverage</span>
        <h2>{mvpComplete ? 'Useful Starting Library' : 'Library Still Growing'}</h2>
      </div>
      <div className="readiness-meter" aria-label={`Phase 1 record target is ${readinessPercent}% complete`}>
        <span style={{ width: `${readinessPercent}%` }} />
      </div>
      <p>
        {recordCount}/{target} records, {verifiedCount} confirmed.{' '}
        {mvpComplete
          ? 'Enough programs are included to explore, compare, and start saving next steps.'
          : 'The app is usable now, and more programs can be added as the library grows.'}
      </p>
      <ul>
        {readinessItems.map((item) => (
          <li className={item.complete ? 'complete' : ''} key={item.label}>
            <span aria-hidden="true" />
            {item.label}
          </li>
        ))}
      </ul>
    </section>
  );
}

function FilterStack({
  showInternalTools,
  discoveryScope,
  setDiscoveryScope,
  category,
  setCategory,
  roleTrack,
  setRoleTrack,
  priority,
  setPriority,
  verification,
  setVerification,
  timing,
  setTiming,
  status,
  setStatus,
  resetFilters,
}) {
  const categoryOptions = discoveryScope === 'core' ? coreCategoryOptions : filterOptions.categories;
  const updateDiscoveryScope = (nextScope) => {
    setDiscoveryScope(nextScope);
    if (nextScope === 'core' && category !== 'all' && !coreCategoryOptions.includes(category)) {
      setCategory('all');
    }
  };

  return (
    <section className="filter-stack">
      <div className="panel-heading">
        <span>Filters</span>
        <h2>Find Programs That Fit You</h2>
      </div>
      <FilterSelect
        label="Library Scope"
        value={discoveryScope}
        onChange={updateDiscoveryScope}
        options={Object.keys(libraryDiscoveryScopeLabels)}
        labels={libraryDiscoveryScopeLabels}
        includeAll={false}
      />
      <FilterSelect
        label="Role track"
        value={roleTrack}
        onChange={setRoleTrack}
        options={filterOptions.roleTracks}
      />
      <FilterSelect
        label="Recommendation"
        value={priority}
        onChange={setPriority}
        options={Object.keys(libraryPriorityLabels)}
        labels={libraryPriorityLabels}
      />
      {showInternalTools ? (
        <FilterSelect
          label="Confirmation"
          value={verification}
          onChange={setVerification}
          options={filterOptions.verification}
          labels={verificationLabels}
        />
      ) : null}
      <FilterSelect label="Opportunity Type" value={category} onChange={setCategory} options={categoryOptions} />
      <FilterSelect label="Timing" value={timing} onChange={setTiming} options={filterOptions.timing} />
      <FilterSelect label="Status" value={status} onChange={setStatus} options={filterOptions.status} labels={statusLabels} />
      <button className="plain-button" type="button" onClick={resetFilters}>
        Reset Filters
      </button>
    </section>
  );
}

function FilterSelect({ label, value, onChange, options, labels = {}, placeholder = '', includeAll = true }) {
  const selectId = `filter-${label.toLowerCase().replaceAll(' ', '-').replaceAll('/', '').replaceAll('&', 'and')}`;

  return (
    <label className="select-control">
      <span id={`${selectId}-label`}>{label}</span>
      <select
        aria-labelledby={`${selectId}-label`}
        className={placeholder && !value ? 'needs-choice' : ''}
        id={selectId}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {placeholder ? <option value="">{placeholder}</option> : null}
        {includeAll ? <option value="all">All</option> : null}
        {options.map((option) => (
          <option key={option} value={option}>
            {formatDisplayLabel(labels[option] ?? option)}
          </option>
        ))}
      </select>
    </label>
  );
}

function getProgramBoardState(evidence = {}, attempts = []) {
  const applicationCount = attempts?.length || (evidence.actionState === 'submitted' ? 1 : 0);
  return {
    scope: 'active',
    label: applicationCount ? (applicationCount === 1 ? 'Applied' : `Applied ${applicationCount}x`) : '',
  };
}

function OpportunityRecord({ opportunity, selected, saved, progress, onSelect, onSave }) {
  const tracks = getOpportunityTracks(opportunity);
  const monitorSignal = getMonitorSignal(opportunity);
  const primaryTrack = tracks[0];
  const isConfirmed = getVerificationState(opportunity) === 'verified';
  const timingSignal = getRecordTimingSignal(opportunity, monitorSignal);
  const displayTitle = getOpportunityDisplayTitle(opportunity);
  const displaySubtitle = getOpportunityDisplaySubtitle(opportunity);

  return (
    <article className={`opportunity-record${selected ? ' selected' : ''}`} role="listitem">
      <button className="record-main" type="button" onClick={onSelect}>
        <div className="record-title">
          <div className="record-status-row">
            <span className={`status-pill status-${opportunity.status}`}>{statusLabels[opportunity.status]}</span>
            {progress?.label ? (
              <span className={`record-progress record-progress-${progress.scope}`}>{progress.label}</span>
            ) : null}
          </div>
          <h3>
            <span>{displayTitle}</span>
            {isConfirmed ? (
              <span className="record-confirmed" aria-label="Confirmed by official source" title="Confirmed by official source">
                <VerifiedIcon />
              </span>
            ) : null}
          </h3>
          <p>{displaySubtitle}</p>
        </div>
        <div className="record-summary">
          <span>{primaryTrack}</span>
          <span>{opportunity.audienceLabel || opportunity.classYears.join(', ')}</span>
          <span>{opportunity.timing}</span>
        </div>
        <p className="record-timing-signal">{timingSignal}</p>
      </button>
      <div className="record-side">
        <div className="record-icons">
          <button
            className={`bookmark-button${saved ? ' saved' : ''}`}
            type="button"
            onClick={onSave}
            aria-label={saved ? 'Remove from saved programs' : 'Save program'}
            title={saved ? 'Remove from saved programs' : 'Save program'}
          >
            <BookmarkIcon filled={saved} />
          </button>
        </div>
      </div>
    </article>
  );
}

function OpportunityDetail({
  offerEmailSetup, onReviewEmail, onDismissEmail, trackSetup,
  emailStatus,
  onEmailSettings,
  opportunity,
  confirmed,
  onConfirm,
  saved,
  watched,
  watchMutationState,
  onSave,
  onToggleWatch,
  justSaved,
  onOfficialSourceClick,
  onImproveLibrary,
  programEvidence,
  applicationAttempts,
  applicationMutationState,
  onProgramEvidenceSave,
  onMarkApplied,
  onApplicationOutcomeChange,
  onVerificationSave,
  onVerificationReset,
  sourceCheckEntries,
  onSourceCheckSave,
  showInternalTools,
}) {
  if (!opportunity) {
    return (
      <section className="detail-panel empty">
        <h2>No matches yet</h2>
        <p>Clear a filter or search another term to bring records back.</p>
      </section>
    );
  }

  const notice = programNotice(opportunity, emailStatus, watched, confirmed, programEvidence, applicationAttempts);
  const tracks = getOpportunityTracks(opportunity);
  const monitorSignal = getMonitorSignal(opportunity);
  const verificationState = getVerificationState(opportunity);
  const sourceUpdatePlan = getSourceUpdatePlan(opportunity);
  const sourceStatusTone =
    verificationState === 'verified'
      ? 'verified'
      : verificationState === 'watchOnly'
        ? 'watch'
        : 'review';
  const isCohortProgram = opportunity.programModel === 'cohort';
  const programHighlights = [
    { label: opportunity.audienceLabel ? 'Audience' : 'Class Year', value: opportunity.audienceLabel || opportunity.classYears?.join(', ') || 'Not Listed Yet' },
    ...(isCohortProgram
      ? [{ label: 'Format', value: getCohortProgramFormatText(opportunity) }]
      : [
          { label: 'Format', value: getProgramFormatText(opportunity) },
          { label: 'Duration', value: getProgramLengthText(opportunity) },
          { label: 'Commitment', value: opportunity.weeklyCommitment },
        ]),
    { label: 'Pay / Funding', value: opportunity.funding },
    { label: 'Focus', value: tracks.join(' + ') },
  ].filter((detail) => {
    const normalizedValue = cleanText(detail.value).toLowerCase();
    return normalizedValue && !['not listed yet', 'varies by posting'].includes(normalizedValue);
  });
  const eligibilityDetail = getEligibilityDetailText(opportunity);
  const sourceActionLabel =
    opportunity.actionLabel ||
    (['open', 'deadlineSoon'].includes(opportunity.status) || monitorSignal.actionLabel === 'Apply Now'
      ? 'Apply Now'
      : 'View Official Source');
  const displayTitle = getOpportunityDisplayTitle(opportunity);
  const displaySubtitle = getOpportunityDisplaySubtitle(opportunity);
  const displayMetadata = [...new Set([
    displaySubtitle,
    displaySubtitle !== opportunity.category ? opportunity.category : '',
  ].filter(Boolean))];
  const compactSourceNote = verificationState === 'watchOnly'
    ? 'Check the official source for the latest application window.'
    : 'Confirm the details on the official page before applying.';

  return (
    <section className="detail-panel">
      <div className="detail-header">
        <div className="detail-status-strip">
          <span className={`status-pill status-${opportunity.status}`}>{statusLabels[opportunity.status]}</span>
        </div>
        <h2 className="detail-title-line">
          <span>{displayTitle}</span>
          {verificationState === 'verified' ? (
            <span className="detail-verified-mark" title="Official source confirmed" aria-label="Official source confirmed">
              <VerifiedIcon />
            </span>
          ) : null}
        </h2>
        <p className="detail-header-meta">
          {displayMetadata.map((item) => <span key={item}>{item}</span>)}
        </p>
      </div>
      <div className="detail-actions">
        <a
          className="detail-primary-link"
          href={opportunity.applicationUrl || opportunity.url}
          target="_blank"
          rel="noreferrer"
          onClick={onOfficialSourceClick}
        >
          {sourceActionLabel}
        </a>
        <button
          className={`detail-bookmark${saved ? ' saved' : ''}`}
          type="button"
          onClick={onSave}
          aria-label={saved ? 'Remove from saved programs' : 'Save program'}
          title={saved ? 'Remove bookmark without changing alerts' : 'Bookmark without changing alerts'}
        >
          <BookmarkIcon filled={saved} />
          {saved ? 'Saved' : 'Save'}
        </button>
        <button
          className={`detail-watch-action${watched ? ' active' : ''}`}
          type="button"
          onClick={onToggleWatch}
          aria-pressed={watched}
          aria-label={watched ? 'Watching — stop watching' : 'Watch program'}
          title={watched ? 'Stop Watch alerts. Matching Focus recommendations can still appear.' : 'Watch independently of My Focus'}
          disabled={['saving', 'loading'].includes(watchMutationState)}
        >
          {watchMutationState === 'saving' ? 'Saving...' : watched ? 'Watching' : 'Watch'}
        </button>
      </div>
      {offerEmailSetup && watched && watchMutationState === 'saved' ? (
        <WatchEmailPrompt trackSetup={trackSetup} name={getOpportunityDisplayTitle(opportunity)}
          onReview={onReviewEmail} onDismiss={onDismissEmail} />
      ) : <section className="program-email-note" role="status" aria-label="Program email status">
        {['loading', 'saving'].includes(watchMutationState) ? (
          <span>{watchMutationState === 'loading' ? 'Checking alerts…' : 'Updating Watch…'}</span>
        ) : (
          <>
            <div>
              <strong>{notice.label}</strong>
              <p>{justSaved ? 'Bookmark saved. Your alerts are unchanged. ' : ''}{notice.text}</p>
              {!saved && !watched && <p>Save adds a bookmark. Watch follows program updates.</p>}
            </div>
            {notice.action === 'confirm' ? <button type="button" onClick={onConfirm}>Confirm eligibility</button>
              : notice.action && <button type="button" onClick={onEmailSettings}>
                {notice.action === 'activate' ? 'Set up email' : 'Email settings'}
              </button>}
          </>
        )}
      </section>}
      {watchMutationState === 'error' ? (
        <p className="detail-action-error" role="alert">
          Watch status was not saved. Please try again.
        </p>
      ) : null}
      {verificationState !== 'verified' ? (
        <div className={`detail-source-trust detail-source-trust-${sourceStatusTone}`} aria-label="Source trust">
          <strong>{verificationState === 'watchOnly' ? 'Dates Not Confirmed' : 'Details Need Confirmation'}</strong>
          <span>{compactSourceNote}</span>
        </div>
      ) : null}
      <ProgramSummaryBar details={programHighlights} />
      <section className="detail-overview-section" aria-label="Program description">
        <div className="detail-overview-copy">
          <span>About The Program</span>
          {getProgramDescriptionParts(opportunity).map((part) => (
            <p key={part}>{part}</p>
          ))}
          <DetailAboutList items={opportunity.aboutHighlights} />
        </div>
      </section>
      <section className="detail-eligibility-section" aria-label="Eligibility">
        <span>Eligibility</span>
        <p><FormattedDetailValue value={eligibilityDetail} /></p>
      </section>
      <ProgramProgressPanel
        saved={saved}
        watched={watched}
        attempts={applicationAttempts}
        mutationState={applicationMutationState}
        applicationSaving={applicationMutationState?.[opportunity.id] === 'saving'}
        applicationError={applicationMutationState?.[opportunity.id] === 'error'}
        onMarkApplied={onMarkApplied}
        onOutcomeChange={onApplicationOutcomeChange}
      />
      <ProgramDecisionCheckIn
        key={opportunity.id}
        evidence={programEvidence}
        hasApplied={applicationAttempts.length > 0}
        onSave={onProgramEvidenceSave}
      />
      <button className="detail-feedback-link" type="button" onClick={onImproveLibrary}>
        Suggest An Update
      </button>
      {showInternalTools ? <div className="source-note">
        <h3>Source Note</h3>
        <p>{opportunity.sourceNote}</p>
        {opportunity.detailBasis ? <p>Basis: {opportunity.detailBasis}</p> : null}
      </div> : null}
      {showInternalTools ? (
        <section className="internal-tools-stack" aria-label="Internal monitoring tools">
          <div className="internal-tools-heading">
            <span>Internal Tools</span>
            <p>Maintainer-only workflow for verification, source checks, and future alert operations.</p>
          </div>
          <SourceUpdatePlan plan={sourceUpdatePlan} />
          <SourceCheckAssistant
            opportunity={opportunity}
            onLog={onSourceCheckSave}
            onApplySuggestion={onVerificationSave}
          />
          <SourceCheckLog
            opportunity={opportunity}
            entries={sourceCheckEntries}
            onSave={onSourceCheckSave}
          />
          <VerificationEditor
            opportunity={opportunity}
            onSave={onVerificationSave}
            onReset={onVerificationReset}
          />
        </section>
      ) : null}
      {showInternalTools ? (
        <div className="tag-list" aria-label="Maintainer tags">
          {opportunity.tags.map((tag) => (
            <span key={tag}>{formatDisplayLabel(tag)}</span>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function ProgramProgressPanel({
  saved,
  watched,
  attempts = [],
  mutationState = {},
  applicationSaving,
  applicationError,
  onMarkApplied,
  onOutcomeChange,
}) {
  return (
    <section className="program-progress-panel" aria-label="Your program activity">
      <div className="program-progress-heading">
        <div>
          <span>Your Activity</span>
          <strong>Program Status</strong>
        </div>
        <button
          type="button"
          onClick={() => onMarkApplied({ allowDuplicate: attempts.length > 0 })}
          disabled={applicationSaving}
        >
          {applicationSaving
            ? 'Saving...'
            : applicationError
              ? 'Try Again'
              : attempts.length
                ? 'Add Another Application'
                : 'Mark Applied'}
        </button>
      </div>
      {applicationError ? (
        <p className="program-progress-error" role="alert">
          We could not save this application. Your page is still intact, so please try again.
        </p>
      ) : null}
      <div className="program-state-summary" aria-label="Saved and watch status">
        <span className={saved ? 'active' : ''}>{saved ? 'Saved' : 'Not Saved'}</span>
        <span className={watched ? 'active' : ''}>{watched ? 'Watching' : 'Not Watching'}</span>
        <span className={attempts.length ? 'active' : ''}>
          {attempts.length ? `${attempts.length} ${attempts.length === 1 ? 'Application' : 'Applications'}` : 'No Application Yet'}
        </span>
      </div>
      {attempts.length ? (
        <div className="application-history" aria-label="Application history">
          <div className="application-history-heading">
            <strong>Application History</strong>
            <span>Private to your beta workspace</span>
          </div>
          {attempts.map((attempt) => (
            <article className="application-attempt" key={attempt.id}>
              <div>
                <strong>Applied {formatDateTime(attempt.appliedAt)}</strong>
                {attempt.cycleLabel ? <span>{attempt.cycleLabel}</span> : null}
              </div>
              <label>
                <span className="sr-only">Application outcome</span>
                <select
                  value={attempt.outcome || 'pending'}
                  onChange={(event) => onOutcomeChange(attempt.id, event.target.value)}
                  disabled={mutationState[attempt.id] === 'saving'}
                >
                  {applicationOutcomeOptions.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </label>
              {mutationState[attempt.id] === 'error' ? (
                <p className="application-attempt-error" role="alert">Outcome not saved. Try again.</p>
              ) : null}
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function ProgramDecisionCheckIn({ evidence, hasApplied, onSave }) {
  const hasExplicitResponse = evidence?.relevanceSource === 'explicit';
  const [showInferredEditor, setShowInferredEditor] = useState(false);
  const [editing, setEditing] = useState(!hasExplicitResponse);
  const [draft, setDraft] = useState(() => ({
    relevance: hasExplicitResponse ? evidence?.relevance ?? '' : '',
    priorAwareness: hasExplicitResponse ? evidence?.priorAwareness ?? '' : '',
    eligibilityUnclearReason: hasExplicitResponse ? evidence?.eligibilityUnclearReason ?? '' : '',
  }));
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (dirty || editing) return;
    setDraft({
      relevance: hasExplicitResponse ? evidence?.relevance ?? '' : '',
      priorAwareness: hasExplicitResponse ? evidence?.priorAwareness ?? '' : '',
      eligibilityUnclearReason: hasExplicitResponse ? evidence?.eligibilityUnclearReason ?? '' : '',
    });
  }, [dirty, editing, evidence?.updatedAt, hasExplicitResponse]);

  if (hasApplied && !hasExplicitResponse && !showInferredEditor) {
    return (
      <section className="program-decision-check-in program-decision-summary" aria-label="Inferred program relevance">
        <div>
          <small>Relevance</small>
          <strong>Inferred from application</strong>
        </div>
        <button type="button" onClick={() => setShowInferredEditor(true)}>Add Your Answer</button>
      </section>
    );
  }

  const selectedOption = programRelevanceOptions.find((option) => option.value === draft.relevance);
  const showAwareness = ['this_cycle', 'future_cycle'].includes(draft.relevance);
  const showEligibilityReason = draft.relevance === 'eligibility_unclear';
  const updateEvidence = (field, value) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setDirty(true);
  };
  const selectRelevance = (value) => {
    setDraft((current) => ({
      ...current,
      relevance: value,
      priorAwareness: ['this_cycle', 'future_cycle'].includes(value) ? current.priorAwareness : '',
      eligibilityUnclearReason: value === 'eligibility_unclear' ? current.eligibilityUnclearReason : '',
    }));
    setDirty(true);
  };
  const saveDecision = async () => {
    const saved = await onSave?.(draft);
    if (saved !== false) {
      setDirty(false);
      setEditing(false);
    }
  };

  if (hasExplicitResponse && !editing) {
    return (
      <section className="program-decision-check-in program-decision-summary" aria-label="Program relevance">
        <div>
          <small>Your Relevance Check</small>
          <strong>{selectedOption?.label || 'Response Saved'}</strong>
        </div>
        <button type="button" onClick={() => setEditing(true)}>Edit</button>
      </section>
    );
  }

  return (
    <section className="program-decision-check-in" aria-label="Program relevance">
      <header className="program-decision-heading">
        <div>
          <small>Optional Check-In</small>
          <strong>Is this opportunity relevant to you?</strong>
          <p>Help ApplyFirst understand which programs are useful to students like you.</p>
        </div>
        {hasExplicitResponse ? <button type="button" onClick={() => setEditing(false)}>Cancel</button> : null}
      </header>
      <div className="program-decision-body">
        <fieldset className="program-decision-primary-question">
          <legend className="sr-only">Is this opportunity relevant to you?</legend>
          <div className="program-decision-options">
            {programRelevanceOptions.map((option) => (
              <button
                className={draft.relevance === option.value ? 'active' : ''}
                type="button"
                key={option.value}
                onClick={() => selectRelevance(option.value)}
                aria-pressed={draft.relevance === option.value}
                disabled={evidence?.saveState === 'saving'}
              >
                {option.label}
              </button>
            ))}
          </div>
        </fieldset>
        {draft.relevance && (showAwareness || showEligibilityReason) ? (
          <div className="program-decision-followup">
            {showAwareness ? (
              <fieldset>
                <legend>Did you know about this opportunity before ApplyFirst?</legend>
                <div className="program-decision-options compact">
                  {[
                    ['no', 'No, this is new to me'],
                    ['yes', 'Yes'],
                    ['unsure', 'Not sure'],
                  ].map(([value, label]) => (
                    <button
                      className={draft.priorAwareness === value ? 'active' : ''}
                      type="button"
                      key={value}
                      onClick={() => updateEvidence('priorAwareness', value)}
                      aria-pressed={draft.priorAwareness === value}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </fieldset>
            ) : null}
            {showEligibilityReason ? (
              <label>
                <span>What is unclear?</span>
                <select
                  value={draft.eligibilityUnclearReason}
                  onChange={(event) => updateEvidence('eligibilityUnclearReason', event.target.value)}
                >
                  <option value="">Choose One</option>
                  {eligibilityUnclearOptions.map((option) => (
                    <option value={option.value} key={option.value}>{option.label}</option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
        ) : null}
        {draft.relevance ? (
          <div className="program-decision-save">
            <button type="button" onClick={saveDecision} disabled={!dirty || evidence?.saveState === 'saving'}>
              {evidence?.saveState === 'saving' ? 'Saving...' : 'Save Response'}
            </button>
            <span>No application details or private notes are collected here.</span>
          </div>
        ) : null}
        {evidence?.saveState === 'error' ? (
          <p className="program-decision-error" role="alert">Your response was not saved. Please try again.</p>
        ) : null}
      </div>
    </section>
  );
}

function ProgramSummaryBar({ details }) {
  return (
    <dl className="detail-summary-bar" aria-label="Program highlights">
      {details.map((detail) => (
        <div className={`detail-summary-item${detail.label === 'Focus' ? ' detail-summary-focus' : ''}`} key={detail.label}>
          <dt>{detail.label}</dt>
          <dd><FormattedDetailValue value={detail.value} /></dd>
        </div>
      ))}
    </dl>
  );
}

function FormattedDetailValue({ value }) {
  const lines = String(value ?? '').split('\n').map((line) => formatDisplayLabel(cleanText(line))).filter(Boolean);

  if (lines.length <= 1) {
    return lines[0] ?? '';
  }

  return (
    <span className="detail-value-lines">
      {lines.map((line) => (
        <span key={line}>{line}</span>
      ))}
    </span>
  );
}

function DetailAboutList({ items }) {
  const cleanItems = Array.isArray(items)
    ? items.map((item) => cleanText(item)).filter(Boolean)
    : [];

  if (!cleanItems.length) {
    return null;
  }

  return (
    <ul className="detail-about-list">
      {cleanItems.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

function getProgramDescriptionParts(opportunity) {
  const primaryDescription =
    cleanText(opportunity.description || opportunity.why) ||
    `${opportunity.name} is tracked because it may be useful for early-career students.`;
  const experienceDescription = cleanText(opportunity.experienceSummary);

  return uniqueList([primaryDescription, experienceDescription]);
}

function getEligibilityDetailText(opportunity) {
  const classYearText = opportunity.classYears?.join(', ');
  const eligibilityText = cleanText(opportunity.eligibilitySummary);
  const normalizedClassYearText = cleanText(classYearText).toLowerCase();
  const normalizedEligibilityText = eligibilityText.toLowerCase();

  if (
    eligibilityText &&
    classYearText &&
    !normalizedEligibilityText.includes(normalizedClassYearText) &&
    !normalizedEligibilityText.includes('first- or second-year') &&
    !normalizedEligibilityText.includes('first-year') &&
    !normalizedEligibilityText.includes('sophomore')
  ) {
    return `${classYearText}. ${eligibilityText}`;
  }

  return eligibilityText || classYearText || 'Not Listed Yet';
}

function getProgramFormatText(opportunity) {
  return cleanText(opportunity.location);
}

function getProgramLengthText(opportunity) {
  const statedDuration = cleanText(opportunity.programDuration);
  if (statedDuration) return statedDuration;

  const searchableText = [
    opportunity.sourceNote,
    opportunity.description,
    opportunity.eligibilitySummary,
    opportunity.experienceSummary,
    opportunity.why,
    opportunity.prep,
    opportunity.openDate,
    opportunity.deadline,
    opportunity.location,
    opportunity.category,
  ]
    .filter(Boolean)
    .join(' ');
  const exactDuration = searchableText.match(/\b(\d+)\s*[- ]?\s*(week|weeks|day|days|month|months)\b/i);

  if (exactDuration) {
    const amount = exactDuration[1];
    const unit = exactDuration[2].toLowerCase();
    const normalizedUnit = unit.startsWith('week')
      ? amount === '1'
        ? 'Week'
        : 'Weeks'
      : unit.startsWith('day')
        ? amount === '1'
          ? 'Day'
          : 'Days'
        : amount === '1'
          ? 'Month'
          : 'Months';

    return `${amount} ${normalizedUnit}`;
  }

  return '';
}

function getCohortProgramFormatText(opportunity) {
  return uniqueList([
    'Cohort',
    getProgramLengthText(opportunity),
    cleanText(opportunity.commitmentDetail || opportunity.weeklyCommitment),
    getProgramFormatText(opportunity),
  ]).join(' \u00b7 ');
}

function getRecordTimingSignal(opportunity, monitorSignal) {
  const openDate = formatRecordTimingText(opportunity.openDate);
  const deadline = formatRecordTimingText(opportunity.deadline);

  if (monitorSignal.alertReadiness === 'deadlineSoon') {
    return `Deadline - ${deadline || openDate}`;
  }

  if (monitorSignal.alertReadiness === 'openNow') {
    if (openDate) return `Open - ${openDate}`;
    return deadline ? `Deadline - ${deadline}` : 'Check the official source for dates';
  }

  if (monitorSignal.alertReadiness === 'opensSoon') {
    return `Watch - ${openDate}`;
  }

  if (monitorSignal.alertReadiness === 'verify') {
    return 'Verify current-cycle timing';
  }

  if (monitorSignal.alertReadiness === 'watching') {
    return /^watch\b/i.test(openDate) ? openDate : `Watch - ${openDate || opportunity.timing}`;
  }

  return `Prepare for ${opportunity.timing}`;
}

function formatRecordTimingText(value) {
  let text = cleanText(value);

  if (!text) {
    return '';
  }

  const firstClause = text.split(';')[0]?.trim();
  if (firstClause) {
    text = firstClause;
  }

  if (text.length > 72 && text.includes(' in ')) {
    text = text.split(' in ')[0].trim();
  }

  if (text.length > 72 && text.includes(' by ')) {
    text = text.split(' by ')[0].trim();
  }

  if (text.length > 82) {
    text = `${text.slice(0, 79).trim()}...`;
  }

  return text;
}

function getOpportunityListingProfile(opportunity, tracks, monitorSignal, readiness) {
  return {
    summary: getOpportunityListingSummary(opportunity, tracks, monitorSignal),
    fitSummary: getOpportunityFitSummary(opportunity, tracks),
    description: getOpportunityDescription(opportunity, monitorSignal, readiness),
    eligibilityNote: getEligibilityNote(opportunity, readiness),
    experienceItems: getProgramExperienceItems(opportunity, tracks),
    requirementItems: getApplicationRequirementItems(opportunity, tracks),
    prepNote: getStudentPrepNote(opportunity),
    watchCadence: getWatchCadenceText(opportunity),
    sourceWatchSignal: getSourceWatchSignal(opportunity, monitorSignal, readiness),
  };
}

function getOpportunityListingSummary(opportunity, tracks, monitorSignal) {
  const category = formatDisplayLabel(opportunity.category);
  const trackText = formatTrackList(tracks).toLowerCase();
  const audience = opportunity.audienceLabel?.toLowerCase() || getSummaryAudienceText(opportunity.classYears);
  const timing =
    monitorSignal.alertReadiness === 'openNow'
      ? 'open or showing an application signal now'
      : monitorSignal.alertReadiness === 'deadlineSoon'
        ? 'close enough to review now'
        : monitorSignal.alertReadiness === 'opensSoon'
          ? 'worth preparing for before the window opens'
          : monitorSignal.alertReadiness === 'verify'
            ? 'worth tracking, but needs current-cycle confirmation'
            : 'worth keeping on your radar';

  return `${category} for ${audience} interested in ${trackText}; ${timing}.`;
}

function getOpportunityFitSummary(opportunity, tracks) {
  return `${opportunity.audienceLabel || getCompactAudienceText(opportunity.classYears)} / ${formatTrackList(tracks)}`;
}

function getOpportunityDescription(opportunity, monitorSignal, readiness) {
  const category = formatDisplayLabel(opportunity.category).toLowerCase();
  const article = /^[aeiou]/i.test(category) ? 'an' : 'a';
  const audience = opportunity.audienceLabel?.toLowerCase() || formatAudienceText(opportunity.classYears);
  const openingContext =
    monitorSignal.alertReadiness === 'openNow'
      ? 'The timing is the important part: confirm the official page is live before relying on alerts or applying.'
      : monitorSignal.alertReadiness === 'deadlineSoon'
        ? 'The timing is the important part: confirm the deadline and decide quickly whether it fits your plan.'
        : readiness.alertable
          ? 'ApplyFirst has enough source context to monitor this for reviewed beta alerts.'
          : 'ApplyFirst is tracking this because the opportunity is useful, but some current-cycle details still need source confirmation.';

  return [
    `${opportunity.name} is ${article} ${category} from ${opportunity.organization} for ${audience}.`,
    openingContext,
  ];
}

function getCompactAudienceText(classYears) {
  if (classYears.includes('All class years')) {
    return 'All Class Years';
  }

  return classYears.join(' + ');
}

function getSummaryAudienceText(classYears) {
  if (classYears.includes('All class years')) {
    return 'students across class years';
  }

  if (classYears.length === 1) {
    return `${classYears[0].toLowerCase()} students`;
  }

  return `${classYears.slice(0, -1).map((year) => `${year.toLowerCase()} students`).join(', ')} and ${classYears.at(-1).toLowerCase()} students`;
}

function formatAudienceText(classYears) {
  if (classYears.includes('All class years')) {
    return 'students across class years';
  }

  if (classYears.length === 1) {
    return `${classYears[0].toLowerCase()} students`;
  }

  return `${classYears.slice(0, -1).map((year) => year.toLowerCase()).join(', ')} and ${classYears.at(-1).toLowerCase()} students`;
}

function formatTrackList(tracks) {
  if (tracks.length <= 1) {
    return tracks[0] ?? 'Access & Prep';
  }

  return `${tracks.slice(0, -1).join(', ')} + ${tracks.at(-1)}`;
}

function getEligibilityNote(opportunity, readiness) {
  if (readiness.missing.includes('Official verification')) {
    return 'Confirm current-cycle eligibility on the official page before applying.';
  }

  if (opportunity.classYears.includes('All class years')) {
    return 'Eligibility may vary by posting, cohort, major, or location.';
  }

  return 'Confirm major, enrollment, work authorization, and any cohort-specific requirements on the official page.';
}

function getProgramExperienceItems(opportunity, tracks) {
  const categoryItems = getCategoryExperienceItems(opportunity.category);
  const trackItem = getTrackExperienceItem(tracks[0]);

  return uniqueList([...categoryItems, trackItem]).slice(0, 3);
}

function getCategoryExperienceItems(category) {
  switch (category) {
    case 'Discovery Program':
      return ['Explore a company, industry, or role before larger recruiting cycles.', 'Use the experience to decide whether the field is worth pursuing.'];
    case 'Winternship':
      return ['Use winter break for a structured short program.', 'Get early exposure without committing a full summer.'];
    case 'Fellowship':
      return ['Complete mentored project, research, open-source, or community work.', 'Build experience that can substitute for a traditional internship signal.'];
    case 'Startup / VC Fellowship':
      return ['Apply into a startup, founder, investor, or portfolio-company network.', 'Use the experience to test whether venture-backed company environments fit you.'];
    case 'Full-Time Alternative':
      return ['Build career proof through apprenticeship, fellowship, or alternative full-time pipeline work.', 'Use the program to move from skill-building into employment-ready experience.'];
    case 'Scholarship / Funding':
      return ['Receive funding support from a company or major nonprofit sponsor.', 'Use the award, mentor access, or sponsor community as an early-career signal.'];
    case 'Conference / Travel Funding':
      return ['Access events, talks, recruiters, research communities, or travel funding.', 'Use the experience to meet people and discover paths that are hard to find from school alone.'];
    case 'Community / Prep Program':
      return ['Join structured prep, mentorship, community, course, or resource support.', 'Use the program to build readiness and find hidden deadlines earlier.'];
    default:
      return ['Explore a career path and build a clearer story for future applications.', 'Use the program as an early signal before larger recruiting cycles.'];
  }
}

function getTrackExperienceItem(track) {
  switch (track) {
    case 'Software Engineering':
      return 'Most relevant for students building projects, GitHub proof, technical confidence, or software interview stories.';
    case 'Product Management':
      return 'Most relevant for students exploring users, product judgment, prioritization, and cross-functional work.';
    case 'Design':
      return 'Most relevant for students building UX research, interface design, portfolio, or product-validation proof.';
    case 'Quant / Finance':
      return 'Most relevant for students testing interest in markets, math-heavy problem solving, finance, or trading technology.';
    default:
      return 'Most relevant for students who need access, funding, mentorship, community, or structured preparation.';
  }
}

function getApplicationRequirementItems(opportunity, tracks) {
  const items = ['Current resume or student profile.', 'Official-page eligibility check before applying.'];

  if (tracks.includes('Software Engineering')) {
    items.push('Project, GitHub, portfolio, or technical work sample if requested.');
  }

  if (tracks.includes('Product Management')) {
    items.push('Short product, user-problem, or leadership story if requested.');
  }

  if (tracks.includes('Design')) {
    items.push('Portfolio, case study, UX research, or visual/product design sample if requested.');
  }

  if (tracks.includes('Quant / Finance')) {
    items.push('Math, finance, markets, or problem-solving interest statement if requested.');
  }

  if (tracks.includes('Access & Prep')) {
    items.push('Short goals statement, transcript, recommendation, or proof of enrollment when required.');
  }

  if (opportunity.confidence === 'needsReview' || opportunity.status === 'verifyManually') {
    items.push('Current-cycle application page confirmation.');
  }

  return uniqueList(items).slice(0, 4);
}

function getStudentPrepNote(opportunity) {
  return cleanText(opportunity.prep)
    .replace(/before sharing/gi, 'before applying')
    .replace(/before sending public alerts/gi, 'before relying on alerts');
}

function getWatchCadenceText(opportunity) {
  if (opportunity.timing === 'Rolling') {
    return 'Rolling or multi-cycle; monitor regularly through the year.';
  }

  if (opportunity.timing === 'To Be Announced') {
    return 'The next cycle timing is not posted; monitor the official source for an announcement.';
  }

  return `Seasonal ${opportunity.timing.toLowerCase()} cycle; monitor in the months before the expected opening.`;
}

function getSourceWatchSignal(opportunity, monitorSignal, readiness) {
  if (monitorSignal.alertReadiness === 'openNow') {
    return 'ApplyFirst watches for application links, open-status language, and deadline changes before sending alerts.';
  }

  if (monitorSignal.alertReadiness === 'deadlineSoon') {
    return 'ApplyFirst watches for deadline movement, closing notices, and updated cycle pages.';
  }

  if (monitorSignal.alertReadiness === 'verify' || !readiness.alertable) {
    return 'ApplyFirst is still checking whether the official source has a current-cycle page, deadline, or application link.';
  }

  return 'ApplyFirst watches the official source for opening windows, deadline updates, and application page changes.';
}

function uniqueList(items) {
  return Array.from(new Set(items.filter(Boolean)));
}

function uniqueOpportunitiesById(items) {
  const seenIds = new Set();

  return items.filter((item) => {
    if (!item || seenIds.has(item.id)) {
      return false;
    }

    seenIds.add(item.id);
    return true;
  });
}

function getStudentSourceStatus(opportunity, verificationState, readiness) {
  const lastChecked = opportunity.lastChecked ? `Last checked ${opportunity.lastChecked}.` : 'No recent source check is saved yet.';

  if (opportunity.id === exploreId && readiness.alertable) {
    return {
      tone: 'confirmed', label: 'Program confirmed', summary: 'Conditional Watch',
      description: `${lastChecked} Microsoft lists separate first and second year applications. Email waits for a verified US opening for your confirmed year.`,
    };
  }

  if (verificationState === 'verified' && readiness.alertable) {
    return {
      tone: 'confirmed',
      label: 'Source Confirmed',
      summary: 'Alert Ready',
      description: `${lastChecked} ApplyFirst has enough official timing context to watch this program for reviewed opening alerts.`,
    };
  }

  if (verificationState === 'verified') {
    return {
      tone: 'confirmed',
      label: 'Source Confirmed',
      summary: 'Good To Compare',
      description: `${lastChecked} Use this record to compare fit and timing, then open the official page before applying.`,
    };
  }

  if (verificationState === 'watchOnly') {
    return {
      tone: 'watch',
      label: 'Prep Source',
      summary: 'Useful For Planning',
      description: `${lastChecked} Save it if it fits, but treat opening dates as planning guidance until the next official check.`,
    };
  }

  return {
    tone: 'review',
    label: 'Needs Source Check',
    summary: 'Verify Before Relying',
    description: 'ApplyFirst should confirm the current-cycle official page, opening window, or deadline before students depend on this timing.',
  };
}

function SourceUpdatePlan({ plan }) {
  return (
    <section className="source-update-plan">
      <div className="source-update-heading">
        <h3>Source Update Plan</h3>
        <span>{plan.checkCadence}</span>
      </div>
      <dl>
        <div>
          <dt>Watched Page</dt>
          <dd>{plan.watchedPage}</dd>
        </div>
        <div>
          <dt>Next Check</dt>
          <dd>{plan.nextCheck}</dd>
        </div>
        <div>
          <dt>Alert Trigger</dt>
          <dd>{plan.alertTrigger}</dd>
        </div>
      </dl>
      <ul>
        {plan.changeSignals.map((signal) => (
          <li key={signal}>{signal}</li>
        ))}
      </ul>
    </section>
  );
}

function SourceCheckAssistant({ opportunity, onLog, onApplySuggestion }) {
  const [sourceText, setSourceText] = useState('');
  const [analysis, setAnalysis] = useState(() => createSourceAnalysis(opportunity, ''));
  const reviewDecision = getSourceReviewDecision(analysis);

  useEffect(() => {
    setSourceText('');
    setAnalysis(createSourceAnalysis(opportunity, ''));
  }, [opportunity]);

  const analyzeText = () => {
    setAnalysis(createSourceAnalysis(opportunity, sourceText));
  };

  const logSuggestion = () => {
    onLog(opportunity.id, {
      checkedDate: new Date().toISOString().slice(0, 10),
      result: analysis.result,
      note: analysis.note,
      suggestedStatus: analysis.suggestedStatus,
      suggestedConfidence: analysis.suggestedConfidence,
      reviewDecision: reviewDecision.label,
      sourceExcerpt: sourceText.trim().slice(0, 500),
    });
  };

  const applySuggestion = () => {
    onApplySuggestion(opportunity.id, {
      url: opportunity.url ?? '',
      previousUrl: opportunity.previousUrl ?? '',
      openDate: analysis.openWindow || opportunity.openDate,
      deadline: analysis.deadline || opportunity.deadline,
      lastChecked: new Date().toISOString().slice(0, 10),
      confidence: analysis.suggestedConfidence,
      status: analysis.suggestedStatus,
      sourceNote: analysis.note,
    });
  };

  return (
    <section className="source-check-assistant" aria-label="Source monitoring assistant">
      <div className="source-check-heading">
        <div>
          <h3>Monitoring Assistant</h3>
          <p>Paste text from the official page. The assistant suggests what changed before you confirm the record.</p>
        </div>
        <span>{analysis.confidenceLabel}</span>
      </div>
      <label className="source-assistant-field">
        <span>Official Page Text</span>
        <textarea
          value={sourceText}
          onChange={(event) => setSourceText(event.target.value)}
          placeholder="Paste application status, dates, eligibility, or page text here..."
        />
      </label>
      <div className="assistant-result-grid" aria-label="Suggested source interpretation">
        <span>
          <strong>{analysis.result}</strong>
          Suggested result
        </span>
        <span>
          <strong>{statusLabels[analysis.suggestedStatus]}</strong>
          Suggested status
        </span>
        <span>
          <strong>{confidenceLabels[analysis.suggestedConfidence]}</strong>
          Suggested confidence
        </span>
      </div>
      <p className="assistant-note">{analysis.note}</p>
      <section className={`assistant-review-decision assistant-review-${reviewDecision.tone}`} aria-label="Maintainer review decision">
        <div>
          <span>Review Decision</span>
          <strong>{reviewDecision.label}</strong>
        </div>
        <p>{reviewDecision.description}</p>
        <em>{reviewDecision.nextStep}</em>
      </section>
      <div className="assistant-actions">
        <button type="button" onClick={analyzeText}>
          Analyze Text
        </button>
        <button type="button" onClick={logSuggestion}>
          Log Suggestion
        </button>
        <button type="button" onClick={applySuggestion}>
          Apply Local Fields
        </button>
      </div>
    </section>
  );
}

function getAlertStrategy(alertPrefs, matches, alertableCount) {
  const modeLabel = notificationModeLabels[alertPrefs.notificationMode] ?? notificationModeLabels.waitlist;
  const timingLabel = sendTimingLabels[alertPrefs.sendTiming] ?? 'Timing Not Selected';
  const heldCount = Math.max(matches.length - alertableCount, 0);
  const channelCopy =
    alertPrefs.notificationMode === 'local'
      ? 'This stays in your browser for now.'
    : alertPrefs.notificationMode === 'saved'
        ? 'Saved-program reminders can come later after accounts or email consent exist.'
    : 'Beta email alerts can send for high-confidence openings while uncertain signals stay in review.';
  const timingCopy =
    alertPrefs.sendTiming === 'openOnly'
      ? 'program openings'
      : alertPrefs.sendTiming === 'prepOpenDeadline'
        ? 'prep windows, openings, and confirmed deadlines'
        : alertPrefs.sendTiming === 'openAndDeadline'
          ? 'program openings and confirmed deadlines'
          : 'the timing you choose';

  return {
    modeLabel,
    timingLabel,
    sendSummary: `${alertableCount} ${alertableCount === 1 ? 'program is' : 'programs are'} confirmed enough for ${timingCopy}`,
    holdSummary: `${heldCount} ${heldCount === 1 ? 'program still needs' : 'programs still need'} an official check`,
    trustCopy: `${channelCopy} ${
      alertPrefs.sendTiming
        ? `Your timing choice is ${timingLabel.toLowerCase()}, and unconfirmed programs stay out of alerts.`
        : 'Choose a timing preference before treating this as your alert setup.'
    }`,
  };
}

function SourceCheckLog({ opportunity, entries, onSave }) {
  const [draft, setDraft] = useState(() => createSourceCheckDraft());

  useEffect(() => {
    setDraft(createSourceCheckDraft());
  }, [opportunity.id]);

  const updateDraft = (field, value) => {
    setDraft((currentDraft) => ({
      ...currentDraft,
      [field]: value,
    }));
  };

  const saveEntry = (event) => {
    event.preventDefault();
    onSave(opportunity.id, draft);
    setDraft(createSourceCheckDraft());
  };

  return (
    <section className="source-check-log">
      <div className="source-check-heading">
        <div>
          <h3>Source Check Log</h3>
          <p>Record manual checks before deciding whether to update the source fields.</p>
        </div>
        <span>{entries.length} saved</span>
      </div>
      <form className="source-check-form" onSubmit={saveEntry}>
        <label>
          <span>Checked Date</span>
          <input type="date" value={draft.checkedDate} onChange={(event) => updateDraft('checkedDate', event.target.value)} />
        </label>
        <label>
          <span>Result</span>
          <select value={draft.result} onChange={(event) => updateDraft('result', event.target.value)}>
            <option value="No Material Change">No Material Change</option>
            <option value="Application Opened">Application Opened</option>
            <option value="Dates Updated">Dates Updated</option>
            <option value="Eligibility Changed">Eligibility Changed</option>
            <option value="Needs Follow-Up">Needs Follow-Up</option>
          </select>
        </label>
        <label className="source-check-note">
          <span>Check Note</span>
          <textarea value={draft.note} onChange={(event) => updateDraft('note', event.target.value)} />
        </label>
        <button type="submit">Add Source Check</button>
      </form>
      {entries.length ? (
        <div className="source-check-entries" role="list">
          {entries.map((entry) => (
            <article key={entry.id} role="listitem">
              <span>{entry.checkedDate}</span>
              <strong>{entry.result}</strong>
              {entry.reviewDecision ? <em>{entry.reviewDecision}</em> : null}
              <p>{entry.note || 'No Note Added.'}</p>
            </article>
          ))}
        </div>
      ) : (
        <p className="source-check-empty">No Source Checks Logged Yet.</p>
      )}
    </section>
  );
}

function createSourceCheckDraft() {
  return {
    checkedDate: new Date().toISOString().slice(0, 10),
    result: 'No Material Change',
    note: '',
  };
}

function VerificationEditor({ opportunity, onSave, onReset }) {
  const [draft, setDraft] = useState(() => createVerificationDraft(opportunity));

  useEffect(() => {
    setDraft(createVerificationDraft(opportunity));
  }, [opportunity]);

  const updateDraft = (field, value) => {
    setDraft((currentDraft) => ({
      ...currentDraft,
      [field]: value,
    }));
  };

  const saveDraft = (event) => {
    event.preventDefault();
    onSave(opportunity.id, draft);
  };

  return (
    <form className="verification-editor" onSubmit={saveDraft}>
      <div className="verification-editor-heading">
        <div>
          <h3>Verification Edit</h3>
          <p>
            Save local source updates after checking the official page. This changes your prototype view only.
          </p>
        </div>
        {opportunity.hasLocalVerificationEdit ? <span>Local Edit Saved</span> : <span>Base Record</span>}
      </div>
      <div className="verification-form-grid">
        <label>
          <span>Official URL</span>
          <input value={draft.url} onChange={(event) => updateDraft('url', event.target.value)} />
        </label>
        <label>
          <span>Previous URL</span>
          <input value={draft.previousUrl} onChange={(event) => updateDraft('previousUrl', event.target.value)} />
        </label>
        <label>
          <span>Open Window</span>
          <input value={draft.openDate} onChange={(event) => updateDraft('openDate', event.target.value)} />
        </label>
        <label>
          <span>Deadline</span>
          <input value={draft.deadline} onChange={(event) => updateDraft('deadline', event.target.value)} />
        </label>
        <label>
          <span>Last Checked</span>
          <input type="date" value={draft.lastChecked} onChange={(event) => updateDraft('lastChecked', event.target.value)} />
        </label>
        <label>
          <span>Confidence</span>
          <select value={draft.confidence} onChange={(event) => updateDraft('confidence', event.target.value)}>
            {Object.keys(confidenceLabels).map((confidence) => (
              <option key={confidence} value={confidence}>
                {confidenceLabels[confidence]}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>Status</span>
          <select value={draft.status} onChange={(event) => updateDraft('status', event.target.value)}>
            {Object.keys(statusLabels).map((statusOption) => (
              <option key={statusOption} value={statusOption}>
                {statusLabels[statusOption]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="verification-note-field">
        <span>Source Note</span>
        <textarea value={draft.sourceNote} onChange={(event) => updateDraft('sourceNote', event.target.value)} />
      </label>
      <div className="verification-editor-actions">
        <button type="submit">Save Local Verification</button>
        {opportunity.hasLocalVerificationEdit ? (
          <button type="button" onClick={() => onReset(opportunity.id)}>
            Reset local edit
          </button>
        ) : null}
      </div>
    </form>
  );
}

function createVerificationDraft(opportunity) {
  return {
    url: opportunity.url ?? '',
    previousUrl: opportunity.previousUrl ?? '',
    openDate: opportunity.openDate ?? '',
    deadline: opportunity.deadline ?? '',
    lastChecked: opportunity.lastChecked ?? '',
    confidence: opportunity.confidence ?? 'needsReview',
    status: opportunity.status ?? 'verifyManually',
    sourceNote: opportunity.sourceNote ?? '',
  };
}

function BookmarkIcon({ filled }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" focusable="false">
      <path d="M4 2.5C4 1.7 4.7 1 5.5 1h5c.8 0 1.5.7 1.5 1.5V15l-4-2.4L4 15V2.5Z" />
      {!filled ? <path className="bookmark-cutout" d="M5.5 2.4h5c.1 0 .2.1.2.2v10L8 11 5.3 12.6v-10c0-.1.1-.2.2-.2Z" /> : null}
    </svg>
  );
}

function VerifiedIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" focusable="false">
      <path d="M8 1.3 9.6 2.6l2.1-.2.6 2 1.8 1.1-.8 1.9.8 1.9-1.8 1.1-.6 2-2.1-.2L8 13.5l-1.6-1.3-2.1.2-.6-2-1.8-1.1.8-1.9-.8-1.9 1.8-1.1.6-2 2.1.2L8 1.3Z" />
      <path className="verified-icon-check" d="M7.1 9.7 4.9 7.5l.9-.9 1.3 1.3 3.1-3.3.9.8-4 4.3Z" />
    </svg>
  );
}

function StatusItem({ label, value, tone = 'neutral' }) {
  const accessibleText = label ? `${label}: ${value}` : value;
  return (
    <span className={`status-item status-item-${tone}`} aria-label={accessibleText} title={accessibleText}>
      <strong>{value}</strong>
    </span>
  );
}

function formatDisplayLabel(value) {
  const labelMap = {
    'Software engineering': 'Software Engineering',
    'Product engineering': 'Product Engineering',
    'Open source': 'Open Source',
    'Big tech': 'Big Tech',
    'Insight program': 'Insight Program',
    'Women in tech': 'Women in Tech',
    'Diversity in tech': 'Diversity in Tech',
    'Production engineering': 'Production Engineering',
    'Civic tech': 'Civic Tech',
    'Public interest tech': 'Public Interest Tech',
    'Virtual experience': 'Virtual Experience',
    'Career exploration': 'Career Exploration',
    'AI projects': 'AI Projects',
    'Nontraditional backgrounds': 'Nontraditional Backgrounds',
    'Early-career': 'Early-Career',
    'Project building': 'Project Building',
    'Professional development': 'Professional Development',
    'Interview prep': 'Interview Prep',
    'Technical training': 'Technical Training',
    'Python basics': 'Python Basics',
    'Portfolio project': 'Portfolio Project',
    'Career prep': 'Career Prep',
    'Internship matching': 'Internship Matching',
    'Underrepresented students': 'Underrepresented Students',
    'Computer science': 'Computer Science',
    'Career exposure': 'Career Exposure',
    'Research conference': 'Research Conference',
    'CS research': 'CS Research',
    'Women in computing': 'Women in Computing',
    'Career events': 'Career Events',
    'Black CS students': 'Black CS Students',
    'Latinx CS students': 'Latinx CS Students',
    'Career fairs': 'Career Fairs',
    'Graduate school prep': 'Graduate School Prep',
    'Women in STEM': 'Women in STEM',
    'Discovery Program': 'Discovery Program',
    'Conference / Travel Funding': 'Conference / Travel Funding',
    'Startup / VC Fellowship': 'Startup / VC Fellowship',
    'Full-Time Alternative': 'Full-Time Alternative',
    'Scholarship / Funding': 'Scholarship / Funding',
    'Community / Prep Program': 'Community / Prep Program',
    'All class years': 'All Class Years',
    'Paid program': 'Paid Program',
    'Paid placement': 'Paid Placement',
    'Paid fellowship': 'Paid Fellowship',
    'Travel support': 'Travel Support',
    'Host-site dependent': 'Host-Site Dependent',
    'Scholarship': 'Scholarship',
    'Stipend': 'Stipend',
    'Free': 'Free',
    'Varies': 'Varies',
    high: 'High',
    medium: 'Medium',
    needs_review: 'Needs Review',
    pending_review: 'Pending Review',
    candidate: 'Candidate',
    verified: 'Verified',
    added: 'Added',
    monitored: 'Monitored',
    accepted: 'Accepted',
    rejected: 'Rejected',
    scheduled_research: 'Scheduled Research',
    maintainer_research: 'Maintainer Research',
    student_suggestion: 'Student Suggestion',
    trusted_list: 'Trusted List',
    source_change: 'Source Change',
    deadline: 'Deadline',
  };

  return labelMap[value] ?? value;
}

function cleanText(value) {
  return String(value ?? '').replace(/\s+/g, ' ').trim();
}

function getDisplayHost(value) {
  try {
    return new URL(value).hostname.replace(/^www\./, '') || '-';
  } catch {
    return '-';
  }
}

function Shortlist({ items, onSelect }) {
  return (
    <section className="shortlist">
      <div className="panel-heading">
        <span>Saved</span>
        <h2>{items.length ? `${items.length} Saved` : 'Saved Programs'}</h2>
      </div>
      {items.length ? (
        items.map((item) => {
          const signal = getMonitorSignal(item);

          return (
            <button key={item.id} type="button" onClick={() => onSelect(item.id)}>
              <span>{item.name}</span>
              <em>{signal.actionLabel}</em>
              <small>{item.openDate}</small>
            </button>
          );
        })
      ) : (
        <p>Bookmark programs to compare next steps and opening windows.</p>
      )}
    </section>
  );
}

function EmptyState({ onReset }) {
  return (
    <div className="empty-state">
      <h3>No Opportunities Match Those Filters.</h3>
      <p>Try a broader class year, opportunity type, or status.</p>
      <button type="button" onClick={onReset}>
        Clear Filters
      </button>
    </div>
  );
}

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    logClientIssue('react_render', error, {
      componentStack: info?.componentStack || '',
      view: getClientViewLabel(),
    });
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="app-error-boundary">
          <section>
            <span>ApplyFirst</span>
            <h1>This page needs a quick refresh.</h1>
            <p>Your saved workspace is still available. Reload to return to the opportunity library.</p>
            <button type="button" onClick={() => window.location.reload()}>Reload ApplyFirst</button>
          </section>
        </main>
      );
    }

    return this.props.children;
  }
}

const linkSessionKey = 'applyfirst-link-session';
const rememberedKey = 'applyfirst-remembered';
const signOutKey = 'applyfirst-signed-out';
const tabExpiresKey = 'applyfirst-tab-expires';
const isLinkSession = value => /^AFS-[A-F0-9]{64}$/.test(value);

function RememberDevice({ checked, onChange, disabled }) {
  return <label className="remember-device">
    <input type="checkbox" checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)} />
    <span>Remember this device for 30 days<small>Leave unchecked on shared devices.</small></span>
  </label>;
}

function clearWorkspaceCache() {
  try {
    for (const key of [accessStorageKey, accessCodeStorageKey, savedStorageKey, alertStorageKey,
      waitlistStorageKey, contributionStorageKey, onboardingStorageKey, betaAlertSetupStorageKey,
      betaOutcomeStorageKey]) window.localStorage.removeItem(key);
    for (const key of [linkSessionKey, tabExpiresKey, deliveryEntryStorageKey, analyticsSessionStorageKey]) {
      window.sessionStorage.removeItem(key);
    }
  } catch { /* The in-memory workspace is still discarded. */ }
}

function remembered() {
  try { return window.localStorage.getItem(rememberedKey) === 'yes'; } catch { return false; }
}

function tabEntry({ session, expiresAt }, signupEmail = '') {
  if (!isLinkSession(session)) throw new Error('Missing session');
  const expires = expiresAt || Date.now() + 12 * 3600000;
  try {
    window.sessionStorage.setItem(linkSessionKey, session);
    window.sessionStorage.setItem(tabExpiresKey, String(expires));
  } catch { /* Memory-only visit. */ }
  return { session, expires, signupEmail };
}

function initialInvitation() {
  // Retire local credentials from earlier releases. Never restore access from
  // a permanent invite code left on a shared browser.
  try {
    if (window.localStorage.getItem(accessCodeStorageKey)) clearWorkspaceCache();
  } catch { /* Storage is optional. */ }
  if (isPrivacyViewRequested() || isCleanCaptureMode()) return {};
  const fragment = window.location.hash;
  if (fragment === '#recover') return { requesting: true };
  if (/^#(?:invite|recover)=/.test(fragment)) {
    const recovery = fragment.startsWith('#recover=');
    const token = fragment.slice(fragment.indexOf('=') + 1);
    window.history.replaceState(null, '', window.location.pathname);
    return /^[a-f0-9]{64}$/.test(token) ? { token, recovery } : { invalid: true, recovery };
  }
  try {
    const session = window.sessionStorage.getItem(linkSessionKey);
    const expires = Number(window.sessionStorage.getItem(tabExpiresKey));
    if (isLinkSession(session) && (!expires || expires > Date.now())) return { session, expires };
  } catch { /* A blocked storage API only affects reloads. */ }
  return remembered() ? { restoring: true } : {};
}

function RecoveryRequest({ base, onCancel }) {
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [status, setStatus] = useState('idle');
  const [reset, setReset] = useState(0);
  const submit = async event => {
    event.preventDefault();
    if (!token || status === 'sending') return;
    setStatus('sending');
    try {
      await postJson(base + '/recovery/request', { email: email.trim(), turnstileToken: token });
      setStatus('sent');
    } catch {
      setToken('');
      setReset(value => value + 1);
      setStatus('error');
    }
  };
  return (
    <main className="invite-entry">
      <section className="landing-panel" aria-labelledby="recovery-title">
        <div className="brand"><ApplyFirstMark /><strong>ApplyFirst</strong></div>
        <h1 id="recovery-title">{status === 'sent' ? 'Check your inbox' : 'Return to your workspace'}</h1>
        {status === 'sent' ? (
          <p role="status">If this address matches an existing workspace, we’ll email you a link. Open it on the device you want to use within 15 minutes. Check spam or try again in a few minutes.</p>
        ) : (
          <form className="invite-form" onSubmit={submit}>
            <p>Use the email address that received your original invitation. Your saved programs and alert settings will stay the same.</p>
            <label>Email address<input type="email" required maxLength={180} autoComplete="email"
              value={email} disabled={status === 'sending'} onChange={event => setEmail(event.target.value)} /></label>
            {import.meta.env.DEV && (!base || !turnstileSiteKey)
              ? <p className="form-helper">Local preview only. Email delivery is disabled.</p>
              : <TurnstileVerification action="recovery" onTokenChange={setToken} resetKey={reset} />}
            {status === 'error' && <p role="alert">We couldn’t request a link. Please retry verification.</p>}
            <button type="submit" disabled={!base || !token || status === 'sending'}>
              {status === 'sending' ? 'Requesting…' : 'Email me a workspace link'}
            </button>
          </form>
        )}
        <button className="button secondary" onClick={onCancel}>Back to invite code</button>
      </section>
    </main>
  );
}

function InvitationEntry() {
  const [entry, setEntry] = useState(initialInvitation);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(false);
  const [remember, setRemember] = useState(false);
  const base = getWorkerBaseUrl(watchEndpoint);
  const restore = entry.restoring;
  useEffect(() => {
    if (!restore) return;
    let cancelled = false;
    postJson('/api/device', { action: 'restore' }).then(result => {
      if (!cancelled) setEntry({ ...tabEntry(result), restored: true });
    }).catch(error => {
      if (cancelled) return;
      if (error.status === 403) {
        clearWorkspaceCache();
        try { window.localStorage.removeItem(rememberedKey); } catch { /* Storage disabled. */ }
        setEntry({ invalid: true });
      } else setEntry({ restoreFailed: true });
    });
    return () => { cancelled = true; };
  }, [restore]);
  useEffect(() => {
    function syncExit(event) {
      if (event.key !== signOutKey) return;
      clearWorkspaceCache();
      setEntry({});
    }
    window.addEventListener('storage', syncExit);
    return () => window.removeEventListener('storage', syncExit);
  }, []);
  useEffect(() => {
    // Pasting a second link on the same page may navigate only the fragment.
    const handleFragment = () => {
      if (/^#(?:invite=|recover=)/.test(window.location.hash)) window.location.reload();
      else if (window.location.hash === '#recover') setEntry({ requesting: true });
      else setEntry(current => current.requesting ? initialInvitation() : current);
    };
    window.addEventListener('hashchange', handleFragment);
    return () => window.removeEventListener('hashchange', handleFragment);
  }, []);
  useEffect(() => {
    if (entry.manual) document.querySelector('#beta-access input')?.focus();
  }, [entry.manual]);
  const leave = async (expired) => {
    const accessCode = entry.session || entry.pendingLogout;
    if (!accessCode && !entry.restoreFailed && !entry.logoutFailed) {
      setEntry({ manual: true });
      return;
    }
    const persistent = remembered() || entry.persistent;
    clearWorkspaceCache();
    setRemember(false);
    if (expired) {
      setEntry(persistent && !entry.restored ? { restoring: true } : { invalid: true });
      return;
    }
    setEntry({ signingOut: true });
    try {
      window.localStorage.removeItem(rememberedKey);
      window.localStorage.setItem(signOutKey, crypto.randomUUID());
    } catch { /* Revocation on the server still applies. */ }
    try {
      const result = persistent
        ? await postJson('/api/device', { action: 'logout', accessCode })
        : await postJson(base + '/invitations/logout', { accessCode });
      if (!result.ok) throw new Error('Sign out failed');
      setEntry({ manual: true });
    } catch {
      setEntry({ logoutFailed: true, pendingLogout: accessCode, persistent });
    }
  };
  useEffect(() => {
    if (!entry.session || !entry.expires) return;
    const expire = () => {
      if (Date.now() >= entry.expires) {
        clearWorkspaceCache();
        setEntry(remembered() ? { restoring: true } : { invalid: true });
      }
    };
    const timer = setTimeout(expire, Math.max(0, entry.expires - Date.now()) + 25);
    window.addEventListener('pageshow', expire);
    return () => { clearTimeout(timer); window.removeEventListener('pageshow', expire); };
  }, [entry.session, entry.expires]);
  const signIn = async (action, credentials, options) => {
    const useDevice = options.remember || remembered();
    if (options.remember) {
      // Check storage availability before consuming a single use link.
      window.localStorage.getItem(rememberedKey);
    }
    const routes = { code: '/devices/code', recovery: '/recovery/redeem', invitation: '/invitations/redeem' };
    const result = useDevice
      ? await postJson('/api/device', { action, ...credentials, remember: options.remember })
      : await postJson(base + routes[action], credentials);
    if (!isLinkSession(result.session)) throw new Error('Missing session');
    clearWorkspaceCache();
    try {
      if (options.remember) window.localStorage.setItem(rememberedKey, 'yes');
      else window.localStorage.removeItem(rememberedKey);
      if (useDevice) window.localStorage.setItem(signOutKey, crypto.randomUUID());
    } catch { /* Memory-only visit. */ }
    setEntry({ ...tabEntry(result, options.signupEmail), persistent: options.remember, firstInvitation: action === 'invitation' });
  };
  const redeem = async () => {
    if (busy || !entry.token) return;
    setBusy(true);
    setRetry(false);
    try {
      if (!base) throw new Error('Missing endpoint');
      await signIn(entry.recovery ? 'recovery' : 'invitation', { token: entry.token }, { remember });
    } catch (error) {
      if (error.status === 410) setEntry({ invalid: true, recovery: entry.recovery });
      else setRetry(true);
    } finally {
      setBusy(false);
    }
  };
  if (restore || entry.signingOut) return <main className="invite-entry"><p role="status">
    {restore ? 'Opening your workspace…' : 'Signing out…'}
  </p></main>;
  if (entry.logoutFailed || entry.restoreFailed) return (
    <main className="invite-entry"><section className="landing-panel">
      <h1>{entry.logoutFailed ? 'Sign out incomplete' : 'Couldn’t reach your workspace'}</h1>
      <p role="alert">{entry.logoutFailed
        ? 'Your workspace is hidden. Reconnect and retry to finish signing out on this device.'
        : 'Check your connection and try again.'}</p>
      {entry.restoreFailed && <button className="button primary" onClick={() => setEntry({ restoring: true })}>Retry</button>}
      <button className="button secondary" onClick={() => leave(false)}>{entry.logoutFailed ? 'Retry sign out' : 'Sign out'}</button>
    </section></main>
  );
  if (entry.requesting) return <RecoveryRequest base={base} onCancel={() => {
    window.history.replaceState(null, '', window.location.pathname);
    leave(false);
  }} />;
  if (!entry.token && !entry.invalid) {
    return <App key={entry.session ? 'linked' : 'standard'} linkSession={entry.session}
      onExit={leave} onSignIn={signIn} signupEmail={entry.signupEmail} firstInvitation={entry.firstInvitation} />;
  }
  return (
    <main className="invite-entry">
      <section className="landing-panel" aria-labelledby="invitation-title">
        <div className="brand"><ApplyFirstMark /><strong>ApplyFirst</strong></div>
        <h1 id="invitation-title">{entry.invalid ? 'This link is unavailable' : entry.recovery ? 'Welcome back' : 'Welcome to ApplyFirst'}</h1>
        <p>{entry.invalid
          ? 'Request another link for an existing workspace or use the code in your original invitation.'
          : entry.recovery ? 'Continue on this device with your saved programs and existing alert settings.'
          : 'Review your interests and choose which email alerts to receive. Opening your workspace won’t turn alerts on.'}</p>
        {retry && <p role="alert">We couldn’t open your link. Try again or use your code.</p>}
        {entry.invalid && <a className="button secondary" href="#recover">Request another workspace link</a>}
        {!entry.invalid && <RememberDevice checked={remember} onChange={setRemember} disabled={busy} />}
        {!entry.invalid && <button className="button primary" disabled={busy} onClick={redeem}>
          {busy ? 'Opening…' : entry.recovery ? 'Open my workspace' : 'Continue to My Focus'}
        </button>}
        <button className={entry.invalid ? 'button primary' : 'button secondary'} disabled={busy}
          onClick={() => leave(false)}>Enter invite code</button>
      </section>
    </main>
  );
}

const rootElement = document.getElementById('root');
const appRoot = rootElement._applyFirstRoot ?? createRoot(rootElement);

rootElement._applyFirstRoot = appRoot;
appRoot.render(
  <AppErrorBoundary>
    <InvitationEntry />
  </AppErrorBoundary>,
);
