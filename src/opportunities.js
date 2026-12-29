import { akunaForms, confirmationKey, prepIntakes } from './confirmed-watch.js';
import { exploreId } from './explore.js';

export const statusLabels = {
  open: 'Open Now',
  watching: 'Monitoring',
  expectedSoon: 'Opening Soon',
  deadlineSoon: 'Deadline Soon',
  closed: 'Closed',
  verifyManually: 'Needs Confirmation',
};

export const confidenceLabels = {
  high: 'High Confidence',
  medium: 'Medium Confidence',
  needsReview: 'Needs Confirmation',
};

export const verificationLabels = {
  verified: 'Confirmed',
  watchOnly: 'Prep Only',
  needsReview: 'Needs Confirmation',
};

export const priorityLabels = {
  high: 'Recommended',
  watch: 'Recommended',
  foundation: 'Prep Resource',
};

export const alertReadinessLabels = {
  openNow: 'Apply Now',
  opensSoon: 'Prepare Now',
  watching: 'Watch for Opening',
  deadlineSoon: 'Deadline Soon',
  verify: 'Needs Confirmation',
  prepare: 'Prepare Now',
};

export const filterOptions = {
  roleTracks: ['Software Engineering', 'Product Management', 'Design', 'Quant / Finance', 'Access & Prep'],
  priorities: Object.keys(priorityLabels),
  verification: Object.keys(verificationLabels),
  categories: [
    'Applied AI Experience',
    'Discovery Program',
    'Winternship',
    'Fellowship',
    'Startup / VC Fellowship',
    'Full-Time Alternative',
    'Scholarship / Funding',
    'Conference / Travel Funding',
    'Community / Prep Program',
  ],
  classYears: ['Freshman', 'Sophomore', 'All class years'],
  timing: ['Winter', 'Spring', 'Summer', 'Fall', 'Rolling', 'To Be Announced'],
  status: Object.keys(statusLabels),
};

export function getOpportunityTracks(opportunity) {
  const signal = [
    opportunity.name,
    opportunity.organization,
    opportunity.category,
    opportunity.why,
    opportunity.prep,
    ...opportunity.tags,
  ]
    .join(' ')
    .toLowerCase();

  const tracks = new Set();

  if (signal.match(/\bproduct\b|\bpm\b|lifecycle|prototype|customer/)) {
    tracks.add('Product Management');
  }

  if (signal.match(/\bdesign\b|\bdesigner\b|\bdesigners\b|\bux\b|\bui\b|\bwireframe\b|\bwireframes\b|user research|product validation/)) {
    tracks.add('Design');
  }

  if (signal.match(/quant|trading|finance|fintech|wall street|investment banking|banking|citadel|jane street|virtu/)) {
    tracks.add('Quant / Finance');
  }

  if (signal.match(/software|engineering|developer|technical|code|coding|open source|computer science|web|\bai\b|artificial intelligence|cybersecurity|data/)) {
    tracks.add('Software Engineering');
  }

  if (
    signal.match(/scholarship|conference|community|mentorship|career prep|interview prep|training|resource|fellowship/)
  ) {
    tracks.add('Access & Prep');
  }

  return tracks.size ? Array.from(tracks) : ['Access & Prep'];
}

const repeatedProgramIds = new Set([
  'microsoft-explore-watch',
  'linkedin-first-play',
  'nvidia-ignite',
  'uber-career-prep',
  'palantir-launch-spring-program',
  'palantir-american-tech-fellowship',
  'jane-street-fttp-watch',
  'virtu-womens-winternship-watch',
  'google-summer-of-code',
  'outreachy',
  'mlh-open-source-fellowship',
  'mlh-software-engineering-fellowship',
  'mlh-web3-engineering-fellowship',
  'mlh-production-engineering-fellowship',
  'coding-it-forward-fellowship',
  'new-technologists-academy',
  'basta-code2career',
  'seo-tech-developer-core',
  'headstart-fellowship-watch',
  'mlt-career-prep',
  'jane-street-see-watch',
  'jane-street-bridge-watch',
  'jane-street-focus-watch',
  'jane-street-in-focus-watch',
  'jane-street-insight-watch',
  'jane-street-jsip-watch',
  'jane-street-preview-watch',
  'jane-street-qtc-watch',
  'jane-street-wise-watch',
  'jane-street-amp-watch',
  'jpmorgan-career-ed-you-watch',
  'jpmorgan-code-for-good',
  'bloomberg-nextgen-leadership-summit',
  'capital-one-analyst-summit',
  'capital-one-tech-summit',
  'capital-one-product-summit',
  'capital-one-analyst-early-internship',
  'citadel-discover-watch',
  'break-through-tech-ai-program',
  'break-through-tech-sprinternship',
]);

export function getSourceSignal(opportunity) {
  const sourceText = `${opportunity.sourceNote} ${opportunity.tags.join(' ')}`.toLowerCase();
  const sourceNames = [];

  if (sourceText.includes('underclassmen')) {
    sourceNames.push('zapplyjobs');
  }

  if (
    sourceText.includes('luisa') ||
    sourceText.includes('repo section') ||
    sourceText.includes('fellowship section') ||
    sourceText.includes('opportunity-list')
  ) {
    sourceNames.push('LuisaE');
  }

  if (sourceText.includes('official')) {
    sourceNames.push('official source');
  }

  const sourceCount = repeatedProgramIds.has(opportunity.id) ? Math.max(sourceNames.length, 2) : Math.max(sourceNames.length, 1);

  return {
    count: sourceCount,
    label: sourceCount > 1 ? `Seen in ${sourceCount} sources` : 'Single discovery source',
  };
}

export function getVerificationState(opportunity) {
  if (opportunity.confidence === 'high' && opportunity.lastChecked) {
    return 'verified';
  }

  if (opportunity.confidence === 'needsReview' || opportunity.status === 'verifyManually') {
    return 'needsReview';
  }

  return 'watchOnly';
}

function hasActionableTimingValue(value) {
  if (!value) {
    return false;
  }

  const nonActionablePatterns = [
    /\bwatch\b/i,
    /\bverify\b/i,
    /\bvar(?:y|ies)\b/i,
    /\bclosed\b/i,
    /\bnot (?:yet )?(?:been )?(?:posted|listed|available|live)\b/i,
    /\bnot (?:yet )?(?:been )?announced\b/i,
    /\bno .*\bdeadline\b/i,
    /\bwill reopen\b/i,
    /\binterest route\b/i,
    /\bunknown\b/i,
  ];

  return !nonActionablePatterns.some((pattern) => pattern.test(value));
}

export function canUseLiveTiming(opportunity, readiness = getMonitoringReadiness(opportunity)) {
  return readiness.blockers.length === 1 && readiness.blockers[0] === 'Current cycle timing' &&
    opportunity.status === 'watching' && opportunity.deliveryEnabled !== false &&
    opportunity.confidence === 'high' && Boolean(opportunity.statusReviewedAt) &&
    !opportunity.requiresConfirmation && Boolean(opportunity.eligibilitySummary) &&
    opportunity.liveTimingEligible === true;
}

export function getMonitoringReadiness(opportunity) {
  const missing = [];
  const hasOfficialUrl = opportunity.url?.startsWith('https://');
  const hasCheckedDate = Boolean(opportunity.lastChecked);
  const hasActionableWindow = hasActionableTimingValue(opportunity.openDate);
  const hasDeadline = hasActionableTimingValue(opportunity.deadline);
  const verificationState = getVerificationState(opportunity);
  const monitorSignal = getMonitorSignal(opportunity);
  const sendsUsefulAlerts = Boolean(opportunity.requiresConfirmation && confirmationKey(opportunity.id)) ||
    !['Scholarship / Funding', 'Conference / Travel Funding', 'Community / Prep Program'].includes(
    opportunity.category,
  );

  if (!hasOfficialUrl) {
    missing.push('Official URL');
  }

  if (!hasCheckedDate) {
    missing.push('Last checked date');
  }

  const conditionalExplore = opportunity.id === exploreId && opportunity.requiresConfirmation && opportunity.status === 'watching';
  if (!conditionalExplore && !hasActionableWindow && !hasDeadline && !(akunaForms.has(opportunity.id) &&
      opportunity.requiresConfirmation && opportunity.status === 'open')) {
    missing.push('Current cycle timing');
  }

  if (verificationState !== 'verified') {
    missing.push('Official verification');
  }

  const blockers = [...missing];
  if (!sendsUsefulAlerts) blockers.push('Category excluded');
  if (!['openNow', 'opensSoon', 'deadlineSoon', 'watching'].includes(monitorSignal.alertReadiness)) {
    blockers.push('Signal ' + monitorSignal.alertReadiness);
  }
  const alertable = blockers.length === 0;

  return {
    alertable,
    blockers,
    status: alertable ? (conditionalExplore || prepIntakes.has(opportunity.id) ? 'Conditional Watch' : 'Monitoring Ready') : missing.length <= 2 ? 'Needs Setup' : 'Needs Confirmation',
    missing,
  };
}

export function getVerificationPriority(opportunity) {
  const monitorSignal = getMonitorSignal(opportunity);
  const readiness = getMonitoringReadiness(opportunity);
  const tracks = getOpportunityTracks(opportunity);
  const underclassmenFit =
    opportunity.classYears.includes('Freshman') || opportunity.classYears.includes('Sophomore');
  const hasCurrentTiming = hasActionableTimingValue(opportunity.openDate);
  const sourceSignal = getSourceSignal(opportunity);
  let score = 0;

  if (monitorSignal.priority === 'high') {
    score += 40;
  }

  if (underclassmenFit) {
    score += 24;
  }

  if (tracks.includes('Software Engineering')) {
    score += 10;
  }

  if (tracks.includes('Product Management') || tracks.includes('Quant / Finance')) {
    score += 8;
  }

  if (sourceSignal.count > 1) {
    score += 8;
  }

  if (!hasCurrentTiming) {
    score += 6;
  }

  if (readiness.status === 'Needs Confirmation') {
    score += 12;
  }

  if (opportunity.status === 'verifyManually') {
    score += 10;
  }

  return {
    score,
    label: score >= 78 ? 'Verify First' : score >= 54 ? 'Verify Next' : 'Backlog',
    reason: underclassmenFit
      ? 'Underclassmen-facing record with alert value once official timing is confirmed.'
      : monitorSignal.priority === 'foundation'
      ? 'Prep resource; verify after higher-leverage application programs.'
        : 'Useful record, but lower urgency than underclassmen-first programs.',
  };
}

export function getSourceUpdatePlan(opportunity) {
  const readiness = getMonitoringReadiness(opportunity);
  const monitorSignal = getMonitorSignal(opportunity);
  const hasSpecificTiming = hasActionableTimingValue(opportunity.openDate);
  const needsOfficialCycleCheck = readiness.missing.includes('Official verification');
  const needsTimingCheck = readiness.missing.includes('Current cycle timing');
  const checkCadence =
    monitorSignal.alertReadiness === 'openNow' || monitorSignal.alertReadiness === 'deadlineSoon'
      ? 'Daily until deadline is confirmed'
      : monitorSignal.alertReadiness === 'opensSoon'
        ? 'Twice weekly during the expected opening window'
        : needsOfficialCycleCheck || needsTimingCheck
          ? 'Weekly until the official cycle page is clear'
          : 'Monthly until the next expected season';
  const watchedPage = opportunity.url;
  const changeSignals = [
    'Application, apply, deadline, eligibility, or program-year language changes',
    hasSpecificTiming ? 'Opening or deadline date changes from the current record' : 'A new current-cycle date appears',
    needsOfficialCycleCheck ? 'Official page confirms the program still exists this cycle' : 'Official source confirms no material change',
  ];

  return {
    watchedPage,
    checkCadence,
    changeSignals,
    nextCheck: needsOfficialCycleCheck
      ? 'Verify official cycle before treating this as alert-ready'
      : needsTimingCheck
        ? 'Confirm current opening window or deadline'
        : monitorSignal.alertReadiness === 'openNow'
          ? 'Confirm application is still open before alerting'
          : 'Refresh during the next scheduled source pass',
    alertTrigger:
      monitorSignal.alertReadiness === 'openNow'
        ? 'Send only after official page confirms applications are open'
        : monitorSignal.alertReadiness === 'deadlineSoon'
          ? 'Send only after official deadline is confirmed'
          : 'Send only when a verified open date, deadline, or application page changes',
  };
}

export function getMonitorSignal(opportunity) {
  const tracks = getOpportunityTracks(opportunity);
  const highLeverageCategory = [
    'Discovery Program',
    'Winternship',
    'Fellowship',
    'Startup / VC Fellowship',
    'Full-Time Alternative',
  ].includes(opportunity.category);
  const underclassmenFit =
    opportunity.classYears.includes('Freshman') || opportunity.classYears.includes('Sophomore');
  const foundationOnly = ['Scholarship / Funding', 'Conference / Travel Funding', 'Community / Prep Program'].includes(
    opportunity.category,
  );

  let priority = 'watch';

  if (underclassmenFit && highLeverageCategory) {
    priority = 'high';
  }

  if (foundationOnly) {
    priority = 'foundation';
  }

  let alertReadiness = 'prepare';

  if (opportunity.status === 'open') {
    alertReadiness = opportunity.confidence === 'needsReview' ? 'verify' : 'openNow';
  } else if (opportunity.status === 'expectedSoon') {
    alertReadiness = opportunity.confidence === 'needsReview' ? 'verify' : 'opensSoon';
  } else if (opportunity.status === 'deadlineSoon') {
    alertReadiness = opportunity.confidence === 'needsReview' ? 'verify' : 'deadlineSoon';
  } else if (opportunity.status === 'verifyManually' || opportunity.confidence === 'needsReview') {
    alertReadiness = 'verify';
  } else if (opportunity.status === 'watching') {
    alertReadiness = 'watching';
  }

  return {
    priority,
    priorityLabel: priorityLabels[priority],
    alertReadiness,
    alertReadinessLabel: alertReadinessLabels[alertReadiness],
    actionLabel: alertReadinessLabels[alertReadiness],
    sourceSignal: getSourceSignal(opportunity),
    tracks,
    nextAction:
      alertReadiness === 'openNow'
        ? 'Check the official page and apply as soon as your materials are ready.'
        : alertReadiness === 'opensSoon'
          ? 'Get materials ready now and watch the official page for the opening window.'
          : alertReadiness === 'deadlineSoon'
            ? 'Prioritize this now: confirm the deadline and submit before the window closes.'
        : alertReadiness === 'verify'
          ? 'Verify the official page before sending public alerts or relying on the date.'
          : alertReadiness === 'watching'
          ? 'Keep this program on your radar and refresh the official source on the next verification pass.'
            : 'Prepare resume, portfolio, and short application stories before the opening window.',
  };
}

export const opportunities = [
  {
    status: 'open',
    confidence: 'high',
    detailBasis: 'Official program and application review, December 28, 2026.',
    deliveryEnabled: false,
    requiresConfirmation: false,
    discoveryScope: 'reference',
    classYears: [],
    timing: 'Spring',
    openDate: 'December 17, 2026',
    previousUrl: '',
    category: 'Fellowship',
    deadline: 'January 10, 2027, end of day Anywhere on Earth (AoE)',
    tags: ['AI safety', 'Research fellowship'],
    id: 'mats-summer-2027',
    closesAt: '2027-01-11T12:00Z',
    manualOpenUntil: '2027-01-01T01:06:00Z',
    organization: 'MATS',
    name: 'MATS Research Fellowship — Summer 2027',
    url: 'https://www.matsprogram.org/program/summer-2027',
    applicationUrl: 'https://www.matsprogram.org/apply',
    location: 'Berkeley, London or limited Washington DC pilot',
    programDuration: 'June 1–August 20, 2027',
    weeklyCommitment: '40 hours per week',
    audienceLabel: 'Aspiring AI safety researchers',
    eligibilitySummary: 'Select research tracks that match your experience and mentor requirements. Full-time availability required. Senior fellowships have separate terms.',
    funding: '$6,400 per month plus housing, meals and travel',
    description: 'Conduct mentored AI safety research over twelve weeks.',
    sourceNote: 'The Summer 2027 applicant page now explicitly confirms Stage 1 is open. Use the general application, not the mentor form.',
    editionReviewed: true,
    lastChecked: '2026-12-28',
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
    why: 'Conduct mentored AI safety research over twelve weeks.',
    prep: 'Check eligibility and availability for this edition before applying.',
    monitorUrl: 'https://www.matsprogram.org/apply',
  },
  {
    status: 'open',
    confidence: 'high',
    detailBasis: 'Official program and application review, December 28, 2026.',
    deliveryEnabled: false,
    requiresConfirmation: false,
    discoveryScope: 'reference',
    classYears: [],
    timing: 'Spring',
    openDate: 'December 15, 2026',
    previousUrl: '',
    category: 'Applied AI Experience',
    deadline: 'January 8, 2027 at 11:59 PM Anywhere on Earth (AoE)',
    tags: ['AI safety', 'Research', 'Mentorship'],
    id: 'prism-ai-safety-2027-jan',
    closesAt: '2027-01-09T12:00Z',
    manualOpenUntil: '2027-01-01T01:06:00Z',
    organization: 'PRISM',
    name: 'AI Safety Research Fellowship — January 2027',
    url: 'https://prism-research.org/',
    applicationUrl: 'https://airtable.com/appBASJ7ePy9Suyuv/pagdYlcTLf5JsOUcl/form',
    monitorUrl: 'https://prism-research.org/',
    location: 'Remote',
    programDuration: 'January 31–May 23, 2027',
    weeklyCommitment: '20+ hours per week',
    audienceLabel: 'Applicants who meet project prerequisites',
    eligibilitySummary: 'Check each mentor’s prerequisites and attend the weekly team meeting. Rank up to five projects.',
    funding: 'Unpaid',
    description: 'Research AI safety in teams of four or five with a mentor. Priority applications close December 30 at 11:59 PM Anywhere on Earth. Teams may fill early.',
    priorityDeadline: 'December 30, 2026 at 11:59 PM Anywhere on Earth (AoE)',
    sourceNote: 'January 2027 Airtable intake confirms separate priority and final deadlines. Check for team availability.',
    editionReviewed: true,
    lastChecked: '2026-12-28',
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
    why: 'Research AI safety in teams of four or five with a mentor. Priority applications close December 30 at 11:59 PM Anywhere on Earth. Teams may fill early.',
    prep: 'Check eligibility and availability for this edition before applying.',
  },
  {
    status: 'verifyManually',
    confidence: 'needsReview',
    detailBasis: 'Official edition and application destination confirmed. Security check prevented a fresh field review.',
    deliveryEnabled: false,
    requiresConfirmation: false,
    discoveryScope: 'reference',
    classYears: [],
    timing: 'Spring',
    openDate: '',
    previousUrl: '',
    category: 'Discovery Program',
    deadline: 'February 19, 2027',
    tags: ['Quantitative trading', 'Technology'],
    id: 'citadel-securities-spark-2027-london',
    name: 'Spark 2027 — London',
    organization: 'Citadel Securities',
    url: 'https://www.citadelsecurities.com/careers/programs-and-events/citadel-securities-spark/',
    applicationUrl: 'https://www.citadelsecurities.com/careers/programs-and-events/citadel-securities-spark/apply-london/',
    location: 'London',
    programDuration: 'March 30–April 1, 2027',
    audienceLabel: 'London eligibility pending',
    eligibilitySummary: 'Confirm the London eligibility rules. US cohort terms do not establish London eligibility.',
    funding: 'London terms pending',
    description: 'Test a trading strategy in a simulation and get feedback from traders and researchers.',
    sourceNote: 'London review cadence unconfirmed. No published deadline time or zone. Verify terms and intake before release.',
    reviewHold: true,
    actionLabel: 'Check official source',
    editionReviewed: true,
    lastChecked: '2026-12-28',
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
    why: 'Test a trading strategy in a simulation and get feedback from traders and researchers.',
    prep: 'Check eligibility and availability for this edition before applying.',
    monitorUrl: 'https://www.citadelsecurities.com/careers/programs-and-events/citadel-securities-spark/apply-london/',
  },
  {
    status: 'verifyManually',
    confidence: 'needsReview',
    detailBasis: 'Official edition and application destination confirmed. Security check prevented a fresh field review.',
    deliveryEnabled: false,
    requiresConfirmation: false,
    discoveryScope: 'reference',
    classYears: [],
    timing: 'Rolling',
    openDate: '',
    previousUrl: '',
    category: 'Discovery Program',
    deadline: 'February 9, 2027',
    tags: ['Quantitative trading', 'Technology'],
    id: 'citadel-securities-spark-2027-us',
    name: 'Spark 2027 — United States',
    organization: 'Citadel Securities',
    url: 'https://www.citadelsecurities.com/careers/programs-and-events/citadel-securities-spark/',
    applicationUrl: 'https://www.citadelsecurities.com/careers/programs-and-events/citadel-securities-spark/apply/',
    location: 'Miami or New York',
    programDuration: 'March 9–11, 16–18 or 23–25, 2027',
    audienceLabel: 'Second-year quantitative undergraduates',
    eligibilitySummary: 'Second-year quantitative bachelor’s students in good standing at US or Canadian universities, 18+, graduating December 2028–June 2029. Attend all three days.',
    funding: 'Travel stipend and paid accommodation',
    description: 'Test a trading strategy in a simulation and get feedback from traders and researchers.',
    sourceNote: 'US applications reviewed on a rolling basis. No published deadline time or zone. Verify terms and intake before release.',
    reviewHold: true,
    actionLabel: 'Check official source',
    editionReviewed: true,
    lastChecked: '2026-12-28',
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
    why: 'Test a trading strategy in a simulation and get feedback from traders and researchers.',
    prep: 'Check eligibility and availability for this edition before applying.',
    monitorUrl: 'https://www.citadelsecurities.com/careers/programs-and-events/citadel-securities-spark/apply/',
  },
  {
    status: 'verifyManually',
    confidence: 'needsReview',
    detailBasis: 'Official edition and application destination confirmed. Security check prevented a fresh field review.',
    deliveryEnabled: false,
    requiresConfirmation: false,
    discoveryScope: 'reference',
    classYears: [],
    timing: 'Spring',
    openDate: '',
    previousUrl: '',
    category: 'Discovery Program',
    deadline: 'January 29, 2027',
    tags: ['Quantitative trading', 'Technology'],
    id: 'citadel-discover-2027-singapore',
    name: 'Discover Citadel 2027 — Singapore',
    organization: 'Citadel',
    url: 'https://www.citadel.com/careers/programs-and-events/discover-citadel/singapore/',
    applicationUrl: 'https://www.citadel.com/careers/programs-and-events/discover-citadel/singapore/',
    location: 'Singapore, in person',
    programDuration: 'Late February 2027',
    audienceLabel: 'Singapore residents',
    eligibilitySummary: 'Undergraduate, master’s or PhD students aged 18+ residing in Singapore, graduating December 2028–June 2030. Good academic standing required.',
    funding: 'Confirm coverage for this route',
    description: 'Practice interviews, compete in teams and explore quantitative careers.',
    sourceNote: 'Regional dates published without hour or zone. Confirm form access and regional terms before release.',
    reviewHold: true,
    actionLabel: 'Check official source',
    editionReviewed: true,
    lastChecked: '2026-12-28',
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
    why: 'Practice interviews, compete in teams and explore quantitative careers.',
    prep: 'Check eligibility and availability for this edition before applying.',
    monitorUrl: 'https://www.citadel.com/careers/programs-and-events/discover-citadel/singapore/',
  },
  {
    status: 'verifyManually',
    confidence: 'needsReview',
    detailBasis: 'Official edition and application destination confirmed. Security check prevented a fresh field review.',
    deliveryEnabled: false,
    requiresConfirmation: false,
    discoveryScope: 'reference',
    classYears: [],
    timing: 'Spring',
    openDate: '',
    previousUrl: '',
    category: 'Discovery Program',
    deadline: 'February 14, 2027',
    tags: ['Quantitative trading', 'Technology'],
    id: 'citadel-discover-2027-hong-kong',
    name: 'Discover Citadel 2027 — Hong Kong',
    organization: 'Citadel',
    url: 'https://www.citadel.com/careers/programs-and-events/discover-citadel/hong-kong/',
    applicationUrl: 'https://www.citadel.com/careers/programs-and-events/discover-citadel/hong-kong/',
    location: 'Hong Kong, in person',
    programDuration: 'Late March 2027',
    audienceLabel: 'Students at Asian universities',
    eligibilitySummary: 'Undergraduates or master’s students at Asian universities graduating December 2028–December 2030. Check the separate IIT route. Good academic standing required.',
    funding: 'Confirm coverage for this route',
    description: 'Practice interviews, compete in teams and explore quantitative careers.',
    sourceNote: 'Regional dates published without hour or zone. Confirm form access and regional terms before release.',
    reviewHold: true,
    actionLabel: 'Check official source',
    editionReviewed: true,
    lastChecked: '2026-12-28',
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
    why: 'Practice interviews, compete in teams and explore quantitative careers.',
    prep: 'Check eligibility and availability for this edition before applying.',
    monitorUrl: 'https://www.citadel.com/careers/programs-and-events/discover-citadel/hong-kong/',
  },
  {
    status: 'verifyManually',
    confidence: 'needsReview',
    detailBasis: 'Official edition and application destination confirmed. Security check prevented a fresh field review.',
    deliveryEnabled: false,
    requiresConfirmation: false,
    discoveryScope: 'reference',
    classYears: [],
    timing: 'Spring',
    openDate: '',
    previousUrl: '',
    category: 'Discovery Program',
    deadline: 'February 14, 2027',
    tags: ['Quantitative trading', 'Technology'],
    id: 'citadel-discover-2027-india',
    name: 'Discover Citadel 2027 — India to Hong Kong',
    organization: 'Citadel',
    url: 'https://www.citadel.com/careers/programs-and-events/discover-citadel/apply-india/',
    applicationUrl: 'https://www.citadel.com/careers/programs-and-events/discover-citadel/apply-india/',
    location: 'Hong Kong, in person',
    programDuration: 'Late March 2027',
    audienceLabel: 'IIT undergraduates',
    eligibilitySummary: 'IIT undergraduates aged 18+ graduating December 2028 or later. Use the India application for the Hong Kong event. Good academic standing required.',
    funding: 'Confirm coverage for this route',
    description: 'Practice interviews, compete in teams and explore quantitative careers.',
    sourceNote: 'Regional dates published without hour or zone. Confirm form access and regional terms before release.',
    reviewHold: true,
    actionLabel: 'Check official source',
    editionReviewed: true,
    lastChecked: '2026-12-28',
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
    why: 'Practice interviews, compete in teams and explore quantitative careers.',
    prep: 'Check eligibility and availability for this edition before applying.',
    monitorUrl: 'https://www.citadel.com/careers/programs-and-events/discover-citadel/apply-india/',
  },
  {
    status: 'verifyManually',
    confidence: 'needsReview',
    detailBasis: 'Official edition and application destination confirmed. Security check prevented a fresh field review.',
    deliveryEnabled: false,
    requiresConfirmation: false,
    discoveryScope: 'reference',
    classYears: [],
    timing: 'Spring',
    openDate: '',
    previousUrl: '',
    category: 'Discovery Program',
    deadline: 'January 29, 2027',
    tags: ['Quantitative trading', 'Technology'],
    id: 'citadel-discover-2027-emea',
    name: 'Discover Citadel 2027 — London',
    organization: 'Citadel',
    url: 'https://www.citadel.com/careers/programs-and-events/discover-citadel/emea-apply/',
    applicationUrl: 'https://www.citadel.com/careers/programs-and-events/discover-citadel/emea-apply/',
    location: 'London, in person',
    programDuration: 'Late March 2027',
    audienceLabel: 'Europe residents',
    eligibilitySummary: 'Undergraduates aged 18+ residing in Europe, graduating December 2028–June 2030. Good academic standing required.',
    funding: 'Travel and housing support',
    description: 'Practice interviews, compete in teams and explore quantitative careers.',
    sourceNote: 'Regional dates published without hour or zone. Confirm form access and regional terms before release.',
    reviewHold: true,
    actionLabel: 'Check official source',
    editionReviewed: true,
    lastChecked: '2026-12-28',
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
    why: 'Practice interviews, compete in teams and explore quantitative careers.',
    prep: 'Check eligibility and availability for this edition before applying.',
    monitorUrl: 'https://www.citadel.com/careers/programs-and-events/discover-citadel/emea-apply/',
  },
  {
    status: 'open',
    confidence: 'high',
    detailBasis: 'Official program and application review, December 28, 2026.',
    deliveryEnabled: false,
    requiresConfirmation: false,
    discoveryScope: 'reference',
    classYears: [],
    timing: 'Spring',
    openDate: '',
    previousUrl: '',
    category: 'Discovery Program',
    deadline: 'February 1, 2027 at 23:59 CET',
    tags: ['Quantitative trading', 'Technology'],
    id: 'optiver-futurefocus-quants-2027',
    closesAt: '2027-02-01T22:59Z',
    manualOpenUntil: '2027-01-01T01:06:00Z',
    organization: 'Optiver',
    name: 'FutureFocus Quants 2027',
    url: 'https://www.optiver.com/join-us/jobs/trading/amsterdam/futurefocus-quants-2027/?gh_jid=8745619002',
    applicationUrl: 'https://www.optiver.com/join-us/jobs/trading/amsterdam/futurefocus-quants-2027/apply',
    location: 'Amsterdam, in person',
    programDuration: 'Five days starting May 10, 2027',
    audienceLabel: 'EU university students graduating in 2029',
    funding: 'Travel and accommodation covered',
    eligibilitySummary: 'Any discipline, graduating in 2029 at an EU university. UK and Republic of Ireland intake closed. Show travel authorization when applying.',
    description: 'Practice quantitative trading and research in technical workshops.',
    prep: 'Assessment in January for applications by December 31, otherwise February. An interview follows.',
    editionReviewed: true,
    lastChecked: '2026-12-28',
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
    why: 'Practice quantitative trading and research in technical workshops.',
    monitorUrl: 'https://www.optiver.com/join-us/jobs/trading/amsterdam/futurefocus-quants-2027/apply',
    sourceNote: 'Any discipline, graduating in 2029 at an EU university. UK and Republic of Ireland intake closed. Show travel authorization when applying.',
  },
  {
    status: 'open',
    confidence: 'high',
    detailBasis: 'Official program and application review, December 28, 2026.',
    deliveryEnabled: false,
    requiresConfirmation: false,
    discoveryScope: 'reference',
    classYears: [],
    timing: 'Spring',
    openDate: '',
    previousUrl: '',
    category: 'Discovery Program',
    deadline: 'February 7, 2027 at 17:00 CET',
    tags: ['Software engineering', 'Technology'],
    id: 'optiver-career-kickstarter-tech-2027',
    closesAt: '2027-02-07T16:00Z',
    manualOpenUntil: '2027-01-01T01:06:00Z',
    name: 'Career Kickstarter 2027 — Tech',
    organization: 'Optiver',
    url: 'https://www.optiver.com/join-us/jobs/technology/amsterdam/career-kickstarter-tech-2/',
    applicationUrl: 'https://www.optiver.com/join-us/jobs/technology/amsterdam/career-kickstarter-tech-2/apply',
    location: 'Amsterdam, in person',
    programDuration: 'May 10–14, 2027',
    audienceLabel: 'Technical students and graduates',
    eligibilitySummary: 'EU/EEA or UK university, graduating May 2025–February 2028. Algorithms, architecture, memory, concurrency, OS and database skills required. CS or related BSc, MSc or PhD, programming proficiency, travel authorization at application and availability for full-time engineering in 2028.',
    prep: 'No Optiver technology assessment or interview anywhere in the previous eight months. Online assessment due February 14 at 23:59 CET.',
    funding: 'Travel and accommodation covered',
    description: 'Build a systems project alongside engineers.',
    editionReviewed: true,
    lastChecked: '2026-12-28',
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
    why: 'Build a systems project alongside engineers.',
    monitorUrl: 'https://www.optiver.com/join-us/jobs/technology/amsterdam/career-kickstarter-tech-2/apply',
    sourceNote: 'EU/EEA or UK university, graduating May 2025–February 2028. Algorithms, architecture, memory, concurrency, OS and database skills required. CS or related BSc, MSc or PhD, programming proficiency, travel authorization at application and availability for full-time engineering in 2028.',
  },
  {
    status: 'open',
    confidence: 'high',
    detailBasis: 'Official program and application review, December 28, 2026.',
    deliveryEnabled: false,
    requiresConfirmation: false,
    discoveryScope: 'reference',
    classYears: [],
    timing: 'Spring',
    openDate: '',
    previousUrl: '',
    category: 'Discovery Program',
    deadline: 'January 10, 2027 at 23:59 (zone unspecified)',
    tags: ['Software engineering', 'Technology'],
    id: 'optiver-career-kickstarter-women-in-tech-2027',
    recheckBy: '2027-01-10T00:00Z',
    manualOpenUntil: '2027-01-01T01:06:00Z',
    name: 'Career Kickstarter 2027 — Women in Tech',
    organization: 'Optiver',
    url: 'https://www.optiver.com/join-us/jobs/technology/amsterdam/career-kickstarter-women-in-tech-2027/',
    applicationUrl: 'https://www.optiver.com/join-us/jobs/technology/amsterdam/career-kickstarter-women-in-tech-2027/apply',
    location: 'Amsterdam, in person',
    programDuration: 'April 12–16, 2027',
    audienceLabel: 'Female-identifying technical students and graduates',
    eligibilitySummary: 'Female-identifying. EU/EEA, UK or Swiss university, graduating April 2025–February 2028. CS or related BSc, MSc or PhD, programming proficiency, travel authorization at application and availability for full-time engineering in 2028.',
    prep: 'No Optiver technology assessment or interview anywhere in the previous eight months. Online assessment due January 17 at 23:59 CET.',
    funding: 'Travel and accommodation covered',
    description: 'Join engineering workshops and panels led by women in technology.',
    editionReviewed: true,
    lastChecked: '2026-12-28',
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
    why: 'Join engineering workshops and panels led by women in technology.',
    monitorUrl: 'https://www.optiver.com/join-us/jobs/technology/amsterdam/career-kickstarter-women-in-tech-2027/apply',
    sourceNote: 'Female-identifying. EU/EEA, UK or Swiss university, graduating April 2025–February 2028. CS or related BSc, MSc or PhD, programming proficiency, travel authorization at application and availability for full-time engineering in 2028.',
  },
  {
    status: 'open',
    confidence: 'high',
    detailBasis: 'Official program and application review, December 28, 2026.',
    deliveryEnabled: false,
    requiresConfirmation: false,
    discoveryScope: 'core',
    classYears: [],
    timing: 'Rolling',
    openDate: 'Rolling review',
    previousUrl: '',
    category: 'Discovery Program',
    deadline: '',
    tags: ['Quantitative trading', 'Technology'],
    id: 'gsa-general-insight-2027-london',
    manualOpenUntil: '2027-01-01T01:06:00Z',
    name: 'General Trading & Technology Insight Programme 2027',
    organization: 'GSA Capital',
    url: 'https://job-boards.greenhouse.io/gsacapital/jobs/8870173002',
    location: 'London, in person',
    programDuration: 'Spring 2027',
    audienceLabel: 'First-year STEM students worldwide',
    intake: 'rolling',
    eligibilitySummary: 'First-year STEM undergraduates or postgraduates worldwide. Some second-year students may be considered.',
    funding: 'Travel and accommodation covered. Visa costs considered individually.',
    description: 'Tackle quantitative research and engineering challenges with individual mentoring.',
    sourceNote: 'General track 8870173002. Rolling review with no fixed cutoff posted.',
    editionReviewed: true,
    lastChecked: '2026-12-28',
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
    why: 'Tackle quantitative research and engineering challenges with individual mentoring.',
    prep: 'Check eligibility and availability for this edition before applying.',
    monitorUrl: 'https://job-boards.greenhouse.io/gsacapital/jobs/8870173002',
  },
  {
    status: 'open',
    confidence: 'high',
    detailBasis: 'Official program and application review, December 28, 2026.',
    deliveryEnabled: false,
    requiresConfirmation: false,
    discoveryScope: 'core',
    classYears: ['Freshman', 'Sophomore'],
    timing: 'Spring',
    openDate: '',
    previousUrl: '',
    category: 'Discovery Program',
    deadline: 'February 21, 2027 at 11:59 PM EST',
    tags: ['Strategy', 'Product', 'Finance'],
    id: 'jane-street-bridge-2027-nyc',
    closesAt: '2027-02-22T05:00Z',
    manualOpenUntil: '2027-01-01T01:06:00Z',
    organization: 'Jane Street',
    name: 'Bridge 2027 — New York',
    audienceLabel: 'First- and second-year students',
    location: 'New York, in person',
    programDuration: 'April 8–10, 2027',
    url: 'https://www.janestreet.com/join-jane-street/programs-and-events/bridge/',
    applicationUrl: 'https://www.janestreet.com/apply-bridge-nyc/',
    description: 'Explore strategy and product through a hands-on business problem at Jane Street.',
    eligibilitySummary: 'First- and second-year university students available April 8–10. The London graduation restriction is specific to London.',
    funding: 'Travel, housing and meals',
    editionReviewed: true,
    lastChecked: '2026-12-28',
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
    why: 'Explore strategy and product through a hands-on business problem at Jane Street.',
    prep: 'Check eligibility and availability for this edition before applying.',
    monitorUrl: 'https://www.janestreet.com/apply-bridge-nyc/',
    sourceNote: 'First- and second-year university students available April 8–10. The London graduation restriction is specific to London.',
  },
  ...[
    {
      id: 'perplexity-ai-expert-advisor-fellows',
      lastChecked: '2026-12-17',
      statusReviewedAt: '2026-12-18T03:25:00.000Z',
      name: 'AI Expert Advisor Fellows',
      organization: 'Perplexity',
      discoveryScope: 'core',
      classYears: ['All class years'],
      audienceLabel: 'Undergraduates and recent graduates',
      eligibilitySummary: 'Current undergraduates or recent graduates with hands-on agentic AI experience who can source and support local businesses.',
      funding: '$3,000 total plus Perplexity Computer credits',
      programDuration: 'About six weeks',
      weeklyCommitment: 'Part-time, flexible',
      location: 'Remote training and local, partly in-person deployment',
      timing: 'Rolling',
      status: 'watching',
      openDate: '',
      url: 'https://fellows.pplx.app/',
      applicationUrl: 'https://perplexity.typeform.com/to/cwRaLYla',
      description: 'Fellows source one to three local businesses, deploy workflows with Perplexity Computer and teach owners to maintain them.',
      experienceSummary: 'Remote bootcamp, certification, live deployment and a portfolio of business results.',
      prep: 'Prepare an example of an agentic workflow and identify potential local business partners.',
      sourceNote: 'The linked application is closed despite recruiting copy on the pilot page. Future interest only.',
      monitorUrl: 'https://perplexity.typeform.com/to/cwRaLYla',
      tags: ['AI advisor', 'Agentic workflows', 'Forward-deployed engineering', 'Small business'],
    },
    {
      id: 'openai-openworks',
      lastChecked: '2026-12-17',
      statusReviewedAt: '2026-12-18T03:25:00.000Z',
      name: 'OpenWorks Partners',
      organization: 'OpenAI',
      audienceLabel: 'Individuals and small teams',
      eligibilitySummary: 'Individuals or small teams with practical AI implementation skills who can work in person with local US businesses. Consultancies may apply.',
      funding: 'Monthly stipend up to $8,000',
      weeklyCommitment: 'Four full days per month plus one monthly workshop',
      location: 'United States, in person in a local community',
      status: 'open',
      openDate: 'Partner applications open',
      url: 'https://openai.com/openworks/',
      applicationUrl: 'https://openai.com/form/openworks-partner/',
      description: 'Partners help small businesses implement practical AI tools and run local workshops.',
      experienceSummary: 'Consult on business needs, implement solutions and train owners to operate them.',
      prep: 'Prepare a portfolio link and a concrete example of a problem you solved with AI.',
      sourceNote: 'The official partner form confirms the monthly commitment. No end date or application deadline is stated.',
      tags: ['AI implementation', 'AI consulting', 'Small-business AI adoption'],
    },
    {
      id: 'data-diplomats-program',
      name: 'Data Diplomats Program — Spring 2027',
      organization: 'Data Diplomats for Nonprofits',
      audienceLabel: 'All career backgrounds',
      eligibilitySummary: 'Applicants from any career background, including students. No technical experience required. All four leadership workshops are required.',
      location: 'Hybrid, with an in-person kickoff',
      funding: 'Volunteer program',
      programDuration: 'January kickoff to May 2027 showcase',
      weeklyCommitment: 'One session per week plus up to five hours of independent work',
      timing: 'Spring',
      status: 'deadlineSoon',
      openDate: 'Spring 2027 cohort accepting applications',
      deadline: 'December 1, 2026',
      url: 'https://www.datadiplomats.org/',
      applicationUrl: 'https://forms.gle/wgRkfFC8ZSrMA7JU8',
      description: 'Volunteers study leadership and applied AI, then build a capstone with a nonprofit partner or on an internal project.',
      experienceSummary: 'Four leadership workshops, five AI workshops and approximately four weeks of capstone work.',
      prep: 'Describe a community problem you would like to solve and check availability for weekly sessions.',
      sourceNote: 'The official Cohort 3 page lists the deadline and showcase. A subsequent application cycle is unconfirmed.',
      tags: ['AI for good', 'Nonprofit AI implementation', 'Capstone'],
    },
    {
      id: 'technyc-decoded-futures-ai-volunteer',
      name: 'Decoded Futures AI Volunteer',
      organization: 'Tech:NYC',
      audienceLabel: 'Experienced practitioners',
      eligibilitySummary: 'Professional experience, familiarity with AI tools and the ability to attend all in-person NYC sessions. Coding is optional.',
      funding: 'Volunteer program',
      location: 'New York City, in person',
      status: 'watching',
      url: 'https://www.decodedfutures.nyc/ai-volunteer',
      monitorUrl: 'https://www.decodedfutures.nyc/ai-cohort',
      applicationUrl: 'https://technyc.typeform.com/to/Puu66r2g',
      description: 'Volunteer technologists work with NYC nonprofits to prototype AI solutions and teach teams to use them.',
      experienceSummary: 'Assess nonprofit needs and build prototypes alongside nonprofit leaders.',
      prep: 'Prepare an example of hands-on professional experience and confirm in-person availability.',
      sourceNote: 'The volunteer form is linked. The official cohort page says the latest intake is closed and accepts future interest. No next volunteer cohort date or deadline is confirmed.',
      tags: ['AI for good', 'Nonprofit AI implementation', 'Volunteering'],
    },
    {
      id: '3percentclub-ai-architect-winter-2027',
      closesAt: '2027-01-11T05:00Z',
      manualOpenUntil: '2027-01-01T01:06:00Z',
      name: 'Winter 2027 AI Fellowship',
      organization: '3percentclub',
      timing: 'Winter',
      status: 'open',
      audienceLabel: 'All backgrounds',
      eligibilitySummary: 'No degree required. AI Literacy & Advocacy requires no coding. Applied AI welcomes people who code or want to learn. Frontier AI is for experienced engineers and Applied AI graduates.',
      location: 'New York City or online via Zoom',
      funding: 'Free, no tuition or fees',
      programDuration: 'January 27–March 7, 2027',
      weeklyCommitment: 'One class night per week for the chosen track',
      url: 'https://www.3percentclub.org/winter',
      applicationUrl: 'https://www.3percentclub.org/apply',
      openDate: '',
      aboutHighlights: ['Zoom kickoff January 24. Literacy starts January 27, Applied AI January 28 and Frontier AI February 2.'],
      description: 'Learn with a cohort, build AI tools and share work at a public demo weekend.',
      experienceSummary: 'Applied AI includes a tested project, a February 27–28 hackathon and March 5–7 demos.',
      prep: 'Choose a track and describe a community problem you want to work on.',
      sourceNote: 'The updated official schedule now gives a closing time on January 10. Frontier meets Tuesdays starting February 2.',
      tags: ['AI implementation', 'Hands-on projects', 'Builder communities', 'Hackathon', 'AI literacy'],
      editionReviewed: true,
      lastChecked: '2026-12-28',
      statusReviewedAt: '2026-12-29T01:06:00.000Z',
      confidence: 'high',
      detailBasis: 'Official program and application review, December 28, 2026.',
      deadline: 'January 10, 2027 at 11:59 PM ET',
    },
    {
      id: 'spar-ai-safety-spring-2027',
      closesAt: '2027-01-14T12:00Z',
      manualOpenUntil: '2027-01-01T01:06:00Z',
      name: 'AI Safety Research Fellowship — Spring 2027',
      organization: 'SPAR / Kairos',
      discoveryScope: 'core',
      classYears: ['All class years'],
      audienceLabel: 'Students and professionals',
      eligibilitySummary: 'Undergraduates, graduate students and professionals may apply subject to sanctions restrictions. Check project skills and location preferences. Some mentors require experience running model experiments with APIs.',
      timing: 'Spring',
      status: 'open',
      location: 'Remote, international',
      funding: 'Volunteer research with approved expenses covered. Some hosts may offer project-specific stipends.',
      programDuration: 'February 8–May 10, 2027',
      weeklyCommitment: '5–40 hours per week depending on project',
      url: 'https://www.sparai.org/',
      applicationUrl: 'https://forms.sparai.org/spar/mentee-app',
      openDate: 'December 16, 2026',
      deadline: 'January 13, 2027, end of day Anywhere on Earth (AoE)',
      aboutHighlights: ['Apply by the end of January 13, 2027 Anywhere on Earth. Review each project’s time zone and prerequisites.'],
      description: 'Work with mentors on AI safety, evaluation, governance or fieldbuilding and present findings at a virtual conference.',
      experienceSummary: 'Write every free response yourself. SPAR prohibits AI writing, rewriting, polishing, grammar assistance and AI translation.',
      prep: 'Review each project’s prerequisites, time zone and selection questions. SPAR recommends applying to at least four projects.',
      sourceNote: 'The Spring 2027 application confirms the AoE cutoff and writing policy. Check individual listings at https://www.sparai.org/projects/sp27/.',
      tags: ['Mentored research', 'AI safety and evaluation', 'AI governance', 'Research fellowship'],
      editionReviewed: true,
      lastChecked: '2026-12-28',
      statusReviewedAt: '2026-12-29T01:06:00.000Z',
    },
    {
      id: 'clickhouse-goodwork-hackathon-2027',
      name: 'Data for Good Work — GoodWork Hackathon 2027',
      organization: 'ClickHouse, AWS and Langfuse',
      audienceLabel: 'Eligible customers aged 18+',
      eligibilitySummary: '18+ and a current customer of at least one sponsor with an account ID. Check the official residency exclusions, sanctions, government employment and prize restrictions. Enter solo or on one team of up to four.',
      timing: 'Rolling',
      status: 'verifyManually',
      confidence: 'needsReview',
      location: 'Online, geographic restrictions apply',
      funding: 'Approved participants receive AWS credits for event use. Competitive prizes.',
      programDuration: 'Five-week build, January 4–February 5, 2027',
      url: 'https://globalhackathon.clickhouse.com/',
      applicationUrl: 'https://cerebralvalley.ai/e/goodwork-hackathon',
      openDate: 'December 1, 2026. Rolling review may take up to 72 hours.',
      deadline: 'No separate registration deadline confirmed',
      aboutHighlights: ['Registration requires a Cerebral Valley sign-in. Organizers list rolling approvals through February 5 and advise allowing up to 72 hours.'],
      description: 'Build an AI solution for people outside tech using ClickHouse, AWS and Langfuse. January 4 is kickoff. Apply early for credits.',
      experienceSummary: 'The captain submits original work, a permissively licensed public GitHub repository, a 3–5 minute demo, stack details and feedback by February 5 at 11:59 PM AoE.',
      prep: 'Check the full country list in the rules and confirm registration after signing in to Cerebral Valley.',
      sourceNote: 'Rolling approval can take 72 hours. February 5 at 11:59 PM AoE is the project submission cutoff. No separate registration hour verified.',
      tags: ['Hackathon', 'Social impact technology', 'AI implementation', 'Hands-on projects', 'Builder communities'],
      editionReviewed: true,
      lastChecked: '2026-12-28',
      statusReviewedAt: '2026-12-29T01:06:00.000Z',
      deliveryEnabled: false,
      requiresConfirmation: false,
      reviewHold: true,
      actionLabel: 'Check official source',
      detailBasis: 'The official rules accept registrations through February 5. Registration requires sign-in.',
    },
    {
      id: 'madrona-maternal-family-ai-challenge-2027',
      recheckBy: '2027-01-08T00:00Z',
      manualOpenUntil: '2027-01-01T01:06:00Z',
      name: 'AI Innovation Challenge for Maternal & Family Wellbeing 2027',
      organization: 'Microsoft, Madrona and NEA',
      audienceLabel: 'Builders able to attend in person',
      eligibilitySummary: 'Students, researchers, clinicians, founders and other builders may apply. Teams typically have 2–5 members. Solo entrants must be able to build a working solution independently.',
      timing: 'Winter',
      status: 'open',
      location: 'Microsoft Silicon Valley Campus, Mountain View, California, in person',
      funding: 'Participants pay their own travel and lodging',
      programDuration: 'February 22–24, 2027, all three days in person',
      url: 'https://www.madrona.com/ai-innovation-challenge/',
      applicationUrl: 'https://microsoftforstartups.eventbuilder.com/events/11f1c33a935fbac0ba964b2cab589476',
      openDate: 'Competitive application for up to 30 teams',
      deadline: 'January 8, 2027',
      aboutHighlights: ['Apply by January 8, 2027. Attendance requires organizer approval.'],
      description: 'Build a working maternal or family wellbeing solution with technical mentors and present it on Demo Day.',
      experienceSummary: 'Plan for two build days and a demo. Travel and lodging are self-funded.',
      prep: 'Describe the problem, potential impact and how your team will continue the work.',
      sourceNote: 'EventBuilder opened the application form. Admission requires approval. The organizer gives no deadline time or time zone.',
      tags: ['AI implementation', 'Social impact technology', 'Hands-on projects', 'Health technology'],
      editionReviewed: true,
      lastChecked: '2026-12-28',
      statusReviewedAt: '2026-12-29T01:06:00.000Z',
    },
    {
      id: 'openai-foundation-fellowship-2027',
      closesAt: '2027-01-07T08:00Z',
      manualOpenUntil: '2027-01-01T01:06:00Z',
      name: 'OpenAI Foundation Fellowship 2027',
      organization: 'OpenAI Foundation',
      audienceLabel: 'Engineers with 2+ years of experience',
      eligibilitySummary: 'At least two years of relevant technical experience, hands-on AI and software development skills, and work authorization for the host location. Hosts do not sponsor fellowship visas.',
      status: 'open',
      location: 'US and international placements. Country, city and remote, hybrid or on-site arrangements depend on the host.',
      funding: 'Paid employment with a host nonprofit',
      programDuration: 'Two years',
      weeklyCommitment: 'Full-time',
      url: 'https://fellowship.sites.openaifoundation.org/apply',
      applicationUrl: 'https://fellowship.sites.openaifoundation.org/apply',
      openDate: 'December 3, 2026 at 2:00 AM PST',
      deadline: 'January 6, 2027 at 11:59 PM PST',
      aboutHighlights: ['Apply by January 6, 2027 at 11:59 PM Pacific Standard Time.'],
      description: 'Join a nonprofit technical team to build and deploy AI systems for service delivery and operations.',
      experienceSummary: 'The Foundation matches candidates to potential hosts. Each nonprofit interviews and hires its own fellows.',
      prep: 'Prepare a résumé, project links and an example of improving a tool with AI. Check the host directory for location requirements.',
      sourceNote: 'The official application accepts email to begin. Placement countries are provisional. The host FAQ confirms location and authorization constraints.',
      tags: ['AI implementation', 'Nonprofit technology', 'Social impact technology', 'Software engineering', 'Experienced early career'],
      editionReviewed: true,
      lastChecked: '2026-12-28',
      statusReviewedAt: '2026-12-29T01:06:00.000Z',
    },
  ].map((program) => ({
    category: 'Applied AI Experience',
    discoveryScope: 'reference',
    classYears: [],
    timing: 'To Be Announced',
    openDate: '',
    deadline: '',
    confidence: 'high',
    lastChecked: '2026-11-28',
    statusReviewedAt: '2026-11-28T00:00:00.000Z',
    // Profiles cannot verify local attendance, practical experience or cohort commitments.
    deliveryEnabled: false,
    requiresConfirmation: Boolean(confirmationKey(program.id)),
    why: program.experienceSummary,
    detailBasis: program.sourceNote,
    ...program,
  })),
  {
    id: 'jane-street-fttp-watch',
    closesAt: '2027-02-01T05:00Z',
    manualOpenUntil: '2027-01-01T01:06:00Z',
    name: 'FTTP 2027 — New York',
    organization: 'Jane Street',
    category: 'Discovery Program',
    discoveryScope: 'core',
    classYears: ['Freshman'],
    audienceLabel: 'First-year undergraduates',
    timing: 'Spring',
    status: 'open',
    confidence: 'high',
    funding: 'Travel, housing, meals and social activities plus a daily allowance',
    location: 'New York, in person',
    programDuration: 'March 21–25, 2027',
    url: 'https://www.janestreet.com/join-jane-street/programs-and-events/fttp/',
    previousUrl: '',
    openDate: '',
    deadline: 'January 31, 2027 at 11:59 PM EST',
    tags: ['Quantitative trading', 'Technology', 'FTTP'],
    description: 'Focus on Trading and Technology combines classes with a team trading simulation.',
    eligibilitySummary: 'First-year undergraduates interested in STEM. Apply only to the nearest location.',
    why: 'Focus on Trading and Technology combines classes with a team trading simulation.',
    prep: 'Check the official eligibility and participation requirements before applying.',
    sourceNote: 'Focus on Trading and Technology combines classes with a team trading simulation.',
    detailBasis: 'Official program and application review, December 28, 2026.',
    applicationUrl: 'https://www.janestreet.com/apply-fttp-nyc/',
    monitorUrl: 'https://www.janestreet.com/apply-fttp-nyc/',
    editionReviewed: true,
    lastChecked: '2026-12-28',
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
    requiresConfirmation: true,
  },
  {
    id: 'jane-street-fttp-2027-hkg',
    closesAt: '2027-01-31T16:00Z',
    manualOpenUntil: '2027-01-01T01:06:00Z',
    name: 'FTTP 2027 — Hong Kong',
    organization: 'Jane Street',
    category: 'Discovery Program',
    discoveryScope: 'reference',
    classYears: ['Freshman'],
    audienceLabel: 'First-year undergraduates',
    timing: 'Spring',
    status: 'open',
    confidence: 'high',
    funding: 'Travel, housing, meals and social activities plus a daily allowance',
    location: 'Hong Kong, in person',
    programDuration: 'March 21–24, 2027',
    url: 'https://www.janestreet.com/join-jane-street/programs-and-events/fttp/',
    previousUrl: '',
    openDate: '',
    deadline: 'January 31, 2027 at 11:59 PM HKT',
    tags: ['Quantitative trading', 'Technology', 'FTTP'],
    description: 'Focus on Trading and Technology combines classes with a team trading simulation.',
    eligibilitySummary: 'First-year undergraduates interested in STEM. Apply only to the nearest location.',
    why: 'Focus on Trading and Technology combines classes with a team trading simulation.',
    prep: 'Check the official eligibility and participation requirements before applying.',
    sourceNote: 'Focus on Trading and Technology combines classes with a team trading simulation.',
    detailBasis: 'Official program and application review, December 28, 2026.',
    applicationUrl: 'https://www.janestreet.com/apply-fttp-hkg/',
    monitorUrl: 'https://www.janestreet.com/apply-fttp-hkg/',
    parentProgramId: 'jane-street-fttp-watch',
    editionReviewed: true,
    lastChecked: '2026-12-28',
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
    requiresConfirmation: true,
  },
  {
    id: 'five-rings-qt-connect-2027-eu-uk',
    name: 'QT Connect 2027 — EU/UK',
    organization: 'Five Rings',
    category: 'Discovery Program',
    discoveryScope: 'reference',
    classYears: [],
    audienceLabel: 'December 2028 or spring/summer 2029',
    timing: 'Spring',
    status: 'open',
    confidence: 'high',
    funding: 'Travel and housing covered',
    location: 'New York City, in person',
    programDuration: 'April 19–20, 2027. Available April 16–20 for travel.',
    url: 'https://job-boards.greenhouse.io/fiveringsllc/jobs/5473153008',
    previousUrl: '',
    openDate: '',
    deadline: 'January 4, 2027',
    tags: ['Quantitative trading', 'STEM'],
    description: 'Practice market making and meet quantitative traders over two days.',
    eligibilitySummary: 'December 2028 or spring/summer 2029 graduates intending a STEM major with an interest in trading. Must attend university in the EU or UK.',
    why: 'Practice market making and meet quantitative traders over two days.',
    prep: 'Check the official eligibility and participation requirements before applying.',
    sourceNote: 'The canonical EU/UK form lists January 4. A referral copy previously listed January 18. Use the earlier date.',
    detailBasis: 'Official program and intake review, December 17, 2026.',
    editionReviewed: true,
    lastChecked: '2026-12-17',
    statusReviewedAt: '2026-12-18T03:25:00.000Z',
    requiresConfirmation: true,
  },
  {
    id: 'akuna-trading-sneak-peek-2027-may',
    name: 'Trading Sneak Peek — May 2027 (Reaching Women+)',
    organization: 'Akuna Capital',
    category: 'Discovery Program',
    discoveryScope: 'core',
    classYears: [],
    audienceLabel: 'December 2027–July 2028 graduates',
    timing: 'Spring',
    status: 'open',
    confidence: 'high',
    funding: 'Unpaid. Travel, housing, lunch and social events included.',
    location: 'Chicago headquarters, in person',
    programDuration: 'May 24–26 or 27–28, 2027',
    url: 'https://akunacapital.com/careers/job/8011686/',
    previousUrl: 'https://akunacapital.com/careers/job/7986086/expression-of-interest-2027-trading-sneak-peek-weeks/?gh_jid=7986086',
    openDate: '',
    deadline: '',
    tags: ['Trading', 'Options'],
    description: 'Options trading workshops. Applying to one season rules out consideration for the other two this recruiting year.',
    eligibilitySummary: 'BS, MS or PhD in a quantitative, engineering, economics or related discipline, graduating December 2027–July 2028. Strong math and trading interest required. Confirm you can attend in Chicago and have not applied for another 2027 Sneak Peek session. Choose only one session group.',
    why: 'Options trading workshops. Applying to one season rules out consideration for the other two this recruiting year.',
    prep: 'Check the official eligibility and participation requirements before applying.',
    sourceNote: 'Options trading workshops. Applying to one season rules out consideration for the other two this recruiting year.',
    detailBasis: 'The official application is accepting responses. No application deadline is published.',
    applicationUrl: 'https://akunacapital.com/careers/job/8011686/?gh_jid=8011686',
    editionReviewed: true,
    lastChecked: '2026-12-20',
    statusReviewedAt: '2026-12-20T02:18:00.000Z',
    requiresConfirmation: true,
  },
  {
    id: 'akuna-trading-sneak-peek-2027-august',
    name: 'Trading Sneak Peek — August 2027',
    organization: 'Akuna Capital',
    category: 'Discovery Program',
    discoveryScope: 'core',
    classYears: [],
    audienceLabel: 'December 2027–July 2028 graduates',
    timing: 'Summer',
    status: 'open',
    confidence: 'high',
    funding: 'Unpaid. Travel, housing, lunch and social events included.',
    location: 'Chicago headquarters, in person',
    programDuration: 'August 16–18 or 19–20, 2027',
    url: 'https://akunacapital.com/careers/job/8011610/',
    previousUrl: 'https://akunacapital.com/careers/job/7986086/expression-of-interest-2027-trading-sneak-peek-weeks/?gh_jid=7986086',
    openDate: '',
    deadline: '',
    tags: ['Trading', 'Options'],
    description: 'Options trading workshops. Applying to one season rules out consideration for the other two this recruiting year.',
    eligibilitySummary: 'BS, MS or PhD in a quantitative, engineering, economics or related discipline, graduating December 2027–July 2028. Strong math and trading interest required. Confirm you can attend in Chicago and have not applied for another 2027 Sneak Peek session. Choose only one session group.',
    why: 'Options trading workshops. Applying to one season rules out consideration for the other two this recruiting year.',
    prep: 'Check the official eligibility and participation requirements before applying.',
    sourceNote: 'Options trading workshops. Applying to one season rules out consideration for the other two this recruiting year.',
    detailBasis: 'The official application is accepting responses. No application deadline is published.',
    applicationUrl: 'https://akunacapital.com/careers/job/8011610/?gh_jid=8011610',
    editionReviewed: true,
    lastChecked: '2026-12-20',
    statusReviewedAt: '2026-12-20T02:18:00.000Z',
    requiresConfirmation: true,
  },
  {
    id: 'codepath-applied-ai-engineering',
    name: 'Applied AI Engineering — Spring 2027',
    organization: 'CodePath',
    category: 'Community / Prep Program',
    discoveryScope: 'reference',
    classYears: [],
    audienceLabel: 'US college students and alumni',
    timing: 'Spring',
    status: 'open',
    confidence: 'high',
    funding: 'Free with Claude access',
    location: 'Virtual',
    programDuration: '10 weeks',
    url: 'https://www.codepath.org/courses/applied-ai-engineering',
    previousUrl: '',
    openDate: '',
    deadline: '',
    tags: ['AI110', 'AI201', 'AI301', 'AI engineering'],
    description: 'AI110 covers programming foundations, AI201 covers integrations and system design, and AI301 is an open-source capstone. Confirm advanced prerequisites and available sections in OneApp.',
    eligibilitySummary: '18+ by start, located in the US or its territories and attending or graduating from a US or territorial college. Check degree requirements in OneApp. AI110 requires basic coding. Higher-level placement depends on portal screening.',
    why: 'AI110 covers programming foundations, AI201 covers integrations and system design, and AI301 is an open-source capstone. Confirm advanced prerequisites and available sections in OneApp.',
    prep: 'Check the official eligibility and participation requirements before applying.',
    sourceNote: 'AI110 covers programming foundations, AI201 covers integrations and system design, and AI301 is an open-source capstone. Confirm advanced prerequisites and available sections in OneApp.',
    detailBasis: 'Official program and intake review, December 17, 2026.',
    weeklyCommitment: '4–9 hours per week',
    applicationUrl: 'https://applications.codepath.org/',
    editionReviewed: true,
    lastChecked: '2026-12-17',
    statusReviewedAt: '2026-12-18T03:25:00.000Z',
    deliveryEnabled: false,
  },
  {
    id: 'break-through-tech-agentic-ai',
    name: 'Agentic AI Program — Summer 2027',
    organization: 'Break Through Tech',
    category: 'Fellowship',
    discoveryScope: 'core',
    classYears: [],
    audienceLabel: 'US undergraduates',
    timing: 'Summer',
    status: 'expectedSoon',
    confidence: 'high',
    funding: 'Unconfirmed',
    location: 'United States',
    programDuration: 'May–August 2027',
    url: 'https://breakthroughtechadmissions.zendesk.com/hc/en-us/articles/56270638773275-How-do-I-apply-to-the-Break-Through-Tech-Agentic-AI-Program',
    previousUrl: '',
    openDate: 'Early 2027, exact date unannounced',
    deadline: '',
    tags: ['Fellowship'],
    description: 'Summer intake announced for early 2027. The winter intake is closed. The interest form requests updates.',
    eligibilitySummary: 'Good standing at an accredited US college. Prior AI Program or comparable Python and machine learning foundations. Interest form required.',
    why: 'Summer intake announced for early 2027. The winter intake is closed. The interest form requests updates.',
    prep: 'Check the official eligibility and participation requirements before applying.',
    sourceNote: 'Summer intake announced for early 2027. The winter intake is closed. The interest form requests updates.',
    detailBasis: 'Official program and intake review, December 17, 2026.',
    editionReviewed: true,
    lastChecked: '2026-12-25',
    statusReviewedAt: '2026-12-18T03:25:00.000Z',
    deliveryEnabled: false,
  },
  {
    id: 'lfx-cncf-mentorship',
    recheckBy: '2027-02-16T00:00Z',
    name: 'LFX Mentorship — CNCF Term 1 2027',
    organization: 'Linux Foundation / CNCF',
    category: 'Fellowship',
    discoveryScope: 'core',
    classYears: [],
    audienceLabel: 'Open-source contributors',
    timing: 'Spring',
    status: 'expectedSoon',
    confidence: 'high',
    funding: 'Verify stipend on each project listing',
    location: 'Project-specific',
    programDuration: 'March 8–May 28, 2027',
    url: 'https://lfx.linuxfoundation.org/tools/mentorship/',
    previousUrl: '',
    openDate: 'February 3, 2027',
    deadline: 'February 16, 2027',
    tags: ['Open source', 'Mentorship', 'Cloud native'],
    description: 'Apply to individual CNCF mentorship projects through LFX. These dates cover CNCF mentees only.',
    eligibilitySummary: 'Check eligibility and technical requirements for each CNCF project.',
    why: 'Apply to individual CNCF mentorship projects through LFX. These dates cover CNCF mentees only.',
    prep: 'Check the official eligibility and participation requirements before applying.',
    sourceNote: 'CNCF Term 1 mentee applications run February 3–16, 2027. No cutoff hour or zone given. Apply to individual LFX projects.',
    detailBasis: 'CNCF December 2026 contributor newsletter. Dates are project-family specific.',
    monitorUrl: 'https://contribute.cncf.io/blog/2026/12/14/cloud-native-project-monthly-december-2026/',
    editionReviewed: true,
    lastChecked: '2026-12-28',
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
    requiresConfirmation: true,
  },
  {
    id: 'kleiner-perkins-physical-ai-2027',
    name: 'Engineering Fellow 2027 — Physical AI',
    organization: 'Kleiner Perkins',
    category: 'Startup / VC Fellowship',
    discoveryScope: 'core',
    classYears: [],
    audienceLabel: 'Engineering students',
    timing: 'Summer',
    status: 'open',
    confidence: 'high',
    funding: 'Placement terms vary',
    location: 'San Francisco Bay Area',
    programDuration: 'Summer 2027, full-time',
    url: 'https://jobs.ashbyhq.com/kleinerperkinsfellows/4508eeaa-b957-444a-826c-1babcd979143',
    previousUrl: '',
    openDate: '',
    deadline: 'January 31, 2027 at 11:59 PM PST',
    tags: ['Startups', 'Engineering'],
    description: 'Rolling review for summer placements at portfolio startups with peer and industry support.',
    eligibilitySummary: 'Mechanical, electrical, aerospace, robotics, mechatronics, materials science, physics or related field. Mechanical engineering CodeSignal assessment and Bay Area availability required.',
    why: 'Rolling review for summer placements at portfolio startups with peer and industry support.',
    prep: 'Check the official eligibility and participation requirements before applying.',
    sourceNote: 'Rolling review for summer placements at portfolio startups with peer and industry support.',
    detailBasis: 'Official program and intake review, December 17, 2026.',
    applicationUrl: 'https://jobs.ashbyhq.com/kleinerperkinsfellows/4508eeaa-b957-444a-826c-1babcd979143/application',
    editionReviewed: true,
    lastChecked: '2026-12-17',
    statusReviewedAt: '2026-12-18T03:25:00.000Z',
    requiresConfirmation: true,
  },
  {
    id: 'neo-residency-student',
    name: 'Neo Residency — Winter 2027 student builders',
    organization: 'Neo',
    category: 'Startup / VC Fellowship',
    discoveryScope: 'reference',
    classYears: [],
    audienceLabel: 'Student builders',
    timing: 'Winter',
    status: 'watching',
    confidence: 'high',
    funding: '$40,000 per student. See Neo for potential subsequent investment terms.',
    location: 'San Francisco and Texas',
    programDuration: 'Three months with a two-week bootcamp',
    url: 'https://neo.com/residency',
    previousUrl: '',
    openDate: '',
    deadline: '',
    tags: ['Startup / VC Fellowship'],
    description: 'Student builders receive workspace, mentorship and a covered Texas bootcamp. Separate from Neo Scholars.',
    eligibilitySummary: 'Student teams. Current student application availability is unconfirmed.',
    why: 'Student builders receive workspace, mentorship and a covered Texas bootcamp. Separate from Neo Scholars.',
    prep: 'Check the official eligibility and participation requirements before applying.',
    sourceNote: 'Student builders receive workspace, mentorship and a covered Texas bootcamp. Separate from Neo Scholars.',
    detailBasis: 'Official program and intake review, December 17, 2026.',
    editionReviewed: true,
    lastChecked: '2026-12-17',
    statusReviewedAt: '2026-12-18T03:25:00.000Z',
    deliveryEnabled: false,
  },
  {
    id: 'microsoft-explore-watch',
    requiresConfirmation: true,
    name: 'Microsoft Explore',
    organization: 'Microsoft',
    category: 'Discovery Program',
    classYears: ['Freshman', 'Sophomore'],
    timing: 'Summer',
    status: 'watching',
    confidence: 'high',
    funding: 'Paid program',
    location: 'United States · Onsite requirements vary by posting',
    url: 'https://careers.microsoft.com/v2/global/en/exploremicrosoft',
    previousUrl: '',
    openDate: '',
    deadline: '',
    tags: ['Software engineering', 'Big tech', 'Underclassmen'],
    description:
      'Explore Microsoft is a 12-week US summer internship for first and second year students interested in technology. Interns build software together in small teams. Applicants need introductory computer science and one semester of calculus or equivalent coursework.',
    eligibilitySummary:
      'For the US program, you must be at least 16 and enrolled full time in the first or second year of a bachelor’s program in the US, Canada or Mexico in the term before the internship. Complete introductory computer science and one semester of calculus or equivalents. Return for at least one full academic term afterward. No classes during the internship or consecutive Microsoft internships. Apply only to your year’s posting.',
    experienceSummary:
      'Students work in pods with other Explore interns, move through product-development phases like design, build, and quality, and receive mentoring, community-building, and networking support.',
    detailBasis:
      'Current official Microsoft overview and eligibility pages; exact posting dates still need cycle confirmation.',
    why:
      'A classic freshman-targeted software engineering discovery signal that helps students get industry experience before junior-year recruiting.',
    prep:
      'Track Microsoft careers for Explore-specific role titles, prepare a freshman-friendly project story, and verify eligibility before sharing.',
    sourceNote:
      'Microsoft confirms separate first and second year applications. US Watch alerts require a reviewed, live posting for your year. No opening or deadline is confirmed. https://careers.microsoft.com/v2/global/en/internship_eligibility',
    lastChecked: '2026-12-22',
    statusReviewedAt: '2026-12-22T21:27:16.000Z',
  },
  {
    id: 'microsoft-discovery-program',
    name: 'Microsoft Discovery Program',
    organization: 'Microsoft',
    category: 'Discovery Program',
    classYears: ['Freshman'],
    timing: 'Summer',
    status: 'watching',
    confidence: 'high',
    funding: 'Varies',
    location: 'Redmond, WA or Atlanta, GA',
    url: 'https://careers.microsoft.com/v2/global/en/discoveryprogram',
    previousUrl: '',
    openDate: 'Watch winter and spring for the next Discovery Program application',
    deadline: 'The 2027 application deadline has not been posted',
    tags: ['Product management', 'UX design', 'Software engineering', 'Incoming freshmen'],
    description:
      'Microsoft Discovery is a four-week local program for graduating high-school seniors who are entering college and want early exposure to technology careers before their first year begins.',
    eligibilitySummary:
      'Graduating high-school seniors entering a bachelor degree program who meet the official Redmond-area or Atlanta-area school and residency rules.',
    experienceSummary:
      'Participants work in a product-team pod, practice customer and product discovery, and gain exposure to software engineering, technical product management, product management, and UX design with Microsoft mentors.',
    detailBasis:
      'Current official Microsoft program and eligibility pages; the published 2026 program has passed and a 2027 application has not been posted.',
    why:
      'This reaches students immediately before college and adds unusually early product management and UX design exposure alongside engineering.',
    prep:
      'Confirm the local school or residency requirement, keep a short technology-interest story ready, and watch the official page for a future application link.',
    sourceNote:
      'Official Microsoft Discovery page confirms the four-week program, incoming-first-year audience, local eligibility rules, and software engineering, product management, and UX design exposure. Do not alert until a future-cycle application is explicit.',
    lastChecked: '2026-10-05',
    statusReviewedAt: '2026-10-05T13:00:00.000Z',
  },
  {
    id: 'linkedin-first-play',
    name: 'First Play',
    organization: 'LinkedIn',
    category: 'Discovery Program',
    classYears: ['Freshman', 'Sophomore'],
    timing: 'Summer',
    status: 'watching',
    confidence: 'high',
    funding: '$45-$55 per hour, plus applicable intern benefits',
    location: 'Mountain View, CA (hybrid)',
    programModel: 'cohort',
    url: 'https://jobs.smartrecruiters.com/LinkedIn3/744000158394370-software-engineer-intern-first-play-summer-2027-mountain-view-ca-',
    previousUrl: 'https://careers.linkedin.com/pathways-programs/internships/Technical/first-play',
    openDate: 'Summer 2027 applications are open',
    deadline: 'No application deadline is listed',
    tags: ['Software engineering', 'AI', 'Underclassmen', 'Big tech'],
    description:
      'LinkedIn First Play is a paid twelve-week engineering program for students early in their computer science education who want hands-on project experience before a traditional software engineering internship.',
    eligibilitySummary:
      'Current undergraduate students pursuing a bachelor degree in computer science or a related technical field with an expected graduation date of December 2028 or later. Applicants need programming experience in Python, Java, C, C++, C#, Rust, or a similar object-oriented language; prior internship experience is not required.',
    experienceSummary:
      'Participants join a LinkedIn engineering team, build scoped production-oriented projects, receive mentorship and cohort programming, and practice AI-assisted development. The two 2027 sessions run May 24-August 13 and June 14-September 3 in Mountain View.',
    detailBasis:
      'The official LinkedIn SmartRecruiters application confirms the active Summer 2027 role, dates, graduation window, technical requirements, hybrid Mountain View format, and $45-$55 hourly range.',
    why:
      'It is specifically designed for students still building foundational engineering skills and does not require prior internship experience.',
    prep:
      'Apply through the current role and prepare foundational coding examples, a project or coursework story, and evidence of curiosity about AI-assisted engineering.',
    sourceNote:
      'The official SmartRecruiters application is live for Summer 2027. It does not list a deadline, so ApplyFirst should monitor the application directly and must not infer a close date from third-party boards.',
    lastChecked: '2026-11-16',
    statusReviewedAt: '2026-11-16T19:30:00.000Z',
  },
  {
    id: 'nvidia-ignite',
    name: 'NVIDIA Ignite',
    organization: 'NVIDIA',
    category: 'Discovery Program',
    classYears: ['Freshman', 'Sophomore'],
    timing: 'Summer',
    status: 'watching',
    confidence: 'high',
    funding: 'Varies by posting',
    location: 'U.S. location varies by posting',
    url: 'https://www.nvidia.com/en-us/about-nvidia/careers/university-recruiting/',
    previousUrl: '',
    openDate: 'Watch NVIDIA university roles for the next Ignite application',
    deadline: 'No current Ignite deadline has been posted',
    tags: ['Software engineering', 'Hardware', 'AI', 'Underclassmen', 'Pre-internship'],
    description:
      'NVIDIA Ignite is a twelve-week summer pre-internship for freshmen and sophomores to work with technical teams on real projects while learning NVIDIA products, engineering culture, and career paths.',
    eligibilitySummary:
      'Current freshmen and sophomores from a wide range of backgrounds; role-specific location, work authorization, and technical requirements should be confirmed when a posting appears.',
    experienceSummary:
      'Students work hands-on with NVIDIA technical experts and gain early exposure to areas such as software, hardware, AI, research, and accelerated computing.',
    detailBasis:
      'Current official NVIDIA U.S. university recruiting page and FY2026 reporting confirm that Ignite remains an active feeder program, but no current Ignite requisition was surfaced.',
    why:
      'A high-value early technical pathway that gives underclassmen practical work and industry context before later internship recruiting.',
    prep:
      'Keep a technical resume and project portfolio ready, search NVIDIA university roles for Ignite language, and verify the exact location and discipline before applying.',
    sourceNote:
      'Official NVIDIA sources confirm the twelve-week freshman and sophomore pre-internship. LuisaE/opportunities also flags Ignite, but opening timing from lead lists is not sufficient for an alert.',
    lastChecked: '2026-12-25',
    statusReviewedAt: '2026-10-05T13:00:00.000Z',
  },
  {
    id: 'citi-freshman-discovery',
    name: 'Freshman Discovery',
    organization: 'Citi',
    category: 'Discovery Program',
    classYears: ['Freshman'],
    timing: 'Spring',
    status: 'watching',
    confidence: 'high',
    funding: 'Varies',
    location: 'Remote (U.S.)',
    url: 'https://jobs.citi.com/early-career-programs-pre-internships',
    previousUrl: '',
    openDate: 'Citi says applications usually open in late March or early April for a May program',
    deadline: 'The next exact application deadline has not been posted',
    tags: ['Finance', 'Career exploration', 'First-year students', 'Virtual'],
    description:
      'Citi Freshman Discovery is a three-day virtual introduction to financial services for first-year students who want foundational industry context before internship recruiting.',
    eligibilitySummary:
      'First-year students of any major enrolled in a four-year bachelor degree program at an accredited U.S. institution; students with limited prior financial-services exposure are encouraged.',
    experienceSummary:
      'The program combines introductory training, workshops, foundational technical skills, and broad exposure to financial-services work and career paths.',
    detailBasis:
      'Current official Citi pre-internship page confirms the audience, U.S.-virtual format, three-day duration, and recurring late-March or early-April application cadence.',
    why:
      'It gives first-year students a structured way to understand financial-services careers before they are expected to choose a later internship track.',
    prep:
      'Prepare a concise interest statement about financial services and watch Citi pre-internship events in March for a live Freshman Discovery listing.',
    sourceNote:
      'Official Citi page confirms the recurring program cadence but does not currently expose a live future-cycle application. Keep the record in monitoring until a dated listing appears.',
    lastChecked: '2026-10-05',
    statusReviewedAt: '2026-10-05T13:00:00.000Z',
  },
  {
    id: 'citi-early-identification',
    name: 'Early Identification',
    organization: 'Citi',
    category: 'Discovery Program',
    classYears: ['Sophomore'],
    timing: 'Winter',
    status: 'expectedSoon',
    confidence: 'high',
    funding: 'Varies',
    location: 'Remote (U.S.)',
    url: 'https://jobs.citi.com/early-career-programs-pre-internships',
    previousUrl: '',
    openDate: 'Citi says December cohorts usually open applications in November',
    deadline: 'The exact December 2026 application deadline has not been posted',
    tags: ['Finance', 'Mentorship', 'Interview preparation', 'Sophomores', 'Virtual'],
    description:
      'Citi Early Identification is a three-week virtual mentorship and training program that helps sophomores explore Citi business areas and prepare for future Summer Analyst recruiting.',
    eligibilitySummary:
      'Sophomores enrolled in a four-year bachelor degree program at a U.S. institution; participants may apply to up to two Citi lines of business.',
    experienceSummary:
      'Participants receive mentorship, technical training, interview preparation, professional development, and exposure to Citi teams for two to three hours per day.',
    detailBasis:
      'Current official Citi pre-internship page confirms March and December cohorts, with applications normally opening in February and November.',
    why:
      'The combination of mentorship, business-track exploration, and interview preparation can help sophomores choose and pursue a financial-services path earlier.',
    prep:
      'Choose up to two business areas, prepare a finance-interest story, and verify that a dated December listing is live before applying or alerting students.',
    sourceNote:
      'The official page supports the recurring November application cadence, not a confirmed live December 2026 application. Treat this as Prepare Now until an official listing appears.',
    lastChecked: '2026-10-05',
    statusReviewedAt: '2026-10-05T13:00:00.000Z',
  },
  {
    id: 'uber-career-prep',
    name: 'Uber Career Prep',
    organization: 'Uber',
    category: 'Fellowship',
    classYears: ['All class years'],
    timing: 'Rolling',
    status: 'watching',
    confidence: 'high',
    funding: 'Unpaid fellowship',
    location: 'Remote',
    url: 'https://jobs.uber.com/en/teams/emerging-talent/careerprep/?countryiso2=us',
    previousUrl: '',
    openDate: 'Watch the official program page for the next application cycle',
    deadline: 'No current application deadline is listed',
    tags: ['Software engineering', 'Mentorship', 'Technical interview prep', 'Undergraduates'],
    description:
      'Uber Career Prep is a virtual software engineering fellowship for undergraduate engineering students who want structured technical practice, mentorship, and a clearer path into technology recruiting.',
    eligibilitySummary:
      'Undergraduate engineering students; the current official page does not publish a specific class-year or next-cycle application requirement.',
    experienceSummary:
      'Fellows complete five technical and professional workshops, receive one-to-one mentorship from an Uber software engineer, practice mock interviews, and complete technical assignments. Uber says the fellowship concludes with a conversion interview for possible internship consideration.',
    detailBasis:
      'Current official Uber Career Prep program and participant-story pages confirm the virtual fellowship model; the next application window is not listed.',
    why:
      'It combines technical interview preparation with direct company mentorship and a potential internship pathway rather than offering generic self-guided practice.',
    prep:
      'Strengthen data structures and algorithms fundamentals, document community impact, and watch for a future application or eligibility update.',
    sourceNote:
      'Official Uber page confirms the active program model and virtual cohorts; zapplyjobs also surfaced it as an underclassman fellowship lead. Do not infer that applications are open without a dated official route.',
    lastChecked: '2026-10-05',
    statusReviewedAt: '2026-10-05T13:00:00.000Z',
  },
  {
    id: 'palantir-launch-spring-program',
    name: 'Palantir Launch: Spring Program',
    organization: 'Palantir',
    category: 'Discovery Program',
    classYears: ['Sophomore'],
    timing: 'Spring',
    status: 'watching',
    confidence: 'medium',
    funding: 'Paid program',
    location: 'New York or Washington, DC',
    url: 'https://www.palantir.com/careers/students/launch/',
    previousUrl: '',
    openDate: 'Watch fall for the next Spring Launch application window',
    deadline: '2025 cycle closed; verify the next current-cycle application deadline',
    tags: ['Software engineering', 'Product engineering', 'Underclassmen', 'Insight program'],
    description:
      'Palantir Launch is a one-week spring insight program for students preparing for technical careers and future Palantir internship pathways.',
    eligibilitySummary:
      'Official 2025 U.S. program targeted bachelor students graduating in 2027 and studying CS, software engineering, or a related technical field.',
    experienceSummary:
      'Students work through interactive workshops, hands-on sessions, Palantir business exposure, and technical problem-solving with travel, lodging, and meals covered for selected participants.',
    detailBasis:
      'Official Palantir Launch page confirms the program model, but applications shown are for a closed 2025 cycle.',
    why:
      'A focused underclassmen discovery path for students interested in product-heavy engineering, data platforms, and complex customer-facing systems.',
    prep:
      'Prepare a technical resume, project examples, and a short story about why Palantir-style engineering problems are worth exploring; watch the fall application window.',
    sourceNote:
      'Official Palantir Launch page is the canonical place to watch for the next Spring Program cycle; next-cycle application dates need verification before alerts.',
    lastChecked: '2026-08-22',
  },
  {
    id: 'palantir-american-tech-fellowship',
    name: 'American Tech Fellowship',
    organization: 'Palantir',
    category: 'Full-Time Alternative',
    classYears: ['All class years'],
    timing: 'Winter',
    status: 'watching',
    confidence: 'medium',
    funding: 'Unpaid training program',
    location: 'Remote',
    url: 'https://www.palantir.com/american-tech-fellowship/',
    actionLabel: 'Fellowship overview',
    deliveryEnabled: false,
    previousUrl: 'https://jobs.lever.co/palantir/0ccbe620-a3ef-41d1-a5c4-68e56b3c91d0',
    openDate: 'Next cohort application window unconfirmed',
    deadline: 'No current application deadline confirmed',
    tags: ['AI', 'AIP', 'Foundry', 'No degree required', 'Full-Time Alternative'],
    description:
      'Palantir American Tech Fellowship is a 12-week remote training fellowship for builders learning to deploy Palantir Foundry and AIP in enterprise, industrial, and national-infrastructure settings.',
    eligibilitySummary:
      'The January 2027 posting required at least 2 years of hands-on work experience, programming proficiency, and a technical background; no formal degree is required.',
    experienceSummary:
      'The 12-week cohort begins January 13, 2027. Fellows attend two live virtual evening sessions each week, spend about 10-15 hours weekly on instruction and project work, build AIP and Foundry deployment skills with Ontologize, and may interview for Palantir or partner-company roles.',
    detailBasis:
      'The January 2027 application deadline has passed. Future eligibility and dates are unconfirmed.',
    why:
      'A useful full-time alternative for builders who may not fit a traditional internship path but already have practical technical experience.',
    prep:
      'Prepare project evidence across software, data, hardware, automation, robotics, or industrial systems for a future application.',
    sourceNote:
      'The program page still links to the retired January 2027 application. A new cohort needs a separate posting.',
    lastChecked: '2026-12-25',
    statusReviewedAt: '2026-12-25T22:35:00.000Z',
  },
  {
    id: 'claude-corps-2027',
    emailHighlight: '$85,000 + benefits · 12-month AI fellowship',
    emailDescription: 'Build AI tools for a mission-driven organization and teach its team to use them.',
    emailLocation: 'Full-time in the US. Relocation may be required.',
    emailEligibility: 'Early career, 18+, with US work authorization without sponsorship.',
    name: 'Claude Corps — Cohort 3',
    organization: 'Anthropic + CodePath',
    category: 'Full-Time Alternative',
    classYears: ['All class years'],
    timing: 'Summer',
    status: 'open',
    confidence: 'high',
    funding: 'Paid full-time fellowship ($85,000 + benefits)',
    location: 'United States; host placement may require relocation',
    programModel: 'cohort',
    programDuration: '12 Months',
    weeklyCommitment: 'Full-time',
    url: 'https://www.anthropic.com/claude-corps/fellow',
    applicationUrl: 'https://job-boards.greenhouse.io/claudecorps/jobs/4402649009',
    monitorUrl: 'https://job-boards.greenhouse.io/claudecorps/jobs/4402649009',
    previousUrl: '',
    openDate: 'Applications are open for Cohort 3, which starts in late August 2027',
    deadline: 'February 28, 2027',
    tags: ['AI', 'Software engineering', 'Product', 'Public interest technology', 'Nonprofits', 'Early career'],
    description: 'Claude Corps is a paid, yearlong fellowship from Anthropic and CodePath that places early-career builders inside mission-driven organizations across the United States. Fellows use Claude to scope and ship practical tools, agents, automations, evaluations, and workflows, then train host teams to maintain what they build.',
    eligibilitySummary: 'Applicants must be at least 18, early in their career, authorized to work in the United States without sponsorship, and willing to relocate for an in-person host placement if needed. No degree or specific technical major is required.',
    experienceSummary: 'Fellows are full-time CodePath employees earning $85,000 plus benefits. The program includes an Anthropic onboarding bootcamp, cohort sessions, technical office hours, relocation support for qualifying placements, and a 12-month project with one host organization.',
    detailBasis: 'CodePath and the live Claude Corps application confirm the February deadline.',
    why: 'A distinctive first-job alternative that gives early-career students and recent graduates paid experience applying AI inside public-interest organizations instead of entering a conventional corporate role.',
    prep: 'Upload both Claude 101 and AI Fluency completion certificates with the application.',
    sourceNote: 'Rolling review for a late August 2027 start. The official form requires both course certificates.',
    editionReviewed: true,
    lastChecked: '2026-12-17',
    statusReviewedAt: '2026-12-18T03:25:00.000Z',
  },
  {
    id: 'adobe-digital-academy',
    name: 'Adobe Digital Academy',
    organization: 'Adobe + General Assembly',
    category: 'Full-Time Alternative',
    classYears: ['All class years'],
    timing: 'Rolling',
    status: 'verifyManually',
    confidence: 'needsReview',
    funding: 'Training scholarship and living stipend; selected learners may receive a paid Adobe internship',
    location: 'Remote training in eligible U.S. states; internship location varies',
    programModel: 'cohort',
    url: 'https://www.adobe.com/about-adobe/corporate-responsibility/education/digital-academy/faq.html',
    previousUrl: '',
    openDate: 'The next confirmed U.S. application cycle has not been posted',
    deadline: 'The official page still references 2025 dates; verify a new cycle before applying',
    tags: ['Software engineering', 'UX design', 'Data science', 'Digital marketing', 'Career transition'],
    description:
      'Adobe Digital Academy gives people from nontraditional backgrounds an accelerated path into software engineering, data science, UX design, or digital marketing through General Assembly training and possible Adobe internship consideration.',
    eligibilitySummary:
      'The program is intended for U.S.-based career changers from nontraditional backgrounds. Eligible states, course requirements, and any current application criteria must be confirmed when Adobe publishes the next cycle.',
    experienceSummary:
      'Scholars receive training tuition and a living stipend. Learners who complete training in good standing and align with Adobe hiring needs may interview for a three-month internship with mentorship and possible full-time conversion.',
    detailBasis:
      'Adobe\'s official FAQ confirms the two-part program model and support, but its dates remain anchored to 2025 and do not establish a current 2026 or 2027 application.',
    why:
      'A distinctive career-transition route into technical and design work, but it should remain monitoring-only until Adobe publishes one unambiguous current-cycle application.',
    prep:
      'Review the training tracks and eligible-state rules, but do not rely on the old dates; ApplyFirst will watch the official Adobe page for a new cycle.',
    sourceNote:
      'The official Adobe FAQ confirms scholarships, living stipends, General Assembly training, and possible paid internships. Current-cycle timing is not reliable enough for a student alert.',
    lastChecked: '2026-11-16',
    statusReviewedAt: '2026-11-16T20:00:00.000Z',
  },
  {
    id: 'jane-street-fttp-2027-ldn',
    closesAt: '2027-01-04T00:00Z',
    manualOpenUntil: '2027-01-01T01:06:00Z',
    name: 'FTTP 2027 — London',
    parentProgramId: 'jane-street-fttp-watch',
    organization: 'Jane Street',
    category: 'Discovery Program',
    discoveryScope: 'reference',
    classYears: ['Freshman'],
    audienceLabel: 'First-year undergraduates',
    timing: 'Spring',
    status: 'open',
    confidence: 'high',
    funding: 'Travel, housing, meals and social activities plus a daily allowance',
    location: 'London, in person',
    programDuration: 'March 21–25, 2027',
    url: 'https://www.janestreet.com/join-jane-street/programs-and-events/fttp/',
    previousUrl: '',
    openDate: '',
    deadline: 'January 3, 2027 at 11:59 PM GMT',
    tags: ['Quantitative trading', 'Technology', 'FTTP'],
    description: 'Focus on Trading and Technology combines classes with a team trading simulation.',
    eligibilitySummary: 'First-year undergraduates interested in STEM. Apply only to the nearest location.',
    why: 'Focus on Trading and Technology combines classes with a team trading simulation.',
    prep: 'Check the official eligibility and participation requirements before applying.',
    sourceNote: 'Focus on Trading and Technology combines classes with a team trading simulation.',
    detailBasis: 'Official program and application review, December 28, 2026.',
    applicationUrl: 'https://www.janestreet.com/apply-fttp-ldn/',
    monitorUrl: 'https://www.janestreet.com/apply-fttp-ldn/',
    editionReviewed: true,
    lastChecked: '2026-12-28',
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
    requiresConfirmation: true,
  },
  {
    id: 'virtu-womens-winternship-watch',
    name: "Women's Winternship",
    organization: 'Virtu Financial',
    category: 'Winternship',
    classYears: ['Sophomore'],
    timing: 'Winter',
    status: 'watching',
    confidence: 'high',
    funding: 'Varies',
    location: 'New York, NY',
    url: 'https://www.virtu.com/careers/',
    previousUrl: 'https://job-boards.greenhouse.io/virtu/jobs/8445018002',
    openDate: 'The prior New York posting is no longer available; watch for the next winternship cycle',
    deadline: 'The next application deadline has not been posted',
    tags: ['Trading', 'Finance', 'Women in tech'],
    description:
      'Virtu Women’s Winternship is a short winter program for students exploring trading, market structure, quantitative thinking, and financial technology.',
    eligibilitySummary:
      'Sophomore-leaning opportunity from the tracked source set; location-specific postings should be checked before applying.',
    experienceSummary:
      'Students get winter-break exposure to quantitative trading, engineering, market-making, and how technology supports electronic trading.',
    detailBasis:
      'The prior official Greenhouse posting is no longer available, while Virtu\'s careers page remains the canonical source for future openings.',
    why:
      'Winternships can create a real signal during school breaks without requiring a full summer internship.',
    prep:
      'Search company careers for winternship language and prepare finance-plus-technology interest notes before fall deadlines.',
    sourceNote:
      'The prior New York Women’s Winternship posting has closed. Monitor Virtu careers for a new location-specific application instead of reusing the expired Greenhouse URL.',
    lastChecked: '2026-11-16',
    statusReviewedAt: '2026-11-16T20:00:00.000Z',
  },
  {
    id: 'google-summer-of-code',
    name: 'Google Summer of Code 2027',
    organization: 'Google',
    category: 'Fellowship',
    discoveryScope: 'core',
    classYears: [],
    audienceLabel: 'New open-source contributors',
    timing: 'Summer',
    status: 'expectedSoon',
    confidence: 'high',
    funding: 'Stipend varies by project size and location',
    location: 'Remote',
    programDuration: 'Community bonding April 29–May 23. Coding starts May 24, 2027.',
    url: 'https://summerofcode.withgoogle.com/',
    previousUrl: '',
    openDate: 'March 15, 2027 at 18:00 UTC',
    deadline: 'March 30, 2027 at 18:00 UTC',
    tags: ['Open source', 'Mentorship', 'Remote'],
    description: 'Submit a contributor proposal to an accepted organization. The earlier organization intake is separate.',
    eligibilitySummary: 'Open to eligible new and beginner open-source contributors; exact contributor rules follow the current GSoC guide.',
    why: 'Submit a contributor proposal to an accepted organization. The earlier organization intake is separate.',
    prep: 'Check the official eligibility and participation requirements before applying.',
    sourceNote: 'Submit a contributor proposal to an accepted organization. The earlier organization intake is separate.',
    detailBasis: 'Official program and intake review, December 17, 2026.',
    monitorUrl: 'https://developers.google.com/open-source/gsoc/timeline',
    editionReviewed: true,
    lastChecked: '2026-12-17',
    statusReviewedAt: '2026-12-18T03:25:00.000Z',
  },
  {
    id: 'outreachy',
    name: 'Outreachy',
    organization: 'Outreachy',
    category: 'Fellowship',
    classYears: ['All class years'],
    timing: 'Rolling',
    status: 'watching',
    confidence: 'high',
    funding: 'Stipend',
    location: 'Remote',
    url: 'https://www.outreachy.org/apply/project-selection/',
    previousUrl: 'https://www.outreachy.org/',
    openDate: 'December 2026 initial applications opened August 24 and are now closed',
    deadline: 'Initial application deadline was August 31, 2026; next round is not posted',
    tags: ['Open source', 'Diversity in tech', 'Remote'],
    description:
      'Outreachy is a paid remote internship program centered on open-source and open-science contribution.',
    eligibilitySummary:
      'Applicants must pass Outreachy eligibility rules; the program especially supports people affected by systemic bias in tech.',
    experienceSummary:
      'Remote mentored contribution period with open-source communities and project maintainers.',
    detailBasis:
      'The official December 2026 cohort page confirms the August 24 opening, August 31 initial deadline, October-November contribution period, and that new initial applications are closed.',
    why:
      'A practical route into open-source contribution, mentorship, and paid technical experience for students who may not yet have internship access.',
    prep:
      'Read eligibility carefully, complete initial applications early, and budget time for contribution periods before final project selection.',
    sourceNote:
      'Official Outreachy application page says initial applications for the December 2026-March 2027 cohort are closed. Only applicants who passed the initial stage proceed to the October 5-November 2 contribution period.',
    lastChecked: '2026-10-04',
    statusReviewedAt: '2026-10-04T14:40:33.036Z',
  },
  {
    id: 'mlh-open-source-fellowship',
    name: 'MLH Open Source Fellowship Track',
    organization: 'Major League Hacking',
    category: 'Fellowship',
    classYears: ['All class years'],
    timing: 'To Be Announced',
    status: 'watching',
    confidence: 'high',
    funding: 'Confirm with the next intake',
    location: 'Remote',
    programModel: 'cohort',
    weeklyCommitment: '20 hrs/week',
    url: 'https://fellowship.mlh.com/programs/open-source',
    previousUrl: 'https://fellowship.mlh.io/',
    openDate: '',
    deadline: '',
    tags: ['Open source', 'Software engineering', 'Remote'],
    description: 'Remote MLH Open Source Fellowship Track with peer collaboration and technical mentoring.',
    eligibilitySummary: 'Confirm track-specific eligibility when the next intake is announced.',
    experienceSummary: 'The Spring 2027 application lists Software Engineering only. Watch for a separate track intake.',
    detailBasis: 'The Spring 2027 application lists Software Engineering only. Watch for a separate track intake.',
    why: 'Internship-alternative experience with real open-source or partner-backed projects, mentors, peers, and a concrete portfolio signal.',
    prep: 'The Spring 2027 application lists Software Engineering only. Watch for a separate track intake.',
    sourceNote: 'The Spring 2027 application lists Software Engineering only. Watch for a separate track intake.',
    editionReviewed: true,
    lastChecked: '2026-12-17',
    statusReviewedAt: '2026-12-18T03:25:00.000Z',
    deliveryEnabled: false,
  },
  {
    id: 'mlh-software-engineering-fellowship',
    recheckBy: '2027-01-04T00:00Z',
    manualOpenUntil: '2027-01-01T01:06:00Z',
    name: 'MLH Fellowship — Software Engineering, Spring 2027',
    organization: 'Major League Hacking',
    category: 'Fellowship',
    discoveryScope: 'core',
    classYears: [],
    audienceLabel: 'Software engineering applicants',
    timing: 'Rolling',
    status: 'open',
    confidence: 'high',
    funding: 'Educational stipend for select programs only',
    location: 'Remote',
    programDuration: 'January 25–April 16, 2027',
    url: 'https://fellowship.mlh.com/programs/software-engineering',
    previousUrl: 'https://fellowship.mlh.com/programs/software-engineering',
    openDate: 'Rolling review',
    deadline: 'January 4, 2027',
    tags: ['Software engineering', 'Mentorship', 'Remote'],
    description: 'Work on a partner’s open- or closed-source project with pairing and code reviews. Apply before December 31 if possible.',
    eligibilitySummary: 'Over 18, student or nonstudent, with at least one prior MLH hackathon or Global Hack Week. Proficient coding and English, availability during ET, PT, GMT or IST business hours, residence outside US-embargoed countries, quiet workspace and video calling equipment required.',
    why: 'Practice engineering with a partner team.',
    prep: 'The December 19 general announcement said December 31. The Software Engineering form lists January 4 for all regions. Neither specifies an hour or zone.',
    sourceNote: 'Use the track-specific date. No extension confirmed. This evidence does not cover the Open Source track.',
    detailBasis: 'Official program and application review, December 28, 2026.',
    editionReviewed: true,
    lastChecked: '2026-12-28',
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
    deliveryEnabled: false,
    requiresConfirmation: false,
    intake: 'rolling',
    monitorUrl: 'https://www.tfaforms.com/4956119',
    applicationUrl: 'https://fellowship.mlh.com/apply',
    weeklyCommitment: '20+ hours a week, Monday, Wednesday and Friday',
  },
  {
    id: 'mlh-web3-engineering-fellowship',
    name: 'MLH Web3 Engineering Fellowship Track',
    organization: 'Major League Hacking',
    category: 'Fellowship',
    classYears: ['All class years'],
    timing: 'To Be Announced',
    status: 'watching',
    confidence: 'high',
    funding: 'Confirm with the next intake',
    location: 'Remote',
    programModel: 'cohort',
    weeklyCommitment: '20 hrs/week',
    url: 'https://fellowship.mlh.com/programs/web3-engineering',
    previousUrl: 'https://fellowship.mlh.io/',
    openDate: '',
    deadline: '',
    tags: ['Web3', 'Blockchain', 'Software engineering', 'Remote'],
    description: 'Remote MLH Web3 Engineering Fellowship Track with peer collaboration and technical mentoring.',
    eligibilitySummary: 'Confirm track-specific eligibility when the next intake is announced.',
    experienceSummary: 'The Spring 2027 application lists Software Engineering only. Watch for a separate track intake.',
    detailBasis: 'The Spring 2027 application lists Software Engineering only. Watch for a separate track intake.',
    why: 'Useful for students who want a structured way to test interest in blockchain engineering without relying on vague Web3 job postings.',
    prep: 'The Spring 2027 application lists Software Engineering only. Watch for a separate track intake.',
    sourceNote: 'The Spring 2027 application lists Software Engineering only. Watch for a separate track intake.',
    editionReviewed: true,
    lastChecked: '2026-12-17',
    statusReviewedAt: '2026-12-18T03:25:00.000Z',
    deliveryEnabled: false,
  },
  {
    id: 'mlh-production-engineering-fellowship',
    name: 'MLH Production Engineering Fellowship Track',
    organization: 'Major League Hacking',
    category: 'Fellowship',
    classYears: ['All class years'],
    timing: 'To Be Announced',
    status: 'watching',
    confidence: 'high',
    funding: 'Confirm with the next intake',
    location: 'Remote',
    programModel: 'cohort',
    weeklyCommitment: '20 hrs/week',
    url: 'https://fellowship.mlh.com/',
    previousUrl: '',
    openDate: '',
    deadline: '',
    tags: ['Production engineering', 'SRE', 'Infrastructure', 'Remote'],
    description: 'Remote MLH Production Engineering Fellowship Track with peer collaboration and technical mentoring.',
    eligibilitySummary: 'Confirm track-specific eligibility when the next intake is announced.',
    experienceSummary: 'The Spring 2027 application lists Software Engineering only. Watch for a separate track intake.',
    detailBasis: 'The Spring 2027 application lists Software Engineering only. Watch for a separate track intake.',
    why: 'Production engineering is a distinct path from general SWE and helps students explore infrastructure, reliability, and systems work earlier.',
    prep: 'The Spring 2027 application lists Software Engineering only. Watch for a separate track intake.',
    sourceNote: 'The Spring 2027 application lists Software Engineering only. Watch for a separate track intake.',
    editionReviewed: true,
    lastChecked: '2026-12-17',
    statusReviewedAt: '2026-12-18T03:25:00.000Z',
    deliveryEnabled: false,
  },
  {
    id: 'coding-it-forward-fellowship',
    name: 'Coding it Forward Fellowship',
    organization: 'Coding it Forward',
    category: 'Fellowship',
    classYears: ['All class years'],
    timing: 'Winter',
    status: 'watching',
    confidence: 'medium',
    funding: 'Paid fellowship',
    location: 'United States',
    url: 'https://codingitforward.com/fellowship',
    previousUrl: '',
    openDate: 'Watch winter for the next fellowship application cycle',
    deadline: 'Verify next-cycle deadline on the official site',
    tags: ['Civic tech', 'Public interest tech', 'Software engineering'],
    description:
      'Coding it Forward Fellowship places early-career technologists in civic and public-interest technology work.',
    eligibilitySummary:
      'Undergraduate, graduate, and early-career eligibility varies by fellowship cycle and placement requirements.',
    experienceSummary:
      'Paid 10-week fellowship across software, product, data, design, cybersecurity, and public-sector teams.',
    detailBasis:
      'Current official fellowship overview confirms the model; next-cycle application dates need confirmation.',
    why:
      'Distinctive path for students who want mission-driven technical work, government context, and public-service impact.',
    prep:
      'Prepare examples of technical ownership, communication with non-technical stakeholders, and interest in public interest technology.',
    sourceNote:
      'Official Coding it Forward page confirms a paid 10-week fellowship across software, product, data, design, and cybersecurity; current-cycle dates need application-page verification.',
    lastChecked: '2026-08-18',
  },
  {
    id: 'hackny-public-interest-lab',
    manualOpenUntil: '2027-01-01T01:06:00Z',
    name: 'Public Interest Lab 2027',
    organization: 'hackNY',
    category: 'Fellowship',
    discoveryScope: 'core',
    classYears: [],
    audienceLabel: 'Early-career technologists',
    timing: 'Summer',
    status: 'open',
    confidence: 'high',
    funding: 'Pro bono volunteer work',
    location: 'New York City, in-person events',
    programDuration: 'June 5–July 31, 2027 events',
    url: 'https://hackny.org/',
    previousUrl: 'https://hackny.org/fellows-program',
    openDate: '',
    deadline: '',
    tags: ['Software engineering', 'Nonprofit', 'Mentorship'],
    description: 'Build and hand over a working software or data project for a New York nonprofit with a mentor.',
    eligibilitySummary: 'Plan to attend at least three of four NYC sessions on June 5, June 26, July 17 and July 31.',
    why: 'Build and hand over a working software or data project for a New York nonprofit with a mentor.',
    prep: 'Check the official eligibility and participation requirements before applying.',
    sourceNote: 'The official 2027 fellow form is available. No fixed deadline confirmed. Attend at least three NYC sessions.',
    detailBasis: 'Official program and application review, December 28, 2026.',
    applicationUrl: 'https://apply.hackny.org/apply/fellow',
    monitorUrl: 'https://apply.hackny.org/apply/fellow',
    weeklyCommitment: 'About 5–10 hours on nights and weekends',
    editionReviewed: true,
    lastChecked: '2026-12-28',
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
    deliveryEnabled: false,
    requiresConfirmation: false,
  },
  {
    requiresConfirmation: true,
    id: 'codepath-career-ready-courses',
    name: 'Career-Ready Courses',
    organization: 'CodePath',
    category: 'Community / Prep Program',
    discoveryScope: 'core',
    classYears: ['All class years'],
    timing: 'Spring',
    status: 'open',
    confidence: 'high',
    funding: 'Free',
    location: 'Virtual',
    programModel: 'cohort',
    weeklyCommitment: '2-10 hrs/week',
    url: 'https://www.codepath.org/courses',
    previousUrl: '',
    openDate: 'Spring 2027 rolling admissions',
    deadline: 'January 31, 2027 at 11:59 PM ET (placement assessments due)',
    tags: ['Technical interview prep', 'Applied AI', 'Cybersecurity', 'Web development'],
    description:
      'CodePath Career-Ready Courses are free 10-week virtual, instructor-led pathways for students building technical depth and recruiting readiness. Current Spring options include Applied AI Engineering for AI apps and open-source contributions, Technical Interview Prep for DS&A and mock interviews, Cybersecurity for Blue Team labs and incident response, and Web Development for full-stack applications.',
    eligibilitySummary: 'You must be 18 or older by the course start and meet US location and college enrollment or alumni requirements. Confirm the degree, major and prerequisite rules for your chosen pathway in the application.',
    experienceSummary:
      'Virtual 10-week coursework with instructor-led sessions, pathway-specific projects or labs, and roughly 2-10 hours per week depending on the course.',
    detailBasis: 'Spring 2027 admissions are rolling. Submit the application early enough to finish placement assessments by January 31.',
    why:
      'Structured technical practice, portfolio projects, and recruiting preparation outside standard coursework.',
    prep:
      'Match the pathway to the next bottleneck: interview prep, AI projects, cybersecurity, or web development.',
    sourceNote: 'The Spring 2027 application portal was checked in a browser. Recheck the course dates and application link before alerting.',
    lastChecked: '2026-12-25',
    statusReviewedAt: '2026-12-25T02:22:00.000Z',
  },
  {
    id: 'basta-code2career',
    name: 'Code2Career',
    organization: 'BASTA',
    category: 'Community / Prep Program',
    discoveryScope: 'core',
    classYears: ['All class years'],
    timing: 'Fall',
    status: 'expectedSoon',
    confidence: 'high',
    funding: 'Free',
    location: 'Virtual',
    url: 'https://www.projectbasta.com/code2career',
    previousUrl: '',
    openDate: 'Spring 2027 applications are expected to open as early as January 2027',
    deadline: 'Next application deadline has not been posted',
    tags: ['Technical interview prep', 'Google mentorship', 'Software engineering', 'Career prep'],
    description:
      'BASTA Code2Career is a 10-week virtual technical interview and career-prep program for CS students. The upcoming Spring 2027 cohort is expected to run from March through May and includes 1:1 mentorship from a Google Software Engineer, technical assessment practice, employer events, live workshops, and access to a curated jobs and internships board.',
    eligibilitySummary:
      'For CS majors at U.S.-based universities graduating between Spring 2027 and Spring 2029 who are on the BASTA platform and complete the required assessment.',
    experienceSummary:
      'Virtual 10-week cohort with Google SWE mentorship, online workshops, technical assessment components, employer exposure, and career resources.',
    detailBasis:
      'Current official BASTA Code2Career page says the Fall 2026 application is closed and Spring 2027 applications are expected to open as early as January.',
    why:
      'Useful for students who need structured technical interview prep, mentorship, and employer exposure before internship or new-grad recruiting.',
    prep:
      'Join the BASTA platform, complete the assessment, practice DS&A and coding assessments, and prepare for the Spring 2027 application window.',
    sourceNote:
      'Official BASTA Code2Career page confirms the Fall 2026 application is closed, the Spring 2027 cohort runs March-May, and applications are expected to open as early as January 2027.',
    lastChecked: '2026-09-26',
  },
  {
    requiresConfirmation: true,
    id: 'mlt-career-prep',
    name: 'Career Prep',
    organization: 'Management Leadership for Tomorrow',
    category: 'Community / Prep Program',
    discoveryScope: 'core',
    classYears: ['Sophomore'],
    timing: 'Fall',
    status: 'open',
    confidence: 'high',
    funding: 'Free',
    location: 'Hybrid',
    url: 'https://mlt.smapply.org/prog/careerprep2029_application/',
    previousUrl: 'https://mlt.org/career-prep/',
    openDate: 'Career Prep 2029 applications opened June 8, 2026',
    deadline: 'February 15, 2027 at 11:59 PM ET',
    tags: ['Career prep', 'Software engineering', 'Technology', 'Mentorship', 'Recruiting support'],
    description:
      'Management Leadership for Tomorrow Career Prep is a long-running coaching and recruiting-support program that starts in sophomore year and continues through senior year. The Software Engineering/Technology track focuses on applying computer science principles, building technical leadership, and preparing for software engineering, data, cybersecurity, web, systems, and application-development roles.',
    eligibilitySummary: 'Sophomore at an accredited four-year college pursuing a bachelor’s degree, graduating Fall 2028, Spring 2029 or Summer 2029. US citizen, permanent resident or DACA participant. Confirm business or technology interest, commitment to MLT’s mission, experience of unequal access to career resources and availability for assignments and seminars.',
    experienceSummary:
      '20+ months of personalized coaching, seminars, interview preparation, job-search guidance, professional network access, employer connections, and recruiting support.',
    detailBasis: 'The technology priority deadline was November 1, 2026. January 15, 2027 is a general deadline. February 15 is final.',
    why:
      'High-leverage career-prep pathway for sophomores who want coaching, employer access, and structured recruiting support before internships and full-time recruiting intensify.',
    prep: 'Prepare a resume and examples of leadership and commitment to MLT’s mission. Aim for the January 15 general round.',
    sourceNote: 'The Career Prep 2029 portal lists February 15, 2027 as the final deadline. Priority rounds have separate dates.',
    lastChecked: '2026-12-25',
    statusReviewedAt: '2026-12-25T02:22:00.000Z',
  },
  {
    id: 'mlt-ascend-career-accelerator-2027',
    name: 'Ascend: Career Accelerator',
    organization: 'Management Leadership for Tomorrow',
    category: 'Community / Prep Program',
    discoveryScope: 'core',
    classYears: ['Freshman'],
    timing: 'Winter',
    status: 'open',
    confidence: 'high',
    funding: 'Not listed',
    location: 'Virtual',
    programModel: 'cohort',
    commitmentDetail: 'Monthly sessions',
    url: 'https://mlt.smapply.org/prog/ascend_scholar/',
    previousUrl: '',
    openDate: 'Applications opened November 2, 2026',
    deadline: 'January 4, 2027 at 11:59 PM ET',
    tags: ['Access & Prep', 'Technology', 'Business', 'Career coaching', 'First-generation students', 'Freshmen'],
    description:
      'MLT Ascend: Career Accelerator is an early-college coaching and career-exploration program for students interested in business or technology. Scholars build a professional toolkit, explore career interests, develop a peer and industry network, and receive structured programming designed to prepare them for later recruiting opportunities.',
    eligibilitySummary: 'Enrolled recent high school graduates or freshmen graduating in fall 2029, spring 2030 or summer 2030. US citizen, permanent resident or DACA participant. Four-year degree plans, 3.0 college GPA, business or technology interest, commitment to the MLT mission, experience with inequitable access to career resources, interest in Career Prep and monthly participation required.',
    experienceSummary:
      'Virtual monthly assignments and required seminars, personalized coaching, peer and industry connections, and career exploration. Successful completion may lead to preferred admission to MLT Career Prep. The program begins January 27, 2027.',
    detailBasis: 'The MLT application confirms the final review deadline and participation requirements.',
    why:
      'A strong freshman-specific bridge into business and technology careers for students who may not yet have access to established professional networks or recruiting preparation.',
    prep:
      'Apply before January 4 and prepare a current resume, college transcript, examples of academic performance and initiative, and a clear explanation of your business or technology interests and connection to MLT’s mission.',
    sourceNote:
      'The official application confirms freshman and recent-high-school-graduate eligibility, all-major access, virtual monthly requirements, the January 27 start, possible preferred admission to Career Prep, and the January 4 deadline.',
    lastChecked: '2026-12-19',
    statusReviewedAt: '2026-12-19T04:22:29.008Z',
    requiresConfirmation: true,
  },
  {
    id: 'loreal-usa-fellowship-2027',
    name: "L'Oréal USA Fellowship Program",
    organization: "L'Oréal USA",
    category: 'Discovery Program',
    classYears: ['Sophomore'],
    timing: 'Spring',
    status: 'open',
    confidence: 'high',
    funding: 'Compensation not specified',
    location: 'Virtual across the United States',
    programModel: 'cohort',
    programDuration: 'February-August 2027',
    commitmentDetail: 'Monthly programming',
    url: 'https://careers.loreal.com/en/job/new-york/2027-l-oreal-usa-fellowship-program/3456/46557101440',
    previousUrl: '',
    openDate: 'Applications are open for the 2027 fellowship',
    deadline: 'December 31, 2026',
    tags: ['Access & Prep', 'Business discovery', 'Leadership', 'Mentorship', 'Consumer industry', 'Sophomores'],
    description:
      "The L'Oréal USA Fellowship is a virtual professional-development and business-discovery program for sophomores. Monthly sessions introduce fellows to different areas of L'Oréal, including consumer-focused business work, marketing, operations, digital and technology, finance, and research and innovation.",
    eligibilitySummary:
      'Undergraduates graduating between December 2028 and June 2029 who attend an accredited four-year U.S. college may apply. Final-year community college students transferring into a four-year bachelor program within the same graduation window are also eligible. Applicants need demonstrated extracurricular leadership; the official posting lists no required major or GPA.',
    experienceSummary:
      "Fellows join monthly virtual programming from February through August, work through a consumer-focused business challenge, develop networking and leadership skills, receive mentorship, and learn about potential career opportunities across L'Oréal. Compensation is not stated in the fellowship description.",
    detailBasis:
      'The current official 2027 posting confirms the virtual format, February-August monthly programming, graduation window, community-college transfer path, leadership requirement, application components, and December 31 deadline.',
    why:
      'A major company-sponsored sophomore program that gives students broad business exposure, mentorship, and early access before traditional internship recruiting intensifies.',
    prep:
      'Prepare a 200-400 word leadership example and a two-to-three-minute YouTube video describing what diversity means to you and how companies should support inclusion.',
    sourceNote:
      "The official L'Oréal posting says the 2027 virtual fellowship is open through December 31, 2026. It does not restrict applicants to a particular major or state that the fellowship is paid, so compensation remains unconfirmed.",
    lastChecked: '2026-12-25',
    statusReviewedAt: '2026-11-20T07:42:11.959Z',
  },
  {
    id: 'forage-virtual-experience',
    name: 'Virtual Work Experience Programs',
    organization: 'Forage',
    category: 'Community / Prep Program',
    classYears: ['All class years'],
    timing: 'Rolling',
    status: 'watching',
    confidence: 'high',
    funding: 'Free',
    location: 'Virtual',
    url: 'https://www.theforage.com/',
    previousUrl: '',
    openDate: 'Open year-round',
    deadline: 'Program-specific',
    tags: ['Virtual experience', 'Career exploration', 'Beginner-friendly'],
    description:
      'Forage hosts free virtual job simulations that let students try realistic tasks from companies and career paths.',
    eligibilitySummary:
      'Generally open access; individual simulations may be better suited to specific roles or skill levels.',
    experienceSummary:
      'Self-paced virtual tasks that can help students learn role language, workflows, and portfolio talking points.',
    detailBasis:
      'Current public Forage platform model is rolling; ApplyFirst treats this as a prep resource, not an opening alert.',
    why:
      'Helpful for freshmen and sophomores who need low-friction exposure to industry workflows before applying to selective internships.',
    prep:
      'Use this as exploration and language-building, then convert completed programs into stronger project and interview stories.',
    sourceNote: 'Inspired by the repo special programs and resources section.',
    lastChecked: '2026-07-10',
  },
  {
    id: 'new-technologists-academy',
    name: 'The New Technologists',
    organization: 'The New Technologists',
    category: 'Fellowship',
    classYears: ['Freshman', 'Sophomore', 'All class years'],
    timing: 'Rolling',
    status: 'watching',
    confidence: 'medium',
    funding: 'Stipend',
    location: 'In person or virtual by track',
    url: 'https://newtechnologists.com/',
    previousUrl: '',
    openDate:
      'Academy is summer; Fellowship runs January through September. Watch winter/spring for Academy and fall/winter for Fellowship updates.',
    deadline: 'Verify exact next-cycle Academy or Fellowship deadline on official site',
    tags: ['Underclassmen', 'AI projects', 'Mentorship', 'Web development', 'Professional development'],
    description:
      'The New Technologists is a paid career-launching tech program with two tracks: the Academy, a 7-week in-person experience for college freshmen and sophomores, and the Fellowship, a 9-month virtual part-time experience for emerging technologists.',
    eligibilitySummary:
      'Academy targets college freshmen and sophomores; Fellowship targets early-career technologists. Exact next-cycle criteria should be checked when applications reopen.',
    experienceSummary:
      'Students build technical confidence through AI or web projects, product lifecycle exposure, React/web development, coding challenges, mentorship, and professional development.',
    detailBasis:
      'Official site describes Academy and Fellowship tracks, but visible cycle details still need next-cycle confirmation.',
    why:
      'A strong early-program signal because it combines paid hands-on technical training, mentorship, professional development, and access for students from nontraditional or underestimated backgrounds.',
    prep:
      'Prepare a clear story around curiosity, project-building, collaboration, and why hands-on technical exposure would help you convert potential into a stronger tech path.',
    sourceNote:
      'Official site describes TNT Academy as a 7-week in-person program for college freshmen and sophomores and TNT Fellowship as a 9-month virtual professional and technical development experience.',
    lastChecked: '2026-08-18',
  },
  {
    requiresConfirmation: true,
    id: 'seo-tech-developer-core',
    name: 'SEO Tech Developer',
    organization: 'SEO',
    category: 'Community / Prep Program',
    discoveryScope: 'core',
    classYears: ['Sophomore'],
    timing: 'Summer',
    status: 'expectedSoon',
    confidence: 'high',
    funding: '$5,000 residency stipend',
    location: 'Virtual',
    url: 'https://tech.seo-usa.org/',
    previousUrl: '',
    openDate: 'January 12, 2027',
    deadline: 'March 1, 2027',
    tags: ['Sophomore', 'Interview prep', 'Technical training', 'Stipend'],
    description:
      'SEO Tech Developer is a technical training and career-prep program for sophomore CS and software engineering students.',
    eligibilitySummary: 'US citizenship and programming experience required. Sophomores at accredited four-year US colleges and qualifying transfer students may apply. All majors considered. A GPA of 3.0 or higher is preferred.',
    experienceSummary:
      'Technical training, mentoring, interview preparation, and professional development with a listed stipend.',
    detailBasis: 'The core application window is separate from the First-Year Academy window.',
    why:
      'A free intensive program for sophomore CS and software engineering students, with technical training, mentoring, interview prep, and a listed stipend.',
    prep:
      'Prepare resume, programming-language examples, and a story about why structured technical coaching will help you compete for stronger internships.',
    sourceNote: 'The updated Core page lists January 12 through March 1, 2027. The FAQ lists March 15 and the linked form is for 2026. Hold until the new Core form and dates are verified.',
    lastChecked: '2026-12-25',
    statusReviewedAt: '2026-12-25T02:22:00.000Z',
  },
  {
    id: 'seo-tech-developer-first-year-academy',
    name: 'SEO Tech Developer First-Year Academy',
    organization: 'SEO',
    category: 'Community / Prep Program',
    discoveryScope: 'core',
    classYears: ['Freshman'],
    timing: 'Spring',
    status: 'open',
    confidence: 'high',
    funding: 'Free',
    location: 'Virtual',
    url: 'https://tech.seo-usa.org/',
    previousUrl: '',
    openDate: 'December 14, 2026',
    deadline: 'February 7, 2027',
    tags: ['Freshman', 'Python basics', 'Portfolio project', 'Training'],
    description:
      'SEO Tech Developer First-Year Academy helps first-year students build foundational programming and career readiness.',
    eligibilitySummary: 'First-year college students interested in computer science. The summer phase is for graduates of the spring phase.',
    experienceSummary:
      'Two-part training structure with spring foundations and summer project or technical development work.',
    detailBasis: 'The Academy section lists the December 14 to February 7 window and links to a 2027 form.',
    why:
      'A first-year pathway that helps students build foundational coding confidence and prepare for later technical programs before sophomore recruiting pressure arrives.',
    prep: 'Review the spring Python schedule and the summer project commitment.',
    sourceNote:
      'Official site describes a two-part first-year training program with spring and summer phases.',
    lastChecked: '2026-12-19',
    applicationUrl: 'https://airtable.com/appJ31tt47KUl44kV/pag19PqUspwn3q16r/form',
    requiresConfirmation: true,
    statusReviewedAt: '2026-12-19T04:22:29.008Z',
  },
  {
    id: 'expedition-ey',
    name: 'Expedition EY',
    organization: 'EY',
    category: 'Discovery Program',
    discoveryScope: 'core',
    classYears: ['Freshman', 'Sophomore'],
    audienceLabel: 'First- and second-year students, including community college students',
    timing: 'Spring',
    status: 'expectedSoon',
    confidence: 'needsReview',
    funding: 'Not listed yet',
    location: 'Not listed yet',
    url: 'https://www.ey.com/en_us/careers/students-and-entry-level-professionals',
    actionLabel: 'Explore EY Careers',
    openDate: '',
    deadline: '',
    tags: ['EXP+', 'Leadership', 'Accounting', 'Business', 'Finance', 'Technology', 'Engineering',
      'Sustainability', 'Mathematics', 'Statistics', 'Undeclared', 'Community college'],
    description: 'Explore careers at EY and build professional skills. EXP+ is a related leadership pathway for current or aspiring sophomore leaders. The interest form and dates await confirmation.',
    eligibilitySummary: 'EY welcomes first- and second-year students generally two or more years from graduation, including community college students and students who have not chosen a major.',
    experienceSummary: 'Explore your interests across business, technology and related fields. EXP+ offers additional leadership development for sophomores.',
    why: 'Explore potential career paths before choosing a major or specialization. Sophomores can also explore leadership through EXP+.',
    prep: 'List the career paths you want to explore and questions for EY. Check the official interest form when it becomes available.',
    detailBasis: 'The announcement lists January 18–February 5 for expressions of interest, March 1–26 for Expedition EY and April 5–16 for EXP+. The year and dates are unverified.',
    sourceNote: 'Recruiter announcement only. Check for an official EY interest form for January 18–February 5. EXP+ is a related pathway, not a separate confirmed application.',
    lastChecked: '2026-12-28',
    monitoringEnabled: false,
    deliveryEnabled: false,
    reviewHold: true,
    editionReviewed: true,
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
  },
  {
    id: 'headstart-fellowship-watch',
    name: 'HeadStart Fellowship — Spring 2027',
    organization: 'HeadStart Fellowship',
    category: 'Fellowship',
    classYears: ['Freshman', 'Sophomore'],
    timing: 'Spring',
    status: 'closed',
    requiresConfirmation: true,
    confidence: 'high',
    funding: '$25 deposit, refundable on successful completion',
    location: 'Virtual',
    url: 'https://www.headstartfellowship.com/fellowship',
    previousUrl: '',
    monitorUrl: 'https://apply.headstartfellowship.com/',
    applicationUrl: 'https://apply.headstartfellowship.com/',
    openDate: '',
    deadline: 'December 27, 2026 at 11:59 PM EST',
    tags: ['Mentorship', 'Career prep', 'Underclassmen', 'Virtual'],
    description:
      'HeadStart Fellowship is a virtual underclassmen fellowship focused on mentorship, career preparation, and early recruiting confidence.',
    eligibilitySummary: 'First- or second-year students at US colleges expecting a bachelor’s degree in fall 2028 through fall 2030. Eligible community college, transfer and international students may participate.',
    experienceSummary:
      'Virtual mentorship and education-style programming for students preparing for technical opportunities.',
    detailBasis: 'Deadline passed. New intake requires separate verification.',
    why:
      'A mentorship and education-style fellowship that appears frequently in underclassmen opportunity lists as an early career preparation path.',
    prep: 'The Spring 2027 form is closed. Check for a separately announced intake.',
    sourceNote: 'The application explicitly says closed. The FAQ lists December 27, 2026 at 11:59 PM ET. Ignore the stale open banner.',
    lastChecked: '2026-12-28',
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
    actionLabel: 'View official source',
    closedEdition: true,
    programDuration: 'Starts January 18, 2027',
    weeklyCommitment: '3–4 hours per week, attendance required',
    editionReviewed: true,
  },
  {
    id: 'hack-diversity-fellowship-watch',
    name: 'Hack.Diversity Fellowship',
    organization: 'Hack.Diversity',
    category: 'Fellowship',
    classYears: ['All class years'],
    timing: 'Winter',
    status: 'watching',
    confidence: 'medium',
    funding: 'Paid program',
    location: 'Boston or NYC region',
    url: 'https://www.hackdiversity.com/',
    previousUrl: '',
    openDate: 'Watch fall and winter for the next fellowship application page',
    deadline: 'Verify the current application deadline on the official application page',
    tags: ['Internship matching', 'Technical training', 'Underrepresented students'],
    description:
      'Hack.Diversity Fellowship is a nine-month career-launch program that develops underrepresented technical talent and connects fellows with paid internships at partner companies.',
    eligibilitySummary:
      'Regional and cohort eligibility must be verified on the current application page; official public copy highlights Boston and New York City.',
    experienceSummary:
      'Fellows complete professional-skills development, technical team projects, industry exposure, and a 40-hour-per-week paid internship with a host company.',
    detailBasis:
      'Current official site confirms the model; current-cycle application page was not confirmed in the audit.',
    why:
      'A strong internship-matching model for students who would benefit from structured technical training, partner access, and support through placement.',
    prep:
      'Verify city eligibility, polish resume, and prepare examples of persistence, collaboration, and technical learning.',
    sourceNote:
      'Official Hack.Diversity site confirms the nine-month fellowship model, Boston/New York focus, and paid host-company internship outcome, but a current-cycle application page was not found during this audit.',
    lastChecked: '2026-08-22',
  },
  {
    id: 'jane-street-see-watch',
    closesAt: '2027-01-04T00:00Z',
    manualOpenUntil: '2027-01-01T01:06:00Z',
    name: 'SEE 2027 — London',
    organization: 'Jane Street',
    category: 'Discovery Program',
    classYears: [],
    timing: 'Spring',
    status: 'open',
    confidence: 'high',
    funding: 'Travel, housing, meals and a daily allowance',
    location: 'London, in person',
    url: 'https://www.janestreet.com/join-jane-street/programs-and-events/see/',
    previousUrl: '',
    openDate: '',
    deadline: 'January 3, 2027 at 11:59 PM GMT',
    tags: ['Computer science', 'Math', 'Finance', 'Insight program'],
    description: 'Explore software engineering, trading and research, or strategy and product at Jane Street.',
    eligibilitySummary: 'Enrolled at a university in Austria, Belgium, Denmark, Finland, Germany, the Netherlands, Norway, Sweden or Switzerland. Apply only to the nearest location.',
    experienceSummary: 'Hands-on workshops and exercises. No finance experience required.',
    detailBasis: 'Official program and application review, December 28, 2026.',
    why: 'Explore different roles in quantitative finance.',
    prep: 'Confirm London attendance and university location.',
    sourceNote: 'The London application lists March 29–April 3 availability. The deadline applies to London only.',
    lastChecked: '2026-12-28',
    deliveryEnabled: false,
    requiresConfirmation: false,
    discoveryScope: 'reference',
    audienceLabel: 'Students at universities in nine European countries',
    programDuration: 'March 29–April 3, 2027',
    monitorUrl: 'https://www.janestreet.com/apply-see-ldn/',
    applicationUrl: 'https://www.janestreet.com/apply-see-ldn/',
    editionReviewed: true,
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
  },
  {
    id: 'jpmorgan-career-ed-you-watch',
    name: 'Career.edYOU Academy',
    organization: 'JPMorgan Chase',
    category: 'Discovery Program',
    classYears: ['Sophomore'],
    timing: 'Spring',
    status: 'watching',
    confidence: 'medium',
    funding: 'Varies',
    location: 'Varies by program',
    url: 'https://www.jpmorganchase.com/careers/explore-opportunities/programs/career-edyou',
    previousUrl: '',
    openDate: 'Registration is currently closed; watch fall and winter for the next sophomore cohort',
    deadline: 'Verify the next registration deadline when JPMorganChase reopens locations',
    tags: ['Finance', 'Technology', 'Career exposure', 'Sophomore'],
    description:
      'Career.edYOU Academy is a JPMorgan Chase early insight program for sophomores exploring finance, technology, and career paths.',
    eligibilitySummary:
      'U.S. college sophomores per official page; registration is currently closed.',
    experienceSummary:
      'Career exposure programming tied to JPMorgan Chase opportunities and business/technology paths.',
    detailBasis:
      'Current official JPMorgan Chase page confirms the program but says registration is closed.',
    why:
      'Bank early-insight programs can help sophomores understand financial technology roles before applying for larger internship pipelines.',
    prep:
      'Search JPMorgan Chase careers directly, confirm the program name and location, and prepare a finance-plus-technology interest story.',
    sourceNote:
      'Official JPMorganChase page confirms Career.edYOU for U.S. college sophomores and says registration is currently closed.',
    lastChecked: '2026-08-18',
  },
  {
    id: 'jpmorgan-code-for-good',
    name: 'Code for Good',
    organization: 'JPMorgan Chase',
    category: 'Discovery Program',
    classYears: ['All class years'],
    timing: 'Fall',
    status: 'watching',
    confidence: 'high',
    funding: 'Free',
    location: 'Brooklyn, NY or Columbus, OH',
    url: 'https://jpmc.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001/job/210773759',
    previousUrl: 'https://www.jpmorganchase.com/careers/explore-opportunities/programs/tfsg-hackathons',
    openDate: 'The 2026 Brooklyn and Columbus events have ended; watch for the next Code for Good cycle',
    deadline: 'The next application deadlines have not been posted',
    tags: ['Hackathon', 'Software engineering', 'Civic tech', 'Nonprofit', 'Brooklyn', 'Columbus'],
    description:
      'Code for Good is JPMorgan Chase’s Tech for Social Good hackathon where students build technology solutions for nonprofit organizations with guidance from JPMorgan technologists.',
    eligibilitySummary:
      'Official page says Code for Good is for students enrolled in a bachelor’s degree program or a JPMorganChase-sponsored program; location-specific applications vary.',
    experienceSummary:
      'Students work in teams with technologist mentors, solve real nonprofit problems, and learn more about JPMorgan Chase technology career paths tied to specific office-location interests.',
    aboutHighlights: [
      'Brooklyn, NY: October 16-17, 2026. For students interested in Jersey City, New York, Palo Alto, Chicago, or Wilmington. Application deadline: September 18, 2026.',
      'Columbus, OH: November 6-7, 2026. For students interested in Columbus, Plano, Houston, or Tampa. Application deadline: October 9, 2026.',
    ],
    detailBasis:
      'Official JPMorgan Chase Tech for Social Good Hackathons page lists Code for Good, eligibility, locations, and the apply path.',
    why:
      'A strong event-style pathway for students to prove coding ability, social-impact interest, and teamwork before internship conversion.',
    prep:
      'Choose the event tied to your preferred office locations, prepare a resume, complete any coding challenge promptly, and be ready to discuss nonprofit problem solving and team tradeoffs.',
    sourceNote:
      'The 2026 Brooklyn and Columbus deadlines and event dates have passed. Monitor JPMorgan Chase for the next location-specific Code for Good application.',
    lastChecked: '2026-11-16',
    statusReviewedAt: '2026-11-16T20:00:00.000Z',
  },
  {
    id: 'bloomberg-nextgen-leadership-summit',
    name: 'NextGen Leadership Summit',
    organization: 'Bloomberg',
    category: 'Discovery Program',
    classYears: ['Sophomore'],
    timing: 'Summer',
    status: 'watching',
    confidence: 'medium',
    funding: 'Free',
    location: 'New York, NY',
    url: 'https://bloomberg.com/company/early-career/',
    actionLabel: 'Bloomberg Early Careers',
    deliveryEnabled: false,
    monitorUrl: 'https://bloomberg.avature.net/events/EventDetailsPage?jobId=21511&source=LinkedIn&tags=lvalleburgue',
    openDate: 'Next application window unconfirmed',
    deadline: 'No current deadline confirmed',
    tags: ['Analytics', 'Sales', 'Finance', 'Leadership'],
    description:
      'Bloomberg NextGen Leadership Summit is an early-career leadership and career-readiness event for students exploring Bloomberg’s financial data, analytics, client-service, and business-technology paths.',
    eligibilitySummary:
      'The 2026 eligibility terms are historical. Check the next official event listing for graduation and work authorization requirements.',
    experienceSummary:
      'Students attend leadership, communication, and career-readiness programming, network with Bloomberg employees and recruiters, and learn about Bloomberg products, culture, and future internship or full-time paths.',
    detailBasis:
      'The August 2026 event link no longer resolves. The career site is for reference only.',
    why:
      'Useful for students interested in finance, analytics, client-facing technology, and Bloomberg internship pathways.',
    prep:
      'Watch for an official listing for the next New York summit.',
    sourceNote:
      'The prior event page returned 404. Keep Watch preferences and require a confirmed new event before any alerts.',
    lastChecked: '2026-12-25',
  },
  {
    id: 'jane-street-bridge-watch',
    closesAt: '2027-01-04T00:00Z',
    manualOpenUntil: '2027-01-01T01:06:00Z',
    name: 'Bridge 2027 — London',
    organization: 'Jane Street',
    category: 'Discovery Program',
    discoveryScope: 'reference',
    classYears: ['Freshman', 'Sophomore'],
    audienceLabel: 'First- and second-year students',
    timing: 'Spring',
    status: 'open',
    confidence: 'high',
    funding: 'Travel, housing, meals and social activities',
    location: 'London, in person',
    programDuration: 'April 1–3, 2027',
    url: 'https://www.janestreet.com/join-jane-street/programs-and-events/bridge/',
    previousUrl: '',
    openDate: '',
    deadline: 'January 3, 2027 at 11:59 PM GMT',
    tags: ['Strategy and product', 'Trading', 'Finance', 'Insight program'],
    description: 'Explore strategy and product or institutional sales and trading in London.',
    eligibilitySummary: 'First- or second-year university students graduating in 2029.',
    why: 'Explore strategy and product or institutional sales and trading in London.',
    prep: 'Check the official eligibility and participation requirements before applying.',
    sourceNote: 'Explore strategy and product or institutional sales and trading in London.',
    detailBasis: 'Official program and application review, December 28, 2026.',
    applicationUrl: 'https://www.janestreet.com/apply-bridge-ldn/',
    editionReviewed: true,
    lastChecked: '2026-12-28',
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
    requiresConfirmation: true,
    monitorUrl: 'https://www.janestreet.com/apply-bridge-ldn/',
  },
  {
    id: 'jane-street-focus-watch',
    name: 'FOCUS',
    organization: 'Jane Street',
    category: 'Discovery Program',
    classYears: ['Freshman'],
    timing: 'To Be Announced',
    status: 'watching',
    confidence: 'high',
    funding: 'Varies',
    location: 'Multi-day program',
    url: 'https://www.janestreet.com/join-jane-street/programs-and-events/focus/',
    previousUrl: '',
    openDate: '',
    deadline: '',
    tags: ['Trading', 'Technology', 'STEM access', 'Freshman'],
    description: 'FOCUS introduces first-year university students to Jane Street’s trading and technology models through a multi-day program for students who have experienced barriers to advanced STEM access.',
    eligibilitySummary: 'First-year university students with barriers to advanced STEM educational access; exact cycle criteria should be verified.',
    experienceSummary: 'Students learn through finance, trading, technology, and problem-solving activities designed for early exposure.',
    detailBasis: 'Notification signup only. No current FOCUS application verified.',
    why: 'Strong freshman-facing finance and technology exposure before larger quant recruiting becomes crowded.',
    prep: 'Notification signup only. No current FOCUS application verified.',
    sourceNote: 'Notification signup only. No current FOCUS application verified.',
    editionReviewed: true,
    lastChecked: '2026-12-17',
    statusReviewedAt: '2026-12-18T03:25:00.000Z',
    deliveryEnabled: false,
  },
  {
    id: 'jane-street-in-focus-watch',
    name: 'IN FOCUS',
    organization: 'Jane Street',
    category: 'Discovery Program',
    classYears: ['All class years'],
    timing: 'Spring',
    status: 'watching',
    confidence: 'high',
    funding: 'Travel, housing, meals, and daily expenses',
    location: 'Location-specific sessions',
    url: 'https://www.janestreet.com/join-jane-street/programs-and-events/in-focus/',
    previousUrl: '',
    openDate: 'Applications will reopen later for the May 2027 program',
    deadline: 'Next application deadline has not been posted',
    tags: ['Trading', 'Software engineering', 'Strategy and product', 'STEM access'],
    description:
      'IN FOCUS is a multi-day Jane Street program where students learn how the firm approaches trading, software engineering, and strategy and product work. Trading participants study probability, market structure, arbitrage, and mock trading; software engineering participants use OCaml and build components of an electronic trading simulation; strategy and product participants work through cross-functional case studies.',
    eligibilitySummary:
      'Current undergraduate students who have experienced barriers to advanced STEM educational access; the official page describes a broad range of qualifying personal, financial, educational, and community circumstances.',
    experienceSummary:
      'A few days of classes, games, technical exercises, and team-specific activities across trading, software engineering, or strategy and product.',
    detailBasis:
      'The current official IN FOCUS page says program dates are moving to May 2027 and applications will reopen later.',
    why:
      'Useful for students comparing quant trading, software engineering, and strategy/product paths in one program.',
    prep:
      'Choose the track that best matches your interests, prepare examples of technical curiosity, and sign up for Jane Street session notifications.',
    sourceNote:
      'Official Jane Street page confirms the three tracks, covered travel/housing/meals, and the move to May 2027; it explicitly says applications will reopen later.',
    lastChecked: '2026-09-26',
  },
  {
    id: 'jane-street-insight-watch',
    closesAt: '2027-01-04T00:00Z',
    manualOpenUntil: '2027-01-01T01:06:00Z',
    name: 'INSIGHT 2027 — London',
    organization: 'Jane Street',
    category: 'Discovery Program',
    discoveryScope: 'reference',
    classYears: [],
    audienceLabel: 'EMEA students',
    timing: 'Spring',
    status: 'open',
    confidence: 'high',
    funding: 'Travel, housing, meals and social activities plus a daily allowance',
    location: 'London, in person',
    programDuration: 'April 5–10, 2027',
    url: 'https://www.janestreet.com/join-jane-street/programs-and-events/insight/',
    previousUrl: '',
    openDate: '',
    deadline: 'January 3, 2027 at 11:59 PM GMT',
    tags: ['Women in tech', 'Trading', 'Computer science', 'Math'],
    description: 'Choose software engineering, trading and research, or strategy and product.',
    eligibilitySummary: 'Women, transgender and gender-expansive students enrolled in Europe, the Middle East or Africa and available April 5–10. Apply to the nearest office only.',
    why: 'Choose software engineering, trading and research, or strategy and product.',
    prep: 'Check the official eligibility and participation requirements before applying.',
    sourceNote: 'Choose software engineering, trading and research, or strategy and product.',
    detailBasis: 'Official program and application review, December 28, 2026.',
    applicationUrl: 'https://www.janestreet.com/apply-insight-ldn/',
    editionReviewed: true,
    lastChecked: '2026-12-28',
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
    requiresConfirmation: true,
    monitorUrl: 'https://www.janestreet.com/apply-insight-ldn/',
  },
  {
    id: 'jane-street-jsip-watch',
    name: 'Jane Street Immersion Program',
    organization: 'Jane Street',
    category: 'Fellowship',
    classYears: ['Freshman', 'Sophomore'],
    timing: 'Summer',
    status: 'watching',
    confidence: 'medium',
    funding: 'Scholarship',
    location: 'New York, NY',
    url: 'https://www.janestreet.com/join-jane-street/programs-and-events/jsip/',
    previousUrl: '',
    openDate: 'The 2026 cycle has ended; monitor Jane Street for the next JSIP announcement',
    deadline: 'Next application deadline has not been posted',
    tags: ['Software engineering', 'OCaml', 'Underclassmen', 'STEM access'],
    description:
      'JSIP is a multi-week summer immersion program where first- and second-year students build software engineering skills, learn OCaml and functional programming, and complete structured projects.',
    eligibilitySummary:
      'First- or second-year undergraduates with aspirations in software engineering who have experienced barriers to access and opportunity within CS.',
    experienceSummary:
      'Fellows learn from full-time Jane Street software engineers, study CS fundamentals and OCaml, build larger SWE projects, and receive a scholarship plus covered housing/travel/meals.',
    detailBasis:
      'The former JSIP URL now redirects to Jane Street’s general programs page, where JSIP is not currently listed as accepting applications.',
    why:
      'One of the strongest underclassmen technical programs for students interested in functional programming, finance technology, and rigorous software engineering.',
    prep:
      'Prepare programming coursework evidence, project examples, and a clear explanation of barriers to CS access and technical curiosity.',
    sourceNote:
      'Previous-cycle official material confirmed first/second-year eligibility, a multi-week NYC program, covered costs, and a scholarship. The current Jane Street programs page does not list an active JSIP application.',
    lastChecked: '2026-09-26',
  },
  {
    id: 'jane-street-preview-watch',
    name: 'Preview',
    organization: 'Jane Street',
    category: 'Discovery Program',
    classYears: ['All class years'],
    timing: 'Rolling',
    status: 'watching',
    confidence: 'high',
    funding: 'Varies',
    location: 'Daylong program',
    url: 'https://www.janestreet.com/join-jane-street/programs-and-events/preview/',
    previousUrl: '',
    openDate: 'Sign up to be notified about upcoming Preview sessions',
    deadline: 'No current application deadline is posted',
    tags: ['Finance', 'Career exploration', 'Daylong program'],
    description:
      'Preview is a daylong Jane Street program for current university students, including undergraduate, graduate, and PhD students, to learn about the firm.',
    eligibilitySummary:
      'Current university students; exact session criteria should be checked before applying.',
    experienceSummary:
      'Short-format exposure to Jane Street’s people, roles, problem-solving culture, and career paths.',
    detailBasis:
      'The official Preview detail page describes the daylong program but currently offers only a notification signup for upcoming sessions.',
    why:
      'Good low-commitment way to learn whether Jane Street’s finance and technical environment is worth deeper pursuit.',
    prep:
      'Use Preview as a first touchpoint, then decide whether FTTP, SEE, INSIGHT, or another track fits better.',
    sourceNote:
      'Official Preview page currently says to sign up for notifications about upcoming sessions; no current application or deadline is posted.',
    lastChecked: '2026-10-04',
    statusReviewedAt: '2026-10-04T14:40:33.036Z',
  },
  {
    id: 'jane-street-qtc-watch',
    name: 'Quantitative Trading Challenge',
    organization: 'Jane Street',
    category: 'Discovery Program',
    classYears: ['All class years'],
    timing: 'Rolling',
    status: 'verifyManually',
    confidence: 'needsReview',
    funding: 'Varies',
    location: 'Multi-day program',
    url: 'https://www.janestreet.com/join-jane-street/programs-and-events/qtc/',
    previousUrl: '',
    openDate: 'The former QTC link now redirects to Jane Street’s general programs page',
    deadline: 'No current QTC application deadline is posted',
    tags: ['Quant', 'Trading', 'Probability', 'Finance'],
    description:
      'QTC is Jane Street’s interactive multi-day program for university students to explore how math and probability concepts show up in quantitative trading.',
    eligibilitySummary:
      'University students; exact session criteria should be checked before applying.',
    experienceSummary:
      'Students work through trading, probability, and decision-making exercises that mirror the thinking behind quantitative trading.',
    detailBasis:
      'The former QTC detail URL redirects to Jane Street’s general programs page, where a current QTC application is not clearly listed.',
    why:
      'Good fit for students testing quant interest before committing to technical finance recruiting.',
    prep:
      'Brush up on probability, expected value, mental math, and decision-making under uncertainty.',
    sourceNote:
      'The former official QTC URL no longer exposes a program-specific application. Keep this in manual review until Jane Street publishes a current detail or application page.',
    lastChecked: '2026-10-04',
    statusReviewedAt: '2026-10-04T14:40:33.036Z',
  },
  {
    id: 'jane-street-wise-watch',
    name: 'WiSE',
    organization: 'Jane Street',
    category: 'Discovery Program',
    classYears: ['Freshman'],
    timing: 'Rolling',
    status: 'watching',
    confidence: 'high',
    funding: 'Varies',
    location: 'Multi-day program',
    url: 'https://www.janestreet.com/join-jane-street/programs-and-events/wise/',
    previousUrl: '',
    openDate: 'Sign up to be notified about upcoming WiSE sessions',
    deadline: 'No current application deadline is posted',
    tags: ['Women in tech', 'Math', 'Computer science', 'Incoming college'],
    description:
      'WiSE is Jane Street’s early program for self-identifying women, transgender, and gender-expansive students about to start their first year of university.',
    eligibilitySummary:
      'Students about to start their first year of university; identity and session criteria should be verified on the official page.',
    experienceSummary:
      'Participants learn how math and computer science are used to solve real-world problems in an interactive multi-day setting.',
    detailBasis:
      'The official WiSE page references multiple locations but currently exposes only a notification signup, not a live application route.',
    why:
      'Extremely early exposure for students entering college who want to understand quantitative and technical finance before recruiting starts.',
    prep:
      'Prepare a simple curiosity story around math, CS, and why early exposure would help shape your college path.',
    sourceNote:
      'Official WiSE page currently says to sign up for notifications about upcoming sessions; no current application or deadline is posted.',
    lastChecked: '2026-10-04',
    statusReviewedAt: '2026-10-04T14:40:33.036Z',
  },
  {
    id: 'jane-street-amp-watch',
    name: 'Program AMP',
    organization: 'Jane Street',
    category: 'Community / Prep Program',
    discoveryScope: 'core',
    classYears: ['Freshman'],
    timing: 'Summer',
    status: 'expectedSoon',
    confidence: 'high',
    funding: 'Costs covered plus $5,000 scholarship',
    location: 'New York City',
    url: 'https://www.janestreet.com/join-jane-street/programs-and-events/amp/',
    previousUrl: '',
    openDate: 'AMP 2027 student applications will open in early 2027',
    deadline: 'Application deadline has not been posted; program runs June 28-July 30, 2027',
    tags: ['Incoming college', 'STEM access', 'Summer program'],
    description:
      'Program AMP is Jane Street’s five-week summer program for same-year high school graduates who have experienced barriers to advanced STEM educational access.',
    eligibilitySummary:
      'Same-year high school graduates entering college; ApplyFirst treats this as an incoming-underclassmen pathway.',
    experienceSummary:
      'Participants receive intensive STEM and technical exposure before starting college, building readiness for later university-level opportunities.',
    detailBasis:
      'The official AMP page confirms the 2027 dates, covered costs, scholarship, eligibility, and that student applications will open early next year.',
    why:
      'Worth tracking because it reaches students just before college, before they would know to search underclassmen opportunity lists.',
    prep:
      'Prepare a transition-to-college story and examples of curiosity in math, technology, or STEM access.',
    sourceNote:
      'Official AMP page says student applications for the June 28-July 30, 2027 program will open early in 2027. Tuition, housing, meals, travel, and activities are covered, and completers receive a $5,000 scholarship.',
    lastChecked: '2026-10-04',
    statusReviewedAt: '2026-10-04T14:40:33.036Z',
  },
  {
    id: 'capital-one-analyst-summit',
    name: 'Analyst Summit',
    organization: 'Capital One',
    category: 'Discovery Program',
    classYears: ['Freshman', 'Sophomore'],
    timing: 'Summer',
    status: 'watching',
    confidence: 'high',
    funding: 'Free',
    location: 'Summit format; confirm the current event location',
    url: 'https://www.capitalonecareers.com/get-ahead-with-early-career-programs-for-students',
    previousUrl: 'https://capitalone.eightfold.ai/events/open?domain=capitalone.com',
    openDate: 'Capital One lists Analyst Summit timing in May and August',
    deadline: 'Registration timing varies; monitor the official Students & Grads event calendar',
    tags: ['Business analytics', 'Case interviews', 'Strategy', 'Product', 'Underclassmen'],
    description:
      'Capital One Analyst Summit is a two-day Students & Grads event where underclassmen explore business analysis, build analytical skills, meet Capital One analysts, and practice a live case interview before internship recruiting.',
    eligibilitySummary:
      'First-year students and sophomores pursuing quantitative or STEM majors according to Capital One’s official early-programs page.',
    experienceSummary:
      'Students learn how analysts improve products and processes through strategic consulting, network with working analysts, and prepare for the Analyst Early Internship, Analyst Internship, and Analyst Development programs.',
    detailBasis:
      'The official Capital One early-programs page confirms the two-day format, May and August cadence, underclassman audience, and case-interview workshop. A current registration deadline is not posted on the stable page.',
    why:
      'A nationally relevant underclassman discovery signal for students interested in data-informed product, strategy, and analytical career paths.',
    prep:
      'Prepare examples of quantitative problem-solving and teamwork, then watch the official event calendar for a dated, school-agnostic registration page.',
    sourceNote:
      'Capital One lists Analyst Summit as part of its recurring Students & Grads Summit family. ApplyFirst monitors the official event calendar but does not treat ordinary recruiter webinars as separate permanent programs.',
    lastChecked: '2026-11-17',
    statusReviewedAt: '2026-11-17T00:00:00.000Z',
  },
  {
    id: 'capital-one-tech-summit',
    name: 'Tech Summit',
    organization: 'Capital One',
    category: 'Discovery Program',
    classYears: ['Sophomore'],
    timing: 'Rolling',
    status: 'watching',
    confidence: 'high',
    funding: 'Free',
    location: 'Summit format',
    url: 'https://www.capitalonecareers.com/get-ahead-with-early-career-programs-for-students',
    previousUrl: '',
    openDate: 'Capital One lists Tech Summit months as May, August, and January',
    deadline: 'Invitation or interest process varies; contact Tech Early Experiences',
    tags: ['Software engineering', 'Machine learning', 'Hardware', 'Hackathon'],
    description:
      'Capital One Tech Summit is a five-day early-career event with workshops in web development, machine learning, hardware, and a hackathon/demo experience.',
    eligibilitySummary:
      'Sophomores with beginner coding experience pursuing a CS/STEM major per Capital One’s early programs page.',
    experienceSummary:
      'Students build technical exposure, meet Capital One teams, complete a hackathon, and prepare for technology internship/development pathways.',
    detailBasis:
      'Official Capital One early programs page lists Tech Summit timing, audience, and contact path.',
    why:
      'Strong underclassmen technical exposure for students who want to prepare before standard technology internship recruiting.',
    prep:
      'Prepare beginner coding examples, project stories, and questions about technology internship pathways.',
    sourceNote:
      'Official Capital One page lists Tech Summit as a five-day program in its recurring Students & Grads Summit family, with May, August, and January timing. ApplyFirst also monitors the official event calendar for a dated, school-agnostic registration page.',
    lastChecked: '2026-11-17',
    statusReviewedAt: '2026-11-17T00:00:00.000Z',
  },
  {
    id: 'capital-one-product-summit',
    name: 'Product Summit',
    organization: 'Capital One',
    category: 'Discovery Program',
    classYears: ['Freshman', 'Sophomore'],
    timing: 'Spring',
    status: 'watching',
    confidence: 'high',
    funding: 'Free',
    location: 'Summit format',
    url: 'https://www.capitalonecareers.com/get-ahead-with-early-career-programs-for-students',
    previousUrl: '',
    openDate: 'Capital One lists Product Summit timing in May',
    deadline: 'Invitation or interest process varies; contact Product Experiences',
    tags: ['Product management', 'Strategy', 'Technology', 'Underclassmen'],
    description:
      'Capital One Product Summit is a two-day early program where first-year students and sophomores learn what product management looks like inside Capital One.',
    eligibilitySummary:
      'First-year students and sophomores pursuing quantitative or STEM-related majors per Capital One’s early programs page.',
    experienceSummary:
      'Students meet product managers, learn product skills, and prepare for Product Development Internship and Product Development Program pathways.',
    detailBasis:
      'Official Capital One early programs page lists Product Summit audience, May timing, and product pathway context.',
    why:
      'A rare PM-specific underclassmen signal, useful for students deciding between SWE, analyst, and product tracks.',
    prep:
      'Prepare a product curiosity story, examples of user or data thinking, and questions about the Product Development Program.',
    sourceNote:
      'Official Capital One page lists Product Summit as a May program in its recurring Students & Grads Summit family for first-year students and sophomores interested in product management. ApplyFirst also monitors the official event calendar for a dated, school-agnostic registration page.',
    lastChecked: '2026-11-17',
    statusReviewedAt: '2026-11-17T00:00:00.000Z',
  },
  {
    id: 'capital-one-analyst-early-internship',
    name: 'Analyst Early Internship Program',
    organization: 'Capital One',
    category: 'Discovery Program',
    classYears: ['Sophomore'],
    timing: 'Summer',
    status: 'watching',
    confidence: 'high',
    funding: 'Paid program',
    location: 'McLean, VA',
    url: 'https://www.capitalonecareers.com/early-internships-program',
    previousUrl: '',
    openDate: 'Watch fall and winter for the next summer application cycle',
    deadline: 'No related jobs are currently listed; set a job alert for openings',
    tags: ['Analytics', 'SQL', 'Business strategy', 'Data'],
    description:
      'Capital One Analyst Early Internship Program is a paid 10-week summer program for second-year students to build business analysis, SQL, and strategic problem-solving skills.',
    eligibilitySummary:
      'Second-year undergraduate students per official Capital One page; current role posting must be watched separately.',
    experienceSummary:
      'Students work on data-driven business projects, receive mentorship, and prepare for Analyst Internship or Analyst Development Program paths.',
    detailBasis:
      'Official Capital One Early Internship page confirms the program model, duration, compensation, housing, and current no-related-jobs state.',
    why:
      'A sophomore-focused paid pathway that is more targeted than a generic internship listing and useful for data/product-minded students.',
    prep:
      'Prepare SQL/data examples, business problem stories, and turn on Capital One job alerts for the next role posting.',
    sourceNote:
      'Official Capital One page confirms the 10-week paid McLean program for second-year students and says no related jobs are currently listed.',
    lastChecked: '2026-08-22',
  },
  {
    id: 'bank-of-america-student-leaders',
    name: 'Student Leaders',
    organization: 'Bank of America',
    category: 'Discovery Program',
    classYears: ['Freshman'],
    timing: 'Summer',
    status: 'open',
    confidence: 'high',
    funding: 'Paid program',
    location: 'Eligible U.S. markets',
    url: 'https://about.bankofamerica.com/en/making-an-impact/student-leaders',
    previousUrl: 'https://about.bankofamerica.com/en/making-an-impact/student-leaders-program-faq',
    openDate: '2027 applications open December 14, 2026',
    deadline: 'February 15, 2027 at 11:59 PM ET',
    tags: ['Leadership', 'Nonprofit', 'Community impact', 'Access & Prep', 'Paid experience'],
    description:
      'Bank of America Student Leaders connects community-minded rising college sophomores with a paid seven-week internship at a local nonprofit organization and a national Leadership Summit. Participants build workforce, leadership, service, and public/private-sector problem-solving experience while working on community needs.',
    eligibilitySummary:
      'Applicants must be at least 18, have earned a high school diploma within the last 24 months, enter their second undergraduate year in 2027-2028, hold at least a 3.0 GPA, have U.S. work authorization through July 2027, and reside in an eligible Bank of America market for the summer placement.',
    experienceSummary:
      'Students work at least 35 hours per week with a nonprofit for seven weeks in June and July, attend a three-day Leadership Summit, connect with peers and Bank of America leaders, and develop career skills around community impact.',
    detailBasis:
      'The official 2027 program page confirms the December 14 opening, February 15 deadline, rising-sophomore eligibility, paid seven-week nonprofit placement, location restriction, and Leadership Summit.',
    why:
      'A strong early leadership pathway for students who want paid experience, nonprofit exposure, and a sponsor-backed signal before later internship recruiting.',
    prep:
      'Prepare community-impact and leadership examples, a two-page resume, college transcript, and two eligible references before February 15. Confirm that you can reside and commute within an eligible market.',
    sourceNote:
      'The official page says 2027 applications run December 14, 2026 through February 15, 2027. This is not nationally location-flexible: applicants must reside in an eligible program market and commute to the assigned nonprofit placement.',
    lastChecked: '2026-12-25',
    statusReviewedAt: '2026-12-25T03:15:00.000Z',
  },
  {
    id: 'codepath-futureforce-tech-launchpad',
    name: 'Futureforce Tech Launchpad',
    organization: 'CodePath + Salesforce',
    category: 'Community / Prep Program',
    discoveryScope: 'core',
    classYears: ['Sophomore'],
    timing: 'Summer',
    status: 'watching',
    confidence: 'high',
    funding: 'Paid program',
    location: 'San Francisco, CA',
    programModel: 'cohort',
    url: 'https://info.codepath.org/futureforce-tech-launchpad',
    previousUrl: '',
    openDate: 'Watch winter for the next application window',
    deadline: '2026 application deadline was February 22, 2026',
    tags: ['Full-stack web development', 'Salesforce', 'Mentorship', 'Pre-internship'],
    description:
      'Futureforce Tech Launchpad is a paid 10-week Salesforce pre-internship powered by CodePath with full-stack web development curriculum and 1:1 mentorship.',
    eligibilitySummary:
      'Official 2026 page targeted students age 18+ graduating in 2028 with CS or computer engineering background and CS1-level preparation.',
    experienceSummary:
      'Participants spend the summer at Salesforce Tower, learn full-stack development, build capstone-style technical work, and receive mentorship.',
    detailBasis:
      'Official CodePath page lists 2026 dates, compensation, location, eligibility, and deadline.',
    why:
      'High-value underclassmen bridge between coursework and a selective company internship pipeline.',
    prep:
      'Prepare GitHub basics, web fundamentals, a short-answer story, and availability for San Francisco summer participation.',
    sourceNote:
      'Official CodePath page confirms 10-week 2026 Futureforce Tech Launchpad details, Salesforce HQ location, paid learning experience, and February 22, 2026 deadline.',
    lastChecked: '2026-08-22',
  },
  {
    id: 'develop-for-good-student-projects',
    name: 'Student Volunteer Projects',
    organization: 'Develop for Good',
    category: 'Fellowship',
    classYears: ['All class years'],
    timing: 'Summer',
    status: 'verifyManually',
    confidence: 'needsReview',
    funding: 'Free; student grants available',
    location: 'Virtual',
    programModel: 'cohort',
    weeklyCommitment: '5-10 hrs/week',
    url: 'https://www.developforgood.org/for-students',
    monitorUrl: 'https://form.jotform.com/222205224876150',
    previousUrl: '',
    openDate: 'Opening unconfirmed',
    deadline: 'March 27, 2027',
    tags: ['Civic tech', 'Software engineering', 'Product Management', 'Design', 'Nonprofit'],
    description: 'Students work on nonprofit technology projects in design, engineering and project management.',
    eligibilitySummary:
      'University students, recent graduates with less than 2 years of general full-time work experience, bootcamp students, international students, and students on temporary leave can apply.',
    experienceSummary:
      'Students practice product, UX/UI design, frontend/web engineering, AI tooling, stakeholder management, ambiguity, teamwork, and client communication while building portfolio case studies for nonprofits.',
    detailBasis: 'The Summer 2027 timeline lists March 27 as the student volunteer deadline.',
    why:
      'Strong internship-alternative for students who need real client/project experience and portfolio proof without waiting for a company offer.',
    prep:
      'Prepare a portfolio or project link for your chosen role, examples of ownership or teamwork, and monitor for the next 16-week batch.',
    sourceNote: 'The official page links to an unavailable application form. Check for an active form before sending alerts.',
    lastChecked: '2026-12-19',
    statusReviewedAt: '2026-12-19T04:22:29.008Z',
  },
  {
    id: 'amazon-future-engineer-scholarship',
    name: 'Amazon Future Engineer Scholarship',
    organization: 'Amazon Future Engineer',
    category: 'Scholarship / Funding',
    classYears: [],
    timing: 'Winter',
    status: 'open',
    confidence: 'high',
    funding: 'Up to $40,000 plus a potential paid Amazon internship',
    location: 'United States',
    url: 'https://scholarshipamerica.org/scholarship/amazonfutureengineer/',
    previousUrl: 'https://www.amazonfutureengineer.com/scholarships',
    openDate: 'Applications opened November 3, 2026',
    deadline: 'January 5, 2027 at 3:00 PM CT; teacher recommendation due January 8',
    tags: ['Computer science', 'Software engineering', 'Automation engineering', 'Scholarship', 'Amazon', 'High school senior'],
    description:
      'Amazon Future Engineer Scholarship combines up to $40,000 in college funding with mentorship, student support, and a potential paid Amazon internship for students pursuing software development or automation engineering pathways.',
    eligibilitySummary:
      'U.S. high school seniors with U.S. work authorization, financial need, at least a 2.3 GPA, and plans to pursue an eligible computer science, data, information systems, electrical, mechanical, industrial, or automation-related bachelor’s degree.',
    experienceSummary:
      'Recipients receive scholarship support, industry mentorship, and an early paid Amazon internship pathway after starting college.',
    detailBasis:
      'The official Amazon Future Engineer and Scholarship America pages confirm the open 2026-2027 application, two engineering tracks, eligibility, funding, and January deadlines.',
    why:
      'A high-leverage pre-college-to-freshman pathway that can materially change both funding and early industry access.',
    prep:
      'Choose the Software Development or Automation Engineering track and prepare transcripts, financial documentation, qualifying coursework or assessment plans, and a teacher recommendation before the January deadlines.',
    sourceNote:
      'Scholarship America lists the application as open through January 5, 2027 at 3:00 PM CT. Amazon lists the teacher recommendation deadline as January 8 and describes the potential paid internship as subject to eligibility and available positions.',
    lastChecked: '2026-12-19',
    statusReviewedAt: '2026-12-19T04:22:29.008Z',
    audienceLabel: 'US high school seniors',
    deliveryEnabled: false,
  },
  {
    id: 'duolingo-thrive-program-watch',
    name: 'Thrive Program',
    organization: 'Duolingo',
    category: 'Discovery Program',
    classYears: ['All class years'],
    timing: 'Rolling',
    status: 'watching',
    confidence: 'medium',
    funding: 'Varies',
    location: 'Varies by role',
    url: 'https://careers.duolingo.com/?type=Thrive+Program',
    previousUrl: '',
    openDate: 'No Thrive jobs currently match the official filtered careers page',
    deadline: 'Watch Duolingo careers for Thrive Program postings',
    tags: ['Product', 'Software engineering', 'Mission-driven tech'],
    description:
      'Duolingo Thrive is tracked as a named early-career program filter on Duolingo’s careers site, but there are currently no matching open roles.',
    eligibilitySummary:
      'Eligibility depends on future Thrive postings; current official careers filter does not list active jobs.',
    experienceSummary:
      'Expected to be a Duolingo early-career pathway tied to mission-driven product, engineering, or related teams once postings appear.',
    detailBasis:
      'Official Duolingo careers page has a Thrive Program filter but currently shows no matching jobs.',
    why:
      'Worth watching because Duolingo has a strong internship and early-talent brand, but ApplyFirst should not overpromise without an active posting.',
    prep:
      'Follow Duolingo careers and prepare product/engineering stories tied to learning, experimentation, and user impact.',
    sourceNote:
      'Official Duolingo careers page filtered to Thrive Program currently shows no matching jobs, so this remains watch-only.',
    lastChecked: '2026-08-22',
  },
  {
    id: 'goldman-sachs-emerging-leaders-series',
    name: 'Emerging Leaders Series',
    organization: 'Goldman Sachs',
    category: 'Discovery Program',
    classYears: ['Sophomore'],
    timing: 'Fall',
    status: 'watching',
    confidence: 'high',
    funding: 'Not listed',
    location: 'New York, Dallas, or Salt Lake City',
    url: 'https://www.goldmansachs.com/careers/students/programs-and-internships/americas/emerging-leaders-series',
    previousUrl: '',
    openDate: 'The 2026 application window has ended; monitoring the official page for the next cycle',
    deadline: '2026 cycle closed October 4, 2026 at 11:59 PM ET',
    tags: ['Engineering', 'Finance', 'Investment banking', 'Second-year students'],
    description:
      'Goldman Sachs Emerging Leaders Series is an immersive program for second-year undergraduate and master’s students. Participants receive business-specific training, recruiting and interview preparation, networking, and access to senior leaders across finance, operations, risk, research, and engineering tracks.',
    eligibilitySummary:
      'Undergraduate and master’s students graduating between December 2028 and June 2029.',
    experienceSummary:
      'Track-specific programming in New York, Salt Lake City, or Dallas; the Dallas track is focused on engineering.',
    detailBasis:
      'Goldman Sachs marks applications closed. The program runs from fall 2026 through spring 2027, with timing and locations varying by track.',
    why:
      'A current second-year discovery program with a dedicated engineering path and direct exposure to future Goldman Sachs internship recruiting.',
    prep:
      'Save the program if it fits and watch for a future application cycle or replacement application route.',
    sourceNote:
      'Applications are closed. Spring 2027 refers to program participation. The next application window is unconfirmed.',
    lastChecked: '2026-12-25',
    statusReviewedAt: '2026-10-05T17:12:30.926Z',
  },
  {
    id: 'goldman-sachs-possibilities-series',
    name: 'Possibilities Series',
    organization: 'Goldman Sachs',
    category: 'Discovery Program',
    classYears: ['Freshman'],
    timing: 'Spring',
    status: 'watching',
    confidence: 'high',
    funding: 'Not listed',
    location: 'Confirmed after acceptance',
    url: 'https://www.goldmansachs.com/careers/students/programs-and-internships/americas/possibilities-series',
    previousUrl: '',
    openDate: 'Spring 2026 applications are closed; watch for the next first-year cycle',
    deadline: 'Next application deadline has not been posted',
    tags: ['Finance', 'First-year students', 'Professional development', 'Networking'],
    description:
      'Goldman Sachs Possibilities Series is a first-year undergraduate program introducing students to financial services through interactive workshops, professional skill development, networking, and exposure to people across the firm.',
    eligibilitySummary:
      'The latest official cycle was for first-year undergraduates at U.S. colleges and universities graduating between December 2028 and May 2029.',
    experienceSummary:
      'A spring discovery experience focused on industry exposure, network-building, and foundational career skills.',
    detailBasis:
      'The official Goldman Sachs page confirms the first-year audience and Spring 2026 model, but the latest application cycle is closed.',
    why:
      'A useful first-year finance discovery path to monitor before students are expected to have traditional internship experience.',
    prep:
      'Use the closed cycle to understand eligibility and prepare a resume before the next application window appears.',
    sourceNote:
      'Official Goldman Sachs page confirms the program and first-year eligibility but marks the Spring 2026 application as closed.',
    lastChecked: '2026-12-25',
  },
  {
    id: 'citadel-discover-watch',
    name: 'Discover Citadel 2027 — New York',
    organization: 'Citadel',
    category: 'Discovery Program',
    classYears: ['Freshman', 'Sophomore'],
    timing: 'Spring',
    status: 'verifyManually',
    confidence: 'needsReview',
    funding: 'Travel, hotel, and meals',
    location: 'New York City',
    url: 'https://www.citadel.com/careers/programs-and-events/discover-citadel/',
    applicationUrl: 'https://www.citadel.com/careers/programs-and-events/discover-citadel/apply/',
    monitorUrl: 'https://www.citadel.com/careers/programs-and-events/discover-citadel/apply/',
    previousUrl: '',
    openDate: '',
    deadline: 'March 5, 2027',
    tags: ['Quant', 'Finance', 'Trading', 'Underclassmen'],
    description:
      'Discover Citadel is a two-day New York program where first- and second-year students explore Citadel and Citadel Securities through team sessions, networking, intellectual competitions, mock interviews, and exposure to quantitative research, software engineering, and trading.',
    eligibilitySummary:
      'Undergraduates in good standing, age 18 or older, attending a university in a U.S. state or territory, Washington, DC, or Canada and graduating between December 2028 and June 2030. Submit a resume with GPA.',
    experienceSummary:
      'Two in-person days in New York with travel, two hotel nights, ground transportation, and meals provided under the official program terms.',
    detailBasis: 'Official edition and application destination confirmed. Security check prevented a fresh field review.',
    why:
      'A high-signal quant/finance discovery program for underclassmen before internship recruiting gets intense.',
    prep:
      'Prepare a resume with GPA, relevant academic or technical work links, and a clear preference across software engineering, quantitative research, or trading.',
    sourceNote: 'New York form lists March 5, 2027 without hour or zone. Recheck form access and terms.',
    lastChecked: '2026-12-28',
    programDuration: 'Early April 2027',
    deliveryEnabled: false,
    requiresConfirmation: false,
    reviewHold: true,
    actionLabel: 'Check official source',
    editionReviewed: true,
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
  },
  {
    id: 'citadel-datathon-watch',
    name: 'Datathon',
    organization: 'Citadel',
    category: 'Discovery Program',
    classYears: ['All class years'],
    timing: 'Rolling',
    status: 'watching',
    confidence: 'high',
    funding: 'Varies',
    location: 'Competition format',
    url: 'https://www.citadel.com/careers/programs-and-events/datathons/',
    monitorUrl: 'https://www.citadel.com/careers/programs-and-events/datathons/',
    previousUrl: 'https://www.citadel.com/careers/programs-and-events/',
    openDate: 'Watch Citadel programs page for upcoming Datathon events',
    deadline: 'Event deadlines vary',
    tags: ['Data science', 'Quant', 'Computer science', 'Competition'],
    description:
      'Citadel Datathon is a student competition for applying math and computer science to global markets problems, with potential interview access.',
    eligibilitySummary:
      'Undergraduates per official Citadel programs page; event-specific eligibility varies.',
    experienceSummary:
      'Students compete on data, math, and CS challenges related to markets and quantitative problem solving.',
    detailBasis:
      'Official Citadel programs page lists Datathon under undergraduate opportunities.',
    why:
      'Competition-based signal for quant/data students who want proof beyond coursework.',
    prep:
      'Practice data analysis, Python, probability, and explaining tradeoffs under time pressure.',
    sourceNote:
      'The January 11, 2027 deadline is specific to the Women’s Datathon. Check the listing for your event.',
    lastChecked: '2026-12-25',
  },
  {
    id: 'citadel-womens-datathon-2027',
    name: 'Women’s Datathon 2027',
    organization: 'Citadel',
    category: 'Discovery Program',
    classYears: ['Freshman', 'Sophomore'],
    timing: 'Winter',
    status: 'verifyManually',
    confidence: 'needsReview',
    funding: 'Cash prizes; travel support is not listed',
    location: 'Miami, FL (in person)',
    programModel: 'cohort',
    url: 'https://www.citadel.com/careers/programs-and-events/datathons/apply-womens-datathon/',
    previousUrl: 'https://www.citadel.com/careers/programs-and-events/datathons/',
    openDate: '',
    deadline: 'January 11, 2027',
    tags: ['Data science', 'Quant / Finance', 'Computer science', 'Women in technology', 'Underclassmen'],
    description: 'Analyze data with a team and present results at the February 5–7 Miami event. The listed cutoff is January 11, but application access awaits confirmation.',
    eligibilitySummary:
      'Undergraduates in good standing, age 18 or older, attending a university in a U.S. state or territory, Washington, DC, or Canada and graduating between December 2028 and June 2030.',
    experienceSummary:
      'The in-person event takes place in Miami in early February 2027. Participants work in teams on data, mathematics, and technology challenges; Citadel’s Datathon program offers cash prizes and potential interview eligibility.',
    detailBasis: 'Official dates and eligibility only. Form and full terms unconfirmed.',
    why:
      'A current, broadly accessible underclassmen program with concrete data-science and quantitative problem-solving experience before internship recruiting.',
    prep: 'Check the event form and terms before relying on the listed deadline.',
    sourceNote: 'Start Application is visible. Security verification blocked the fields. Recheck before January 4. No cutoff time or zone published.',
    lastChecked: '2026-12-28',
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
    deliveryEnabled: false,
    requiresConfirmation: false,
    reviewHold: true,
    actionLabel: 'Check event details',
    editionReviewed: true,
  },
  {
    id: 'citadel-trading-invitational-watch',
    name: 'Trading Invitational',
    organization: 'Citadel',
    category: 'Discovery Program',
    classYears: ['All class years'],
    timing: 'Rolling',
    status: 'watching',
    confidence: 'high',
    funding: 'Varies',
    location: 'Competition format',
    url: 'https://www.citadel.com/careers/programs-and-events/the-trading-invitational/',
    monitorUrl: 'https://www.citadel.com/careers/programs-and-events/the-trading-invitational/',
    previousUrl: 'https://www.citadel.com/careers/programs-and-events/',
    openDate: 'Watch Citadel programs page for upcoming Trading Invitational events',
    deadline: 'Event deadlines vary',
    tags: ['Trading', 'Quant', 'Finance', 'Competition'],
    description:
      'Citadel Trading Invitational lets students test trading skills and experience what it feels like to work in quantitative finance.',
    eligibilitySummary:
      'Undergraduates per official Citadel programs page; event-specific eligibility varies.',
    experienceSummary:
      'Students compete in trading-style challenges and learn about decision-making in financial markets.',
    detailBasis:
      'Official Citadel programs page lists Trading Invitational under undergraduate opportunities.',
    why:
      'Useful for students who want to validate quant/trading interest through a concrete competition rather than a passive info session.',
    prep:
      'Practice probability, expected value, market intuition, and team communication.',
    sourceNote:
      'Official Citadel programs page lists Trading Invitational as an undergraduate trading-skills event.',
    lastChecked: '2026-12-25',
  },
  {
    id: 'citadel-conference-travel-grant',
    name: 'Conference Travel Grant',
    organization: 'Citadel',
    category: 'Conference / Travel Funding',
    classYears: ['All class years'],
    timing: 'Rolling',
    status: 'watching',
    confidence: 'high',
    funding: 'Travel support',
    location: 'Conference travel',
    url: 'https://www.citadel.com/careers/programs-and-events/conference-travel-grant/',
    actionLabel: 'View conference grants',
    monitorUrl: 'https://www.citadel.com/careers/programs-and-events/conference-travel-grant/apply-for-the-conference-travel-grant-other/',
    previousUrl: 'https://www.citadel.com/careers/programs-and-events/',
    openDate: 'Watch Citadel programs page for grant windows',
    deadline: 'Conference and grant deadlines vary',
    tags: ['STEM', 'Conference / Travel Funding', 'Quant', 'Research'],
    description:
      'Citadel Conference Travel Grant supports rising STEM talent attending conferences around the world.',
    eligibilitySummary:
      'Official page lists undergraduates, PhDs, and postdocs; specific conference eligibility varies.',
    experienceSummary:
      'Students can use travel support to attend conferences, share ideas, meet peers, and build technical networks.',
    detailBasis:
      'Official Citadel programs page lists Conference Travel Grant and its STEM travel-support purpose.',
    why:
      'Fits ApplyFirst’s funding layer because conference access can create recruiting and research visibility before students have budget.',
    prep:
      'Identify a relevant conference, prepare impact rationale, and track application windows early.',
    sourceNote:
      'Choose your conference first. The general application is for events missing from the list. Check the terms for your specific conference.',
    lastChecked: '2026-12-25',
  },
  {
    id: 'break-through-tech-ai-program',
    name: 'AI Program — Summer/Fall 2027',
    organization: 'Break Through Tech',
    category: 'Fellowship',
    discoveryScope: 'core',
    classYears: [],
    audienceLabel: 'US college students',
    timing: 'Summer',
    status: 'open',
    confidence: 'high',
    funding: 'Unconfirmed',
    location: 'Online, United States',
    programDuration: 'June–December 2027',
    url: 'https://breakthroughtechadmissions.zendesk.com/hc/en-us/articles/54057675102235-2026-2027-Key-Admissions-Dates-and-Deadlines',
    previousUrl: 'https://www.breakthroughtech.org/programs/',
    openDate: '',
    deadline: 'March 1, 2027 at 11:59 PM PT',
    tags: ['AI', 'Machine learning', 'Data science', 'Mentorship'],
    description: 'Select June–December on the AI application. The form mentions recent graduates while general guidance requires active enrollment.',
    eligibilitySummary: 'Submit an interest form first. Relevant CS, engineering or math field, graduation spring 2027 or later, GPA 2.0+, basic programming. US work authorization preferred. Recent graduates should confirm eligibility with admissions.',
    why: 'Select June–December on the AI application. The form mentions recent graduates while general guidance requires active enrollment.',
    prep: 'Check the official eligibility and participation requirements before applying.',
    sourceNote: 'Select June–December on the AI application. The form mentions recent graduates while general guidance requires active enrollment.',
    detailBasis: 'Official program and intake review, December 17, 2026.',
    weeklyCommitment: 'Three-hour live lab Tuesday or Wednesday evenings ET',
    applicationUrl: 'https://breakthroughtechadmissions.zendesk.com/hc/en-us/articles/54057675102235-2026-2027-Key-Admissions-Dates-and-Deadlines',
    editionReviewed: true,
    lastChecked: '2026-12-25',
    statusReviewedAt: '2026-12-18T03:25:00.000Z',
    requiresConfirmation: true,
  },
  {
    id: 'break-through-tech-sprinternship',
    name: 'Sprinternship Program',
    organization: 'Break Through Tech',
    category: 'Winternship',
    classYears: ['All class years'],
    timing: 'Winter',
    status: 'watching',
    confidence: 'high',
    funding: 'Paid program',
    location: 'Virtual, hybrid, or in person',
    url: 'https://www.breakthroughtech.org/programs/',
    previousUrl: '',
    openDate: 'Sprinternships run during January and May academic breaks',
    deadline: 'Watch cohort-specific application timing',
    tags: ['Short program', 'Tech industry', 'Resume signal'],
    description:
      'Break Through Tech Sprinternship is a paid roughly three-week immersive experience for undergraduates early in their computing studies.',
    eligibilitySummary:
      'Undergraduates at U.S.-based colleges and universities with U.S. work authorization per official page.',
    experienceSummary:
      'Students gain short-format work experience, a tech-industry resume credential, and exposure to employers before their first full-time internship.',
    detailBasis:
      'Official Break Through Tech page confirms Sprinternship timing, audience, format, and paid short-program model.',
    why:
      'Directly matches ApplyFirst’s thesis: a short early program can help students land a first full internship later.',
    prep:
      'Submit interest form, prepare a beginner-friendly technical resume, and watch January/May break timing.',
    sourceNote:
      'Official Break Through Tech page describes Sprinternships as paid roughly three-week immersive experiences during January and May breaks.',
    lastChecked: '2026-08-22',
  },
  {
    id: 'kleiner-perkins-fellows',
    name: 'Engineering Fellow 2027 — SWE',
    organization: 'Kleiner Perkins',
    category: 'Startup / VC Fellowship',
    discoveryScope: 'core',
    classYears: [],
    audienceLabel: 'Engineering students',
    timing: 'Summer',
    status: 'open',
    confidence: 'high',
    funding: 'Placement terms vary',
    location: 'San Francisco Bay Area',
    programDuration: 'Summer 2027, full-time',
    url: 'https://jobs.ashbyhq.com/kleinerperkinsfellows/ae095fcc-c38e-4c41-814d-b562f05fa776',
    previousUrl: '',
    openDate: '',
    deadline: 'January 31, 2027 at 11:59 PM PST',
    tags: ['Startups', 'Engineering'],
    description: 'Rolling review for summer placements at portfolio startups with peer and industry support.',
    eligibilitySummary: 'CS, engineering, math, physics or related field. Must be available in the Bay Area.',
    why: 'Rolling review for summer placements at portfolio startups with peer and industry support.',
    prep: 'Check the official eligibility and participation requirements before applying.',
    sourceNote: 'Rolling review for summer placements at portfolio startups with peer and industry support.',
    detailBasis: 'Official program and intake review, December 17, 2026.',
    applicationUrl: 'https://jobs.ashbyhq.com/kleinerperkinsfellows/ae095fcc-c38e-4c41-814d-b562f05fa776/application',
    editionReviewed: true,
    lastChecked: '2026-12-17',
    statusReviewedAt: '2026-12-18T03:25:00.000Z',
    requiresConfirmation: true,
  },
  {
    id: 'true-ventures-fellowship-2027',
    name: 'True Ventures Fellowship',
    organization: 'True Ventures',
    category: 'Startup / VC Fellowship',
    classYears: ['All class years'],
    timing: 'Summer',
    status: 'watching',
    confidence: 'high',
    funding: '$12,000 compensation; housing support when required',
    location: 'Hybrid; portfolio-company dependent with a San Francisco kickoff',
    programModel: 'cohort',
    programDuration: 'About 10 Weeks',
    weeklyCommitment: 'Full-time',
    url: 'https://www.trueventuresfellowship.com/',
    previousUrl: '',
    openDate: 'Summer 2027 applications will open in Spring 2027',
    deadline: 'The Summer 2027 application deadline has not been posted',
    tags: ['Startups', 'VC', 'AI', 'Software engineering', 'Product', 'Portfolio companies'],
    description:
      'The True Ventures Fellowship places rising college seniors in substantive full-time roles at early-stage True Ventures portfolio companies. Fellows build real products and workflows, develop practical AI fluency, learn how seed-stage startups and venture capital work, and join a long-running alumni network.',
    eligibilitySummary:
      'Applicants must be rising college seniors with at least one semester remaining after the fellowship and must be eligible to work in the United States without sponsorship.',
    experienceSummary:
      'The fellowship runs from early June to mid-August in a hybrid format. Fellows receive $12,000, qualifying housing support, a San Francisco kickoff week, startup work experience, peer programming, and access to True Ventures founders and investors.',
    detailBasis:
      'The official fellowship page confirms the Summer 2027 cycle, rising-senior eligibility, compensation, hybrid format, portfolio-company placement model, and spring application timing.',
    why:
      'A high-signal startup pathway for students who want meaningful early-stage company experience and founder access rather than another broad internship listing.',
    prep:
      'Build evidence of initiative, adaptability, AI fluency, and interest in early-stage companies; sign up for the official notice and prepare before applications open in spring.',
    sourceNote:
      'The official True Ventures Fellowship page confirms that Summer 2027 applications will open in Spring 2027. Do not send an opening alert until the official application becomes available.',
    lastChecked: '2026-11-09',
    statusReviewedAt: '2026-11-09T14:30:00.000Z',
  },
  {
    id: 'bessemer-fellows-watch',
    name: 'Bessemer Fellowship Program',
    organization: 'Bessemer Venture Partners',
    category: 'Startup / VC Fellowship',
    classYears: ['All class years'],
    timing: 'Rolling',
    status: 'watching',
    confidence: 'high',
    funding: 'Varies',
    location: 'Portfolio-company dependent',
    url: 'https://www.bvp.com/bessemer-fellows',
    previousUrl: '',
    openDate: 'Watch for a relaunched fellowship or related Bessemer student program',
    deadline: 'No active fellowship deadline; do not alert until Bessemer posts a current application',
    tags: ['Startups', 'VC', 'Portfolio companies', 'Paused program'],
    description:
      'Bessemer Fellows is tracked as a historically useful startup fellowship, but the official page says the program is paused in its current form.',
    eligibilitySummary:
      'Current fellowship eligibility is not active; Bessemer points students toward portfolio careers and the Bessemer Analyst Program.',
    experienceSummary:
      'Historically connected students to portfolio companies; current opportunity should be treated as a watch item until Bessemer relaunches it.',
    detailBasis:
      'Official Bessemer page says the fellowship is being reimagined and paused in its current form.',
    why:
      'Important to keep in the library as a watch item because students will search for it, but the status must prevent false hope.',
    prep:
      'Explore Bessemer portfolio roles and watch for a refreshed fellowship or analyst-program application page.',
    sourceNote:
      'Official Bessemer page says the Fellowship Program is paused/reimagined and points candidates toward portfolio roles and the Bessemer Analyst Program.',
    lastChecked: '2026-08-22',
  },
  {
    id: 'eight-vc-fellowship',
    name: '8VC Fellowship',
    organization: '8VC',
    category: 'Startup / VC Fellowship',
    classYears: ['All class years'],
    timing: 'Summer',
    status: 'verifyManually',
    confidence: 'needsReview',
    funding: 'Paid placement',
    location: 'Portfolio-company dependent',
    url: 'https://www.8vc.com/fellowships',
    previousUrl: '',
    openDate: 'Official page contains conflicting open and closed labels',
    deadline: 'Confirm the current engineering fellowship cycle before applying',
    tags: ['Startups', 'VC', 'Software engineering', 'AI'],
    description:
      '8VC Fellowship is a three-month summer placement program where undergraduate students work in contributing roles at 8VC portfolio startups.',
    eligibilitySummary:
      'Undergraduate student audience per official page; specific fellowship track requirements should be checked before applying.',
    experienceSummary:
      'Fellows submit one application for many startups, work on meaningful technical problems, and gain portfolio-company exposure.',
    detailBasis:
      'Official 8VC page describes the fellowship and still links to an application, but the same page contains both open and closed status labels.',
    why:
      'Strong startup and venture-backed engineering pathway for students who want high-growth company exposure.',
    prep:
      'Prepare startup-ready project examples, technical resume, and a clear interest in AI, infrastructure, healthcare, defense, or other portfolio themes.',
    sourceNote:
      'Official 8VC page contains contradictory open and closed labels. Keep this in manual review until the linked application confirms a current cycle and deadline.',
    lastChecked: '2026-10-04',
    statusReviewedAt: '2026-10-04T14:40:33.036Z',
  },
  {
    id: 'thrive-capital-summer-fellowship',
    name: 'Thrive Capital Summer Fellowship',
    organization: 'Thrive Capital',
    category: 'Startup / VC Fellowship',
    classYears: ['All class years'],
    timing: 'Summer',
    status: 'open',
    confidence: 'high',
    funding: 'Paid at a $100,000 annualized salary plus a $40,000 education stipend',
    location: 'New York or San Francisco',
    programModel: 'cohort',
    url: 'https://fellows.thrivecap.com/',
    previousUrl: '',
    openDate: 'Summer 2027 applications are open',
    deadline: 'December 11, 2026',
    tags: ['VC', 'Startups', 'Founders', 'Research', 'AI', 'Product', 'Technology'],
    description:
      'Thrive Capital Summer Fellowship gives college students room to pursue an original technical, product, research, or investment question with support from Thrive and its portfolio. Example projects include building AI tools, developing data infrastructure and products, testing new manufacturing approaches, and researching emerging technology markets.',
    eligibilitySummary:
      'Current college students with U.S. work authorization who demonstrate exceptional ability, sound judgment, and the ability to contribute meaningfully to Thrive and its portfolio companies.',
    experienceSummary:
      'Fellows pursue self-directed work while contributing to Thrive or its portfolio. The program is based in New York or San Francisco and pays an annualized $100,000 salary plus a $40,000 education stipend.',
    detailBasis:
      'The official 2027 fellowship page confirms that applications are open, lists current eligibility and compensation, and gives a December 11, 2026 deadline.',
    why:
      'A distinctive startup and venture fellowship for students who want to investigate ambitious ideas, build alongside technology companies, or explore company-building outside a conventional internship structure.',
    prep:
      'Develop a specific technical, product, research, or market question you want to explore and apply before December 11, 2026.',
    sourceNote:
      'The official Thrive page says Summer 2027 applications are open through December 11, 2026. It lists a $100,000 annualized salary, $40,000 education stipend, New York or San Francisco location, and U.S. work authorization requirement.',
    lastChecked: '2026-11-09',
    statusReviewedAt: '2026-11-09T15:30:00.000Z',
  },
  {
    id: 'contrary-research-fellowship',
    name: 'Contrary Research Fellowship',
    organization: 'Contrary',
    category: 'Startup / VC Fellowship',
    classYears: ['All class years'],
    timing: 'Rolling',
    status: 'open',
    confidence: 'high',
    funding: 'Not listed',
    location: 'Not specified',
    url: 'https://research.contrary.com/fellowship',
    applicationUrl: 'https://contrarycap.typeform.com/research',
    previousUrl: '',
    openDate: 'Applications are accepted on a rolling basis and reviewed at the end of each quarter',
    deadline: 'December 9, 2026 for the Q4 cohort',
    tags: ['Venture capital', 'Investment research', 'Writing', 'Startups'],
    description:
      'The Contrary Research Fellowship is a three-month program for tech-literate researchers and writers who want to study private technology companies, markets, and emerging sectors. Fellows publish company reports, and strong participants may advance to Senior Fellow work with Contrary\'s investment team.',
    eligibilitySummary:
      'The official page asks for sharp, tech-literate applicants but does not publish a class-year, location, or degree requirement.',
    experienceSummary:
      'Fellows research and write company reports during a three-month cohort; promoted Senior Fellows collaborate on deeper market analysis with the investment team.',
    detailBasis:
      'The official Contrary Research page confirms rolling applications, three-month cohorts, quarterly review timing, and the December 9, 2026 Q4 deadline.',
    why:
      'A distinctive route into startup research and venture analysis for students who want an alternative to a conventional finance or technology role.',
    prep:
      'Prepare concise writing samples and examples of company or market research that show independent judgment.',
    sourceNote:
      'Official Contrary Research page confirms rolling applications, three-month cohorts, quarterly review, and the December 9, 2026 Q4 deadline.',
    lastChecked: '2026-10-12',
    statusReviewedAt: '2026-10-12T13:00:00.000Z',
  },
  {
    id: 'contrary-venture-partner-program',
    name: 'Venture Partner Program',
    organization: 'Contrary',
    category: 'Startup / VC Fellowship',
    classYears: ['All class years'],
    timing: 'Fall',
    status: 'watching',
    confidence: 'high',
    funding: 'Not listed',
    location: 'Universities across the United States and Canada',
    url: 'https://contrary.com/blog/venture-partner-apps-2026',
    applicationUrl: 'https://contrarycap.typeform.com/ContraryVP2026',
    previousUrl: '',
    openDate: 'The 2026 application closed; watch late summer for the next student cohort',
    deadline: 'Closed September 13, 2026 at 11:59 PM PT for the previous cycle',
    tags: ['Venture capital', 'Finance', 'Startups', 'Founders', 'Campus community', 'Technology'],
    description:
      'Contrary Venture Partners are student connectors and investors who find promising founders on campus, research technology markets, and learn how early-stage companies are evaluated and supported. The role is a school-year commitment that continues through graduation.',
    eligibilitySummary:
      'Undergraduate and graduate students at universities across the United States and Canada; Contrary generally prefers applicants with more than one year of school remaining.',
    experienceSummary:
      'Students source and support founders, study technology and markets, learn venture investing, and join a long-term network of builders and investors.',
    detailBasis:
      'Contrary\'s official 2026 announcement confirms the student audience, U.S. and Canada coverage, school-year commitment, selection process, and previous September 13 deadline.',
    why:
      'A selective, recurring path into startups and venture work that students are unlikely to find through ordinary internship boards.',
    prep:
      'Build a point of view on early-stage technology, prepare examples of founder or campus-community involvement, and be ready to discuss how you identify exceptional builders.',
    sourceNote:
      'Official Contrary announcement confirms the 2026 cycle closed September 13, 2026. Monitor the official site for the next student Venture Partner application rather than reusing the expired form.',
    lastChecked: '2026-10-12',
    statusReviewedAt: '2026-10-12T13:00:00.000Z',
  },
  {
    id: 'z-fellows',
    name: 'Z Fellows',
    organization: 'Z Fellows',
    category: 'Startup / VC Fellowship',
    classYears: ['All class years'],
    timing: 'Rolling',
    status: 'open',
    confidence: 'high',
    funding: 'Optional $10,000 investment',
    location: 'Mostly virtual; final day in San Francisco or New York City',
    url: 'https://www.zfellows.com/',
    applicationUrl: 'https://docs.google.com/forms/d/1z5HG9Pj0hIxS2oZL_wcJS5QqDZlcVbkhYGHp5Kp_IGM/viewform',
    previousUrl: '',
    openDate: 'Applications are reviewed on a rolling basis for multiple cohorts each year',
    deadline: 'No application deadline is listed',
    tags: ['Founders', 'Startups', 'Technical builders', 'Product', 'Mentorship'],
    description:
      'Z Fellows is a one-week founder program for very early technical builders working on side projects or startups. Ten participants meet experienced founders, pressure-test what they are building, and enter a longer-term support network that continues after the cohort.',
    eligibilitySummary:
      'Technical builders of any age may apply, including college students. Applicants may be solo, have co-founders, or still be developing the project they want to pursue.',
    experienceSummary:
      'Cohorts are mostly virtual, with the final day in San Francisco or New York City. Participants can join without funding or optionally accept a $10,000 investment at a $1 billion valuation cap.',
    detailBasis:
      'The official site and current 2026 application confirm the one-week model, rolling review, multiple yearly cohorts, location format, applicant range, and optional investment terms.',
    why:
      'One of the clearest founder-first opportunities in ApplyFirst\'s scope and a strong alternative to traditional internship or new-grad recruiting.',
    prep:
      'Prepare a concise description of what you are building, the problem it solves, your ability to execute, and links that demonstrate prior technical or entrepreneurial work.',
    sourceNote:
      'Official Z Fellows sources confirm 2026 cohorts are accepting applications on a rolling basis with no deadline and that applicants can participate without taking the optional investment.',
    lastChecked: '2026-10-12',
    statusReviewedAt: '2026-10-12T13:00:00.000Z',
  },
  {
    id: 'neo-scholars',
    name: 'Neo Scholars',
    organization: 'Neo',
    category: 'Startup / VC Fellowship',
    classYears: ['All class years'],
    timing: 'To Be Announced',
    status: 'watching',
    confidence: 'high',
    funding: 'Optional $40,000 equity-free Residency grant',
    location: 'Mentorship community with optional San Francisco Residency',
    url: 'https://neo.com/scholars',
    previousUrl: '',
    openDate: '',
    deadline: '',
    tags: ['Computer science', 'Software engineering', 'Founders', 'Startups', 'Mentorship'],
    description: 'Neo Scholars supports college computer science students who may become startup founders or technical leaders. Scholars receive founder mentorship, startup recruiting introductions, a technical peer community, and the option to build through Neo Residency.',
    eligibilitySummary: 'College students who excel at computer science; future-cycle eligibility and application timing should be reconfirmed when Neo reopens applications.',
    experienceSummary: 'Scholars receive mentorship, direct access to startup leaders, accelerated startup recruiting, and community events. Student teams admitted to the optional three-month Neo Residency can receive a $40,000 equity-free grant and San Francisco workspace.',
    detailBasis: 'The previous intake closed. No new Scholars application verified.',
    why: 'A high-signal technical founder path that combines startup access, mentorship, and an alternative route to early career momentum.',
    prep: 'The previous intake closed. No new Scholars application verified.',
    sourceNote: 'The previous intake closed. No new Scholars application verified.',
    editionReviewed: true,
    lastChecked: '2026-12-17',
    statusReviewedAt: '2026-12-18T03:25:00.000Z',
    deliveryEnabled: false,
  },
  {
    id: 'pear-prime-2027',
    emailHighlight: 'Selective startup community',
    emailDescription: 'Connect with peers who want to start companies or lead engineering teams.',
    emailLocation: 'US. Startup access varies by company.',
    emailEligibility: 'Computer science students, recent graduates and early-career engineers.',
    name: 'Pear Prime 2027',
    organization: 'Pear VC',
    category: 'Startup / VC Fellowship',
    classYears: ['All class years'],
    timing: 'Rolling',
    status: 'open',
    confidence: 'high',
    funding: 'Career community; no compensation stated',
    location: 'United States; startup access varies by company',
    programModel: 'cohort',
    url: 'https://pear.vc/pear-prime-2027/',
    applicationUrl: 'https://airtable.com/appb7Nlzw1t0e8zq1/pagR9cksnxP2SINET/form',
    previousUrl: '',
    openDate: 'Applications are open for Pear Prime 2027',
    deadline: 'January 4, 2027',
    tags: ['Software engineering', 'Startups', 'Founding engineers', 'AI', 'Mentorship'],
    description: 'Pear Prime is a selective community for computer science students, new graduates, and early-career engineers who want to become founding engineers, technical leaders, or startup founders.',
    eligibilitySummary: 'The official 2027 page targets exceptional CS students, new graduates, and early-career engineers. Applicants should confirm any application-specific work authorization or location requirements in the form.',
    experienceSummary: 'Prime Engineers meet founders and technical leaders across Pear portfolio companies, explore startup roles, receive ongoing career coaching, and join a long-term network of engineers, founders, and investors.',
    detailBasis: 'Pear\'s official announcement confirms the 2027 cohort, current application, target audience, mentorship model, and January 4 deadline.',
    why: 'A strong early-career alternative for technical students who want direct startup and founder access rather than a conventional corporate recruiting path.',
    prep: 'Show strong engineering trajectory through projects, open-source work, research, or startup building and explain why an early-stage team fits your goals.',
    sourceNote: 'Official Pear Prime 2027 page says applications are open through January 4, 2027.',
    editionReviewed: true,
    lastChecked: '2026-12-17',
    statusReviewedAt: '2026-12-18T03:25:00.000Z',
  },
  {
    id: 'alumni-ventures-venture-fellow-2027',
    name: 'Venture Fellow Program',
    organization: 'Alumni Ventures',
    category: 'Startup / VC Fellowship',
    classYears: ['All class years'],
    timing: 'Winter',
    status: 'deadlineSoon',
    confidence: 'high',
    funding: 'Unpaid professional-development program',
    location: 'Remote in the United States',
    programModel: 'cohort',
    programDuration: '6 Months',
    weeklyCommitment: '5-7 hours per week',
    url: 'https://www.av.vc/venture-fellow-program',
    applicationUrl: 'https://job-boards.greenhouse.io/alumniventures/jobs/4489032009',
    previousUrl: '',
    openDate: 'Applications are open for the 2027 cohort starting February 1, 2027',
    deadline: 'November 30, 2026 at 12:00 PM ET, or earlier if 500 applications are received',
    tags: ['Venture capital', 'Startups', 'Entrepreneurship', 'Due diligence', 'Remote'],
    description:
      'Alumni Ventures Venture Fellow Program is a six-month remote professional extracurricular that teaches venture capital and entrepreneurship through curriculum, live deal sourcing, diligence work, and an investment-thesis capstone.',
    eligibilitySummary:
      'Open to U.S. residents who are U.S. citizens or lawful permanent residents. Prior professional venture-investing experience is not required.',
    experienceSummary:
      'Ten fellows commit about five to seven hours per week, complete a ten-week project sprint, submit sourced companies and diligence memos, attend network webinars, and build a sector investment thesis.',
    detailBasis:
      'The official Alumni Ventures page confirms the 2027 cohort, six-month remote format, ten-fellow limit, eligibility, weekly commitment, and application window.',
    why:
      'A concrete, structured route into venture capital for students and early-career applicants without a traditional VC resume.',
    prep:
      'Apply early because the window may close at 500 applications; prepare a startup you would source, a market thesis, and examples of independent research.',
    sourceNote:
      'Official Alumni Ventures page says applications run November 16-30, 2026 at noon ET and may close early at 500 applications.',
    lastChecked: '2026-11-16',
    statusReviewedAt: '2026-11-16T20:00:00.000Z',
  },
  {
    id: 'lime-connect-fellowship',
    name: 'Lime Connect Fellowship Program',
    organization: 'Lime Connect',
    category: 'Fellowship',
    classYears: ['Sophomore'],
    timing: 'Summer',
    status: 'watching',
    confidence: 'medium',
    funding: 'Leadership and career-development program',
    location: 'Virtual coaching and an in-person New York symposium',
    programModel: 'cohort',
    url: 'https://limeconnect.com/opportunities/leadership-programs/fellowship-program/',
    previousUrl: '',
    openDate: 'The 2026 cycle is closed; watch for the next sophomore cohort',
    deadline: 'The next application deadline has not been posted',
    tags: ['Students with disabilities', 'Leadership', 'Mentorship', 'Corporate partners', 'Sophomores'],
    description:
      'The Lime Connect Fellowship is a leadership and career-development program for highly accomplished U.S. sophomores with visible or invisible disabilities.',
    eligibilitySummary:
      'The most recent cycle required current sophomores at four-year U.S. universities, full-time enrollment for the following academic year, U.S. work eligibility, and self-identification as a person with a disability.',
    experienceSummary:
      'Fellows receive virtual learning and coaching, introductions to corporate partners, a multi-day leadership symposium in New York, and ongoing access to the Lime Connect Fellows community.',
    detailBasis:
      'The official page confirms the recurring program and most recent eligibility, but explicitly says 2026 applications are closed and does not yet post the next cycle.',
    why:
      'A high-value underclassmen pathway combining identity-informed career support, employer access, and a lasting professional community.',
    prep:
      'Create a Lime Connect account, prepare a recommendation request, and watch for the next application rather than reusing the closed 2026 dates.',
    sourceNote:
      'Official Lime Connect page says 2026 applications are closed. Keep monitoring until a future deadline and cohort year are explicit.',
    lastChecked: '2026-11-16',
    statusReviewedAt: '2026-11-16T20:00:00.000Z',
  },
  {
    id: 'pear-fellows',
    name: 'Pear Fellows',
    organization: 'Pear VC',
    category: 'Startup / VC Fellowship',
    classYears: ['All class years'],
    timing: 'Fall',
    status: 'watching',
    confidence: 'medium',
    funding: 'No compensation stated',
    location: 'U.S. universities; virtual curriculum and campus programming',
    programModel: 'cohort',
    url: 'https://pear.vc/fellows/',
    previousUrl: 'https://pear.vc/programs/dorm/fellows/',
    openDate: 'The 2026-2027 cycle is closed; watch for the next annual cohort',
    deadline: 'The next application deadline has not been posted',
    tags: ['Venture capital', 'Startups', 'Due diligence', 'Campus community', 'Mentorship'],
    description:
      'Pear Fellows is an immersive venture-capital apprenticeship for undergraduate, MBA, and PhD students who want to support founders and build investing or entrepreneurship skills.',
    eligibilitySummary:
      'The official page targets proactive students with a strong entrepreneurial network or industry expertise. Exact next-cycle enrollment and geography should be confirmed when applications reopen.',
    experienceSummary:
      'Fellows receive group and one-to-one mentorship, virtual curriculum, access to deal flow, responsibility for campus programming, and direction on company diligence and sector theses.',
    detailBasis:
      'Pear\'s current program page confirms the annual apprenticeship model; the archived 2026-2027 page shows that the previous deadline was August 9, 2026.',
    why:
      'A selective student venture path with hands-on investing exposure and meaningful founder access.',
    prep:
      'Build a clear sector point of view, map founders or startup communities you know, and watch the current Pear Fellows page for the next application.',
    sourceNote:
      'The current official Pear Fellows page confirms the recurring program but does not list a new deadline. The 2026-2027 deadline has passed.',
    lastChecked: '2026-11-16',
    statusReviewedAt: '2026-11-16T20:00:00.000Z',
  },
  {
    id: 'dorm-room-fund-investment-partner',
    name: 'Investment Partner Program',
    organization: 'Dorm Room Fund',
    category: 'Startup / VC Fellowship',
    classYears: ['All class years'],
    timing: 'Rolling',
    status: 'watching',
    confidence: 'medium',
    funding: 'Unpaid student investing role; annual community gathering costs covered',
    location: 'Remote across U.S. and Canadian regional teams',
    programModel: 'cohort',
    weeklyCommitment: 'About 10-15 hours per week',
    url: 'https://dormroomfund.com/join',
    previousUrl: '',
    openDate: 'The prior regional deadlines have passed; watch for the next application window',
    deadline: 'The next regional application deadlines have not been posted',
    tags: ['Venture capital', 'Startups', 'Student investors', 'Founders', 'Remote'],
    description:
      'Dorm Room Fund gives student investment partners real authority to source founders, diligence companies, make investment decisions, and build startup communities with mentorship from experienced investors.',
    eligibilitySummary:
      'Current students in the United States or Canada may apply, including freshmen. Applicants do not need prior finance experience, but should be able to commit consistently to a regional team.',
    experienceSummary:
      'Partners work on live deals, receive twice-weekly training, build an investment track record, organize regional founder events, and join a long-term network of student investors and alumni.',
    detailBasis:
      'The official join page confirms the student audience, rolling model, regional teams, training, investment authority, and covered annual community gathering; the prior 2026 regional deadlines have passed.',
    why:
      'A rare hands-on student venture program with real investment responsibility instead of only workshops or shadowing.',
    prep:
      'Develop a strong view of the founders and technical communities around you and prepare an example company you would source and defend.',
    sourceNote:
      'Official Dorm Room Fund page remains the canonical source. Keep the record in monitoring until the FAQ posts future regional deadlines.',
    lastChecked: '2026-11-16',
    statusReviewedAt: '2026-11-16T20:00:00.000Z',
  },
  {
    id: 'recurse-center',
    emailHighlight: 'Free · 6 or 12 weeks, full-time',
    emailDescription: 'Build your own projects and learn alongside other programmers.',
    emailRequirement: 'Submit code you wrote from scratch.',
    name: 'Recurse Center',
    organization: 'Recurse Center',
    category: 'Full-Time Alternative',
    classYears: ['All class years'],
    timing: 'Rolling',
    status: 'open',
    confidence: 'high',
    funding: 'Free program',
    location: 'Brooklyn, NY or remote worldwide',
    url: 'https://www.recurse.com/apply',
    applicationUrl: 'https://www.recurse.com/apply/retreat',
    previousUrl: '',
    openDate: 'Applications are always open and new batches begin about every six weeks',
    deadline: 'Rolling applications. Batches may fill before they begin.',
    tags: ['Software engineering', 'Programming', 'Independent learning', 'Community', 'Career transition'],
    description:
      'Recurse Center is a free, self-directed programming retreat where participants spend six or twelve full-time weeks becoming better programmers, building projects, learning with peers, and joining a lasting technical community. It is not a bootcamp or conventional job program.',
    eligibilitySummary:
      'Programmers at different career and education stages may apply. The application asks for code written from scratch, programming background, learning goals, and availability for a full-time commitment.',
    experienceSummary:
      'Participants attend at the Brooklyn hub or remotely worldwide, choose their own technical work, pair with peers, and participate during core weekday hours. Accepted applicants can choose an upcoming batch with available space.',
    detailBasis:
      'The official application page confirms rolling applications, six- and twelve-week formats, six-week batch cadence, Brooklyn or remote attendance, and that the January 4, 2027 batch is accepting applications.',
    why:
      'A credible full-time alternative for technical students and recent graduates who want deep programming growth and community outside a traditional corporate role.',
    prep:
      'Choose a project or technical area you genuinely want to explore, prepare a small program written from scratch, and explain how full-time participation would differ from learning alone.',
    sourceNote:
      'Official Recurse Center page says applications are always open and batches begin every six weeks. The January 4, 2027 batch is currently accepting applications.',
    lastChecked: '2026-11-16',
    statusReviewedAt: '2026-11-16T20:00:00.000Z',
  },
  {
    id: 'hrt-women-trading-technology',
    name: 'Women in Trading & Technology (WiTTI)',
    organization: 'Hudson River Trading',
    category: 'Winternship',
    classYears: ['Freshman', 'Sophomore'],
    timing: 'Winter',
    status: 'watching',
    confidence: 'high',
    funding: 'Paid program',
    location: 'New York City',
    url: 'https://www.hudsonrivertrading.com/student-opportunities/',
    applicationUrl: '',
    monitorUrl: 'https://www.hudsonrivertrading.com/student-opportunities/',
    previousUrl: '',
    openDate: 'January 2027 applications are closed; monitoring for the January 2028 cycle',
    deadline: 'The January 2028 application deadline has not been posted',
    tags: ['Trading', 'Quant', 'Women in tech', 'Finance'],
    description:
      'HRT Women in Trading & Technology is a 2-4 week January program introducing students to automated trading, software engineering, and algorithm development. In the latest published cycle, participants completed independent Python and C++ projects, attended technical talks and seminars, and learned how quantitative researchers and engineers work together at HRT.',
    eligibilitySummary:
      'Previous-cycle context: the January 2027 program accepted full-time undergraduates in a technical or quantitative discipline graduating between Fall 2028 and Summer 2030. Confirm the next cycle eligibility when applications reopen.',
    experienceSummary:
      'In-person in New York beginning January 4, 2027, with a flexible two-, three-, or four-week duration based on the student’s winter break.',
    detailBasis:
      'The official HRT student page confirms that January 2027 applications are closed and directs students to check back for January 2028. Program format and eligibility details are retained as clearly marked previous-cycle context.',
    why:
      'High-signal quant/finance discovery path for underclassmen, especially students exploring trading technology early.',
    prep:
      'Keep programming, probability, quantitative problem-solving, and technical-curiosity examples ready while ApplyFirst watches for the January 2028 application.',
    sourceNote:
      'The official HRT student page now says January 2027 applications are closed and asks students to check back for January 2028 applications.',
    lastChecked: '2026-12-25',
    statusReviewedAt: '2026-11-02T13:58:25.312Z',
  },
  {
    id: 'hrt-inside-hrt',
    name: 'Inside HRT',
    organization: 'Hudson River Trading',
    category: 'Discovery Program',
    classYears: ['Freshman', 'Sophomore'],
    timing: 'Spring',
    status: 'watching',
    confidence: 'medium',
    funding: 'Not listed',
    location: 'New York City',
    url: 'https://www.hudsonrivertrading.com/student-opportunities/',
    previousUrl: '',
    openDate: 'Spring program listed. No current Inside HRT application confirmed',
    deadline: 'Next application deadline has not been posted',
    tags: ['Software engineering', 'Quant', 'STEM', 'First-year students', 'Second-year students'],
    description:
      'Inside HRT is a three-day spring program for first- and second-year students exploring quantitative finance. Students join hands-on workshops, technical talks, and networking sessions with HRT employees while learning how computer science, mathematics, and other STEM disciplines connect to automated trading.',
    eligibilitySummary:
      'First- and second-year students pursuing computer science, mathematics, or another STEM-related degree.',
    experienceSummary:
      'Three in-person days in New York City with workshops, tech talks, and direct exposure to HRT teams.',
    detailBasis:
      'The current official HRT student-opportunities page confirms the program, audience, spring timing, and New York location, but its Inside HRT destination does not currently resolve to an active application.',
    why:
      'A compact underclassman introduction to quantitative finance before students need extensive finance or internship experience.',
    prep:
      'Prepare a current resume and examples from STEM coursework or projects while ApplyFirst watches for the next active application.',
    sourceNote:
      'Official HRT page lists Inside HRT as a three-day NYC spring program for first- and second-year STEM students, but its current destination returns no active application.',
    lastChecked: '2026-12-25',
  },
  {
    id: 'hrt-explore-hrt-us',
    name: 'Explore HRT — Spring 2027',
    organization: 'Hudson River Trading',
    category: 'Discovery Program',
    discoveryScope: 'core',
    classYears: ['Freshman', 'Sophomore'],
    audienceLabel: 'Full-time first- and second-year students graduating in 2029',
    timing: 'Spring',
    status: 'open',
    confidence: 'high',
    funding: 'Travel and hotel covered',
    location: 'Singapore, London, Mumbai or New York',
    programDuration: 'Three days in March or April 2027',
    url: 'https://www.hudsonrivertrading.com/student-opportunities/',
    monitorUrl: 'https://www.hudsonrivertrading.com/hrt-job/explore-hrt/',
    previousUrl: 'https://www.hudsonrivertrading.com/hrt-job/explore-hrt/',
    openDate: '',
    deadline: '',
    tags: ['Quantitative trading', 'STEM'],
    description: 'Build technical projects with HRT. Singapore March 17–19, London March 30–April 1, Mumbai April 4–6 and New York April 12–14.',
    eligibilitySummary: 'Graduating in 2029, full-time year 1 or 2 in math, computer science, statistics, physics or a related subject. Strong Python or C++ skills required. Mumbai is for India-based students targeting Singapore.',
    why: 'Try technical work at a trading firm.',
    prep: 'Select one location on the shared form. No fixed deadline confirmed.',
    sourceNote: 'HRT lists all four locations and 2029 graduates. Job 636 form options verified December 26. Direct recheck blocked December 28.',
    detailBasis: 'Official HRT directory and December 26 intake review. Recheck the live form before sharing.',
    editionReviewed: true,
    lastChecked: '2026-12-28',
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
    deliveryEnabled: false,
    requiresConfirmation: false,
    applicationUrl: 'https://www.hudsonrivertrading.com/hrt-job/explore-hrt/',
    lastFormCheck: '2026-12-26',
    manualOpenUntil: '2026-12-29T23:59:00Z',
    actionLabel: 'Check application',
  },
  {
    id: 'imc-launchpad-us',
    manualOpenUntil: '2027-01-01T01:06:00Z',
    name: 'Launchpad 2027 — Chicago',
    organization: 'IMC Trading',
    category: 'Discovery Program',
    classYears: ['Sophomore'],
    timing: 'Rolling',
    status: 'open',
    confidence: 'high',
    funding: 'Round-trip travel, hotel and meals',
    location: 'Chicago, in person',
    url: 'https://www.imc.com/us/careers/students-graduates/programs/launchpad',
    previousUrl: '',
    openDate: 'Rolling review',
    deadline: '',
    tags: ['Software engineering', 'Quantitative trading', 'Second-year students', 'Trading simulations'],
    description: 'Try mock trading or engineering workshops in Chicago. You can attend one track.',
    eligibilitySummary: 'Second-year undergraduates graduating September 2028–July 2029 with current or future long-term US work eligibility. Trading requires quantitative skills. Software requires programming and algorithms and offers no sponsorship for this opening.',
    experienceSummary: 'The software program runs March 31–April 1. Its form separately asks about availability through April 2.',
    detailBasis: 'Official program and application review, December 28, 2026.',
    why: 'Explore accelerated interviews for 2028 internships.',
    prep: 'Choose the track that fits your skills. No fixed deadline published.',
    sourceNote: 'IMC lists rolling review. Trading 5040483101 and Software 5039502101 have separate active forms under one Chicago edition.',
    lastChecked: '2026-12-28',
    deliveryEnabled: false,
    requiresConfirmation: false,
    intake: 'rolling',
    programDuration: 'Trading March 18–19 or Software Engineering March 31–April 1, 2027',
    applicationUrl: 'https://www.imc.com/us/careers/students-graduates/programs/launchpad',
    actionLabel: 'Compare tracks',
    applicationRoutes: [{ label: 'Trading', url: 'https://www.imc.com/us/careers/jobs/5040483101/apply' }, { label: 'Software Engineering', url: 'https://www.imc.com/us/careers/jobs/5039502101/apply' }],
    editionReviewed: true,
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
  },
  {
    id: 'apple-swift-student-challenge-2027',
    name: 'Swift Student Challenge 2027',
    organization: 'Apple',
    category: 'Discovery Program',
    classYears: ['All class years'],
    timing: 'Winter',
    status: 'expectedSoon',
    confidence: 'high',
    funding: 'Apple Developer Program membership for winners; distinguished-winner recognition',
    location: 'Global online submission; U.S. students eligible',
    programModel: 'cohort',
    url: 'https://developer.apple.com/swift-student-challenge/',
    previousUrl: '',
    openDate: 'Submissions open February 8, 2027',
    deadline: 'February 28, 2027 at 11:59 PM PST',
    tags: ['Software engineering', 'iOS', 'Swift', 'App development', 'Design'],
    description:
      'Apple\'s Swift Student Challenge invites students to design and build an original interactive app playground that demonstrates coding skill, creativity, and product thinking on an Apple platform.',
    eligibilitySummary:
      'Students must meet Apple\'s current age, enrollment, developer-registration, and prior-winner rules. U.S. students are eligible, and the official policy should be checked before submission.',
    experienceSummary:
      'Students prepare an app submission, can attend free Apple preparation sessions, and compete for winner recognition and Apple Developer Program membership. Distinguished Winners receive additional Apple recognition and programming.',
    detailBasis:
      'Apple\'s official challenge page confirms the February 8-28, 2027 submission window and current preparation resources.',
    why:
      'A high-signal student build challenge that rewards both engineering and design and can create a concrete portfolio artifact before internship recruiting.',
    prep:
      'Review the official eligibility policy, attend preparation sessions, and begin building and testing the app before the February submission window.',
    sourceNote:
      'Official Apple Developer page says 2027 submissions open February 8 and close February 28 at 11:59 PM PST.',
    lastChecked: '2026-11-16',
    statusReviewedAt: '2026-11-16T20:00:00.000Z',
  },
  {
    id: 'sig-first-year-quant-discovery-2027',
    name: 'First-Year Quantitative Trading Discovery Event',
    organization: 'Susquehanna',
    category: 'Discovery Program',
    classYears: ['Freshman', 'Sophomore'],
    timing: 'Winter',
    status: 'watching',
    confidence: 'medium',
    funding: 'Free virtual event',
    location: 'Virtual in the United States',
    url: 'https://careers.sig.com/jobs/11571?lang=en-us',
    previousUrl: '',
    openDate: '2027 application availability unconfirmed',
    deadline: 'No current application deadline confirmed',
    tags: ['Quantitative trading', 'Software engineering', 'Freshmen', 'Sophomores', 'Virtual'],
    description:
      'Susquehanna\'s virtual discovery event gives first- and second-year college students an early look at quantitative trading and how math, technology, and rapid decision-making come together inside a trading firm.',
    eligibilitySummary:
      'Open to first- and second-year college students, as well as high school students, with interest in math, physics, computer science, engineering, finance, economics, information systems, or technology.',
    experienceSummary:
      'The event is offered virtually in December 2026 and May 2027 and is designed to help students build a relationship with Susquehanna before they are ready for internships or full-time roles.',
    detailBasis:
      'The previously reviewed Susquehanna posting described the virtual format, two session windows, and first- and second-year eligibility.',
    why:
      'An unusually early, nationally accessible quant and technology discovery route for freshmen who are not yet ready for internship recruiting.',
    prep:
      'Submit a current resume and prepare questions about quantitative trading, technology, and future student pathways.',
    sourceNote:
      'The careers site timed out. Confirm the correct discovery event and application window before applying.',
    lastChecked: '2026-11-16',
    statusReviewedAt: '2026-11-16T20:00:00.000Z',
  },
  {
    id: 'sig-growth-equity-discovery-2027',
    name: 'Growth Equity Discovery Program',
    organization: 'Susquehanna Growth Equity',
    category: 'Discovery Program',
    classYears: ['Sophomore'],
    timing: 'Spring',
    status: 'watching',
    confidence: 'medium',
    funding: 'Not listed',
    location: 'Bala Cynwyd, PA',
    url: 'https://careers.sig.com/jobs/11191?lang=en-us',
    previousUrl: '',
    openDate: '2027 application availability unconfirmed',
    deadline: 'No current application deadline confirmed',
    tags: ['Growth equity', 'Venture capital', 'Technology investing', 'Sophomores', 'Startups'],
    description:
      'Susquehanna Growth Equity Discovery Program introduces sophomores to technology-focused growth investing, value creation, the firm\'s investment approach, and preparation for future growth-equity interviews.',
    eligibilitySummary:
      'Open to students planning to graduate in Winter 2028 or Spring 2029 who are interested in technology, investing, and growth equity.',
    experienceSummary:
      'Students learn from investing and value-creation teams, explore Susquehanna Growth Equity\'s entrepreneurial environment, and receive an early look at its internship program.',
    detailBasis:
      'The previously reviewed Susquehanna posting described the 2027 program, target graduation window, and technology-investing focus.',
    why:
      'A direct sophomore pathway into startup and growth-equity work that complements ApplyFirst\'s founder and venture coverage.',
    prep:
      'Prepare a resume, one technology company you find compelling, and a concise explanation of why growth equity interests you.',
    sourceNote:
      'The careers site timed out. Confirm the correct discovery event and application window before applying.',
    lastChecked: '2026-11-16',
    statusReviewedAt: '2026-11-16T20:00:00.000Z',
  },
  {
    id: 'sig-capital-markets-discovery-2027',
    name: 'Capital Markets Discovery Program',
    organization: 'Susquehanna',
    category: 'Discovery Program',
    classYears: ['Sophomore'],
    timing: 'Spring',
    status: 'watching',
    confidence: 'medium',
    funding: 'Not listed',
    location: 'New York, NY',
    url: 'https://careers.sig.com/machine-learning-engineering/jobs/11259?lang=en-us',
    previousUrl: '',
    openDate: '2027 application availability unconfirmed',
    deadline: 'No current application deadline confirmed',
    tags: ['Capital markets', 'Equity research', 'Finance', 'Quantitative analysis', 'Sophomores'],
    description:
      'Susquehanna\'s Capital Markets Discovery Program introduces sophomores to sell-side research, derivatives sales, and ETF sales through panels, employee conversations, and interactive market games.',
    eligibilitySummary:
      'Open to students graduating in Winter 2028 or Spring 2029 with interest or coursework in finance, economics, math, statistics, computer science, or engineering.',
    experienceSummary:
      'The Spring 2027 New York program offers an early view of investment-finance careers and Susquehanna\'s analytical, collaborative culture.',
    detailBasis:
      'The previously reviewed Susquehanna posting described the Spring 2027 program, New York location, eligible graduation window, and target majors.',
    why:
      'A nationally relevant sophomore finance discovery program with room for technical and quantitative students.',
    prep:
      'Submit a resume and prepare examples of market curiosity, analytical thinking, and interest in research or sales pathways.',
    sourceNote:
      'The careers site timed out. Confirm the correct discovery event and application window before applying.',
    lastChecked: '2026-11-16',
    statusReviewedAt: '2026-11-16T20:00:00.000Z',
  },
  {
    id: 'sig-quant-trading-strategy-discovery-2027',
    name: 'Quantitative Trading & Strategy Discovery Program',
    organization: 'Susquehanna',
    category: 'Discovery Program',
    classYears: ['Sophomore'],
    timing: 'Rolling',
    status: 'watching',
    confidence: 'medium',
    funding: 'Not listed',
    location: 'New York City',
    url: 'https://careers.sig.com/jobs/11148',
    previousUrl: '',
    openDate: '2027 application availability unconfirmed',
    deadline: 'No current application deadline confirmed',
    tags: ['Quantitative trading', 'Strategy development', 'Software engineering', 'C++'],
    description:
      'Susquehanna’s multi-day Quantitative Trading and Quantitative Strategy Development Discovery Program introduces students to quantitative development, trading, signal creation, low-latency execution, and the C++ systems behind systematic markets. The invitation-only event includes interactive sessions, assessment-based challenges, and interviews connected to Summer 2028 internship opportunities.',
    eligibilitySummary:
      'Students planning to graduate in Winter 2028 or Spring 2029 with interest in mathematics, computer science, engineering, physics, statistics, finance, or economics.',
    experienceSummary:
      'A multi-day, in-person New York event combining technical learning, trading and strategy exposure, challenges, and interviews.',
    detailBasis:
      'The program description lists the audience and experience. The listing expiration does not establish an application deadline.',
    why:
      'A direct early pathway into quantitative trading and low-latency software work before Summer 2028 recruiting.',
    prep:
      'Prepare a resume and examples of probability, markets, programming and quantitative problem solving.',
    sourceNote:
      'The careers site timed out. Confirm the correct discovery event and application window before applying.',
    lastChecked: '2026-11-16',
    statusReviewedAt: '2026-11-16T20:00:00.000Z',
  },
  {
    id: 'sig-trading-system-engineer-discovery-2027',
    name: 'Trading System Engineer Discovery Program',
    organization: 'Susquehanna',
    category: 'Discovery Program',
    classYears: ['Sophomore'],
    timing: 'Rolling',
    status: 'watching',
    confidence: 'medium',
    funding: 'Not listed',
    location: 'Bala Cynwyd, PA',
    url: 'https://careers.sig.com/predictions/jobs/11491?lang=en-us',
    previousUrl: '',
    openDate: '2027 application availability unconfirmed',
    deadline: 'No current application deadline confirmed',
    tags: ['C++', 'Software engineering', 'Low-latency systems', 'Trading infrastructure'],
    description:
      'Susquehanna’s multi-day Trading System Engineer Discovery Program shows students how C++ engineers build low-latency trading systems and complex strategies. Participants join interactive technical sessions, assessment-based challenges, and interviews that can lead toward Summer 2028 internship opportunities.',
    eligibilitySummary:
      'Students planning to graduate in Winter 2028 or Spring 2029 with backgrounds in computer science, computer engineering, physics, mathematics, or statistics.',
    experienceSummary:
      'An in-person event near Philadelphia focused on C++ engineering, trading systems, technical challenges, and internship-pathway interviews.',
    detailBasis:
      'The program description lists the audience and experience. The listing expiration does not establish an application deadline.',
    why:
      'A rare early program specifically focused on systems engineering rather than general software internship recruiting.',
    prep:
      'Prepare a resume and examples of C++ fundamentals, systems thinking and technical problem solving.',
    sourceNote:
      'The careers site timed out. Confirm the correct discovery event and application window before applying.',
    lastChecked: '2026-11-16',
    statusReviewedAt: '2026-11-16T20:00:00.000Z',
  },
  {
    id: 'akuna-trading-sneak-peek-2027',
    name: 'Trading Sneak Peek — January 2027',
    organization: 'Akuna Capital',
    category: 'Discovery Program',
    discoveryScope: 'core',
    classYears: [],
    audienceLabel: 'December 2027–July 2028 graduates',
    timing: 'Winter',
    status: 'open',
    confidence: 'high',
    funding: 'Unpaid. Travel, housing, lunch and social events included.',
    location: 'Chicago headquarters, in person',
    programDuration: 'January 4–6 or 7–8, 2027',
    url: 'https://akunacapital.com/careers/job/8011500/',
    previousUrl: 'https://akunacapital.com/careers/job/7986086/expression-of-interest-2027-trading-sneak-peek-weeks/?gh_jid=7986086',
    openDate: '',
    deadline: '',
    tags: ['Trading', 'Options'],
    description: 'Options trading workshops. Applying to one season rules out consideration for the other two this recruiting year.',
    eligibilitySummary: 'BS, MS or PhD in a quantitative, engineering, economics or related discipline, graduating December 2027–July 2028. Strong math and trading interest required.',
    why: 'Options trading workshops. Applying to one season rules out consideration for the other two this recruiting year.',
    prep: 'Check the official eligibility and participation requirements before applying.',
    sourceNote: 'Options trading workshops. Applying to one season rules out consideration for the other two this recruiting year.',
    detailBasis: 'Official program and intake review, December 17, 2026.',
    applicationUrl: 'https://akunacapital.com/careers/job/8011500/?gh_jid=8011500',
    editionReviewed: true,
    lastChecked: '2026-12-17',
    statusReviewedAt: '2026-12-18T03:25:00.000Z',
    deliveryEnabled: false,
  },
  {
    id: 'deshaw-fellowships-watch',
    name: 'D. E. Shaw Fellowships',
    organization: 'D. E. Shaw',
    category: 'Fellowship',
    classYears: ['All class years'],
    timing: 'Rolling',
    status: 'watching',
    confidence: 'medium',
    funding: 'Stipend',
    location: 'Varies by fellowship',
    url: 'https://fellowships.deshaw.com/',
    previousUrl: '',
    openDate: 'Fellowship timing depends on the specific D. E. Shaw fellowship',
    deadline: 'Verify each fellowship deadline before alerting',
    tags: ['Quant', 'Finance', 'Fellowship', 'Stipend'],
    description:
      'D. E. Shaw Fellowships are short educational programs that expose intellectually curious students to the firm through case studies, seminars, and sessions with analysts.',
    eligibilitySummary:
      'Eligibility depends on the specific fellowship; students should verify the official fellowship page.',
    experienceSummary:
      'Fellows participate in educational sessions, technical or analytical case studies, and firm exposure programming, with stipend support in some fellowships.',
    detailBasis:
      'Official fellowship domain exists and trusted student lists describe multiple D. E. Shaw fellowship variants.',
    why:
      'Good quant/finance discovery layer for students who want structured exposure before direct internships.',
    prep:
      'Identify the specific fellowship track, prepare analytical examples, and verify deadline and eligibility on the official page.',
    sourceNote:
      'Trusted LuisaE source list describes D. E. Shaw Fellowships and points to the official fellowship domain; each fellowship should be verified individually before alerts.',
    lastChecked: '2026-08-22',
  },
  {
    id: 'two-sigma-freshman-swe-watch',
    name: 'Freshman Software Engineering',
    organization: 'Two Sigma',
    category: 'Discovery Program',
    classYears: ['Freshman'],
    timing: 'Summer',
    status: 'watching',
    confidence: 'medium',
    funding: 'Paid program',
    location: 'New York, NY',
    url: 'https://careers.twosigma.com/careers/OpenRoles',
    previousUrl: 'https://www.twosigma.com/careers/internships/',
    openDate: 'Watch Two Sigma open roles for freshman-specific SWE postings',
    deadline: 'Current freshman-specific posting is not live',
    tags: ['Software engineering', 'Quant', 'Finance', 'Freshman'],
    description:
      'Two Sigma Freshman Software Engineering is tracked as a potential early-underclassmen quant/SWE pathway; the exact posting should appear on Two Sigma’s official open-roles board when available.',
    eligibilitySummary:
      'Freshman-specific eligibility should be confirmed from the exact open-role posting once it appears.',
    experienceSummary:
      'Expected to align with Two Sigma’s engineering internship environment: technical training, mentorship, senior-leader exposure, and project ownership.',
    detailBasis:
      'Two Sigma’s official open-roles board is the canonical place to watch for a current freshman-specific posting.',
    why:
      'Worth watching because freshman-specific quant/SWE pathways are rare and high value when they appear.',
    prep:
      'Prepare systems/programming examples and monitor Two Sigma careers for freshman-specific roles or campus-event signals.',
    sourceNote:
      'Two Sigma’s official open-roles board should show the freshman-specific SWE posting when available; ApplyFirst should not send alerts until that exact posting is live.',
    lastChecked: '2026-08-22',
  },
  {
    id: 'nrf-foundation-scholarships',
    name: 'NRF Foundation Scholarships',
    organization: 'NRF Foundation',
    category: 'Scholarship / Funding',
    monitoringEnabled: false,
    classYears: ['All class years'],
    timing: 'Fall',
    status: 'watching',
    confidence: 'high',
    funding: 'Scholarship',
    location: 'United States',
    url: 'https://nrffoundation.org/retail-scholarships',
    previousUrl: 'https://nrffoundation.org/campus/scholarships',
    openDate: 'Tuition scholarships reopen in January 2027; other listed scholarships reopen in fall 2027',
    deadline: 'No current umbrella deadline; track each live scholarship separately',
    tags: ['Scholarship', 'Retail tech', 'Conference / Travel Funding', 'Leadership'],
    description:
      'NRF Foundation Scholarships collect undergraduate funding opportunities tied to retail leadership, case competitions, student ambassadorship, technology majors, and Student Program travel.',
    eligibilitySummary:
      'Undergraduate eligibility varies by scholarship; some opportunities are tied to NRF University Member Schools, majors, retail interest, or event participation.',
    experienceSummary:
      'Students can earn tuition scholarships, case competition experience, New York Student Program travel, retail-career exposure, and leadership opportunities.',
    detailBasis:
      'The official NRF Foundation page shows the October 13 and October 20 scholarship windows as closed. Rising Retail Stars is tracked separately because it remains open through October 30, 2026.',
    why:
      'Keep as one umbrella record for now: it is useful funding/travel support, but each sub-scholarship only deserves its own record once timing or tech fit becomes strong enough.',
    prep:
      'Review each scholarship when its own cycle opens; do not rely on the umbrella page as a single application window.',
    sourceNote:
      'This umbrella record is not monitored as one alert source because the page mixes several scholarship cycles. Rising Retail Stars is tracked separately through October 30, 2026; tuition scholarships reopen in January 2027.',
    lastChecked: '2026-10-26',
    statusReviewedAt: '2026-10-26T16:20:00.000Z',
  },
  {
    id: 'nrf-rising-retail-stars-2026',
    name: 'Rising Retail Stars',
    organization: 'NRF Foundation',
    category: 'Conference / Travel Funding',
    classYears: ['Freshman', 'Sophomore'],
    timing: 'Winter',
    status: 'watching',
    confidence: 'high',
    funding: 'NRF NXT travel scholarship',
    location: 'New York, NY',
    url: 'https://nrffoundation.org/retail-scholarships',
    previousUrl: '',
    openDate: 'The 2027 trip nomination window has closed; watch for the next underclassmen cycle',
    deadline: 'The next nomination deadline has not been posted',
    tags: ['Conference / Travel Funding', 'Freshman', 'Sophomore', 'Retail careers', 'Advisor nomination'],
    description:
      'NRF Foundation Rising Retail Stars is an advisor-nominated travel scholarship for freshmen and sophomores who want early exposure to retail careers. Selected students receive a trip to NRF NXT in New York City, held January 7-10, 2027.',
    eligibilitySummary:
      'For college freshmen and sophomores who can be nominated by a college advisor. Students should contact the NRF Student Association advisor at their school to confirm nomination access and eligibility.',
    experienceSummary:
      'A funded trip to NRF NXT in New York City with industry exposure, career programming, and opportunities to explore paths across retail.',
    detailBasis:
      'The official NRF Foundation page confirms the advisor-nominated program; the October 30, 2026 nomination deadline has passed.',
    why:
      'A time-sensitive underclassmen opportunity that offers funded access to a major industry event rather than a general scholarship search result.',
    prep:
      'Identify your school\'s NRF Student Association advisor and watch for the next nomination window.',
    sourceNote:
      'The October 30, 2026 advisor-nomination deadline has passed. Keep the program monitored for the next freshman and sophomore cycle.',
    lastChecked: '2026-11-16',
    statusReviewedAt: '2026-11-16T20:00:00.000Z',
  },
  {
    id: 'google-scholarships-watch',
    name: 'Google Scholarships',
    organization: 'Google',
    category: 'Scholarship / Funding',
    classYears: ['All class years'],
    timing: 'Rolling',
    status: 'watching',
    confidence: 'medium',
    funding: 'Scholarship',
    location: 'Varies by scholarship',
    url: 'https://www.google.com/about/careers/applications/buildyourfuture/scholarships',
    previousUrl: 'https://buildyourfuture.withgoogle.com/scholarships/google-conference-scholarships',
    openDate: 'Watch Google Careers scholarships for US/AMER openings',
    deadline: 'Scholarship deadlines vary by program',
    tags: ['Scholarship', 'Conference / Travel Funding', 'Google', 'Access & Prep'],
    description:
      'Google Scholarships tracks Google student scholarship and conference-funding pathways; the US/AMER options should appear on the official Google Careers scholarships page when available.',
    eligibilitySummary:
      'Eligibility depends on the specific Google scholarship or conference award.',
    experienceSummary:
      'Potential support includes scholarship funding, conference access, and visibility into Google student pathways.',
    detailBasis:
      'Google Careers scholarships is the canonical watch page for US/AMER scholarship availability, but individual scholarship timing should be confirmed when listings appear.',
    why:
      'Important funding layer, but alerts should wait until a specific scholarship or conference-funding listing appears.',
    prep:
      'Track exact scholarship listings, confirm region/identity/major requirements, and avoid relying on stale Build Your Future URLs.',
    sourceNote:
      'Official Google Careers scholarships page is the canonical place to watch for US/AMER options; ApplyFirst needs program-specific scholarship pages before alerting.',
    lastChecked: '2026-08-22',
  },
  {
    id: 'acm-w-research-conference-scholarships',
    name: 'ACM-W Research Conference Scholarships',
    organization: 'ACM-W',
    category: 'Conference / Travel Funding',
    classYears: ['All class years'],
    timing: 'Rolling',
    status: 'watching',
    confidence: 'high',
    funding: 'Travel support',
    location: 'Conference travel',
    url: 'https://women.acm.org/scholarships/',
    previousUrl: '',
    openDate: 'Six conference-date deadline groups run throughout the year',
    deadline: 'February 15, 2027',
    tags: ['Research conference', 'CS research', 'Women in computing'],
    description:
      'ACM-W Research Conference Scholarships help students attend computing research conferences when travel funding is a barrier.',
    eligibilitySummary:
      'For computing students attending eligible research conferences. Prior recipients cannot reapply. An advisor letter is required. February 15 applies only to conferences from April through May 2027.',
    experienceSummary:
      'Travel-support funding for conference attendance, networking, and exposure to computing research communities.',
    detailBasis: 'The February 15 deadline covers conferences from April 1 through May 31, 2027.',
    why:
      'Useful for students who want to attend research conferences before they have a large travel budget or strong academic network.',
    prep:
      'Pick the conference first, draft why attendance supports your path, and ask an advisor early for the support letter.',
    sourceNote: 'The latest official page snapshot lists a February 15 submission deadline. Conference dates are separate. Confirm eligibility and the relevant window.',
    lastChecked: '2026-12-19',
    statusReviewedAt: '2026-12-19T04:22:29.008Z',
  },
  {
    id: 'rewriting-the-code-community',
    name: 'Student Community',
    organization: 'Rewriting the Code',
    category: 'Community / Prep Program',
    classYears: ['All class years'],
    timing: 'Rolling',
    status: 'open',
    confidence: 'high',
    funding: 'Free',
    location: 'Virtual and in-person events',
    url: 'https://rewritingthecode.org/',
    previousUrl: '',
    openDate: 'Rolling',
    deadline: 'Program-specific events vary',
    tags: ['Women in tech', 'Mentorship', 'Career events'],
    description:
      'Rewriting the Code is a technical community and career-support network for women and nonbinary students in tech.',
    eligibilitySummary:
      'Student and early-career community access; individual programs and events have separate requirements.',
    experienceSummary:
      'Community programming, mentorship, career events, company access, and peer support.',
    detailBasis:
      'Current official site confirms year-round community access and programming.',
    why:
      'High-signal community layer for women in tech that combines peer support, career programming, company access, and practical resources.',
    prep:
      'Join the community first, then watch the member portal, events calendar, and company programs for higher-leverage opportunities.',
    sourceNote:
      'Official Rewriting the Code site confirms free community access, student and early-career programming, and year-round member support.',
    lastChecked: '2026-08-18',
  },
  {
    id: 'colorstack-membership',
    name: 'ColorStack Membership',
    organization: 'ColorStack',
    category: 'Community / Prep Program',
    classYears: ['All class years'],
    timing: 'Rolling',
    status: 'watching',
    confidence: 'high',
    funding: 'Free',
    location: 'Virtual community and events',
    url: 'https://www.colorstack.org/students',
    previousUrl: '',
    openDate: 'Rolling membership application',
    deadline: 'Membership is open; events and partner programs vary',
    tags: ['Black CS students', 'Latinx CS students', 'Career fairs'],
    description:
      'ColorStack Membership is a community layer for Black and Latinx computer science students building networks and career access.',
    eligibilitySummary:
      'Black and Latinx undergraduate CS students in the U.S. per official student page.',
    experienceSummary:
      'Community, Slack support, events, resume visibility, career fairs, and partner opportunities.',
    detailBasis:
      'Current official ColorStack student page confirms rolling member application.',
    why:
      'A strong example of community as opportunity infrastructure: Slack support, workshops, resume visibility, and partner events.',
    prep: 'Join early, keep resume materials updated, and watch monthly opportunities and career fair announcements.',
    sourceNote:
      'Official ColorStack student page confirms the member application for Black and Latinx undergraduate CS students in the US.',
    lastChecked: '2026-08-18',
  },
  {
    id: 'nsf-reu-computer-science',
    name: 'Research Experiences for Undergraduates',
    organization: 'U.S. National Science Foundation',
    category: 'Fellowship',
    classYears: ['All class years'],
    timing: 'Winter',
    status: 'watching',
    confidence: 'medium',
    funding: 'Stipend',
    location: 'Host-site dependent',
    url: 'https://www.nsf.gov/funding/initiatives/reu',
    previousUrl: '',
    openDate: 'Watch individual REU sites and NSF ETAP for winter application openings',
    deadline: 'Site-specific student deadlines vary by host site',
    tags: ['Research', 'Graduate school prep', 'Summer'],
    description:
      'NSF Research Experiences for Undergraduates funds undergraduate research opportunities across host sites and technical areas.',
    eligibilitySummary:
      'Undergraduate eligibility varies by REU site; students apply through host sites or NSF ETAP where applicable.',
    experienceSummary:
      'Summer research experience with faculty or lab mentors, often including stipend and research-community exposure.',
    detailBasis:
      'Current official NSF REU page confirms the site-based model; exact deadlines are host-site specific.',
    why:
      'High-value research pathway for undergraduates considering graduate school, research careers, or deeper technical specialization.',
    prep:
      'Search for CS-adjacent REU sites, request references early, and tailor statements to each lab or research theme.',
    sourceNote:
      'Official NSF REU page confirms undergraduate research sites, stipends, and the student application path through host sites or NSF ETAP.',
    lastChecked: '2026-08-18',
  },
  {
    id: 'swe-scholarships',
    name: 'SWE Scholarships',
    organization: 'Society of Women Engineers',
    category: 'Scholarship / Funding',
    classYears: ['All class years'],
    timing: 'Winter',
    status: 'watching',
    confidence: 'high',
    funding: 'Scholarship',
    location: 'Scholarship',
    url: 'https://swe.org/scholarships-overview/',
    previousUrl: 'https://swe.org/apply-for-a-swe-scholarship/',
    openDate: 'Watch December for Collegiate/Graduate and February for Emerging First Year; the 2026-27 cycle is closed',
    deadline: 'Watch January and March scholarship deadlines by application type',
    tags: ['Engineering', 'Women in STEM', 'Scholarship'],
    description:
      'SWE Scholarships are scholarship opportunities for women pursuing engineering, engineering technology, and related STEM paths.',
    eligibilitySummary:
      'Eligibility depends on scholarship type, academic level, major, and SWE application requirements.',
    experienceSummary:
      'Funding support rather than a work program; useful to track early because application windows vary by applicant type.',
    detailBasis:
      'Current official SWE overview says the 2026-27 cycle is closed and links to the next interest form.',
    why:
      'Broad scholarship pool for women in engineering and related technical disciplines, often worth watching early in the year.',
    prep:
      'Check membership requirements, gather academic details, and save scholarships that match year, major, and identity criteria.',
    sourceNote:
      'Official SWE scholarship overview confirms the 2026-27 cycle is closed and links to the 2027-2028 interest form; the apply page keeps the detailed application timeline.',
    lastChecked: '2026-08-18',
  },
  {
    id: 'ghc-scholarship-watch',
    name: 'Grace Hopper Celebration Scholarship Watch',
    organization: 'AnitaB.org',
    category: 'Conference / Travel Funding',
    classYears: ['All class years'],
    timing: 'Spring',
    status: 'watching',
    confidence: 'high',
    funding: 'Travel support',
    location: 'Conference',
    url: 'https://ghc.anitab.org/awards-programs/scholarships',
    previousUrl: '',
    openDate: 'GHC scholarship opportunities are currently closed; an interest form is available',
    deadline: 'Next scholarship application deadline has not been posted',
    tags: ['GHC', 'Women in computing', 'Conference / Travel Funding'],
    description:
      'Grace Hopper Celebration scholarship tracking helps students watch for conference funding and related AnitaB.org student programs.',
    eligibilitySummary:
      'Scholarship eligibility changes by program; students should join the official interest list and verify each future award’s criteria when applications reopen.',
    experienceSummary:
      'Conference access, recruiting visibility, community programming, technical sessions, and sponsorship pathways.',
    detailBasis:
      'The current official GHC scholarships page says opportunities are closed and offers an interest form. The 2026 Kamala Scholars application is also closed.',
    why:
      'Major women-in-computing conference pathway with recruiting, community, technical sessions, and visibility for students.',
    prep:
      'Track the official GHC site, school sponsorship paths, employer sponsorships, and local women-in-tech group funding options.',
    sourceNote:
      'Official GHC scholarship pages currently show closed status and interest-list access only. Do not send an opening alert until a new application page and future deadline are posted.',
    lastChecked: '2026-10-04',
    statusReviewedAt: '2026-10-04T14:40:33.036Z',
  },
  {
    id: 'jpmorgan-ib-markets-insights',
    liveTimingEligible: true,
    name: 'IB & Markets Insights Program',
    organization: 'JPMorganChase',
    category: 'Discovery Program',
    classYears: ['Sophomore'],
    timing: 'Fall',
    status: 'watching',
    confidence: 'high',
    funding: 'Travel and accommodations covered for eligible participants',
    location: 'Chicago, New York, or San Francisco',
    url: 'https://jpmc.recsolu.com/app/collect/event/PmuqzKf0GsBN1KG_vpKrBA',
    previousUrl: '',
    openDate: 'The 2026 registration window has closed; watch for the next sophomore cycle',
    deadline: 'The next application deadline has not been posted',
    tags: ['Investment banking', 'Markets', 'Finance', 'Sophomores', 'Summer Analyst pipeline'],
    description:
      'JPMorganChase IB & Markets Insights is a set of in-person December events for sophomores exploring Investment Banking or Markets. The program covers how client-facing teams operate, industry career paths, recruiting and interview preparation, and the 2028 Summer Analyst process.',
    eligibilitySummary:
      'Students at a U.S.-based undergraduate institution graduating between December 2028 and June 2029. The page also lists a 3.6 minimum GPA and U.S. work authorization for related internship roles.',
    experienceSummary:
      'Investment Banking events take place in Chicago on December 2, New York on December 3, and San Francisco on December 4. The Markets event takes place in New York on December 4. Eligible registrants receive a HireVue assessment, and selected participants receive travel-booking instructions.',
    detailBasis:
      'Current official JPMorganChase Yello registration page, reviewed October 5, 2026.',
    why:
      'A sophomore-specific finance discovery program with direct recruiting preparation before the 2028 Summer Analyst cycle.',
    prep:
      'Complete the candidate profile and attachments before submitting, then finish the HireVue within two days of receiving it for priority consideration.',
    sourceNote:
      'The October 15, 2026 registration deadline has passed. Keep the program monitored for a future JPMorganChase sophomore insights cycle.',
    lastChecked: '2026-11-16',
    statusReviewedAt: '2026-11-16T20:00:00.000Z',
  },
  {
    id: 'houlihan-lokey-investment-banking-insight-day',
    name: 'Investment Banking Insight Day',
    organization: 'Houlihan Lokey',
    category: 'Discovery Program',
    classYears: ['Sophomore'],
    timing: 'Fall',
    status: 'watching',
    confidence: 'high',
    funding: 'Travel and accommodations provided for eligible attendees',
    location: 'New York, NY or Chicago, IL',
    url: 'https://hl.wd1.myworkdayjobs.com/Campus/job/New-York-NY-USA/XMLNAME-2026-Houlihan-Lokey-Investment-Banking-Insight-Day_R3628',
    previousUrl: '',
    openDate: 'The 2026 application window has closed; watch for the next Insight Day cycle',
    deadline: 'The next application deadline has not been posted',
    tags: ['Investment banking', 'Finance', 'Sophomores', 'Summer Analyst pipeline'],
    description:
      'Houlihan Lokey Investment Banking Insight Day gives sophomores training, networking, and direct exposure to the firm and its Investment Banking team. Select attendees may receive an accelerated interview process for the 2028 Summer Analyst Program.',
    eligibilitySummary:
      'Current undergraduate sophomores in the Class of 2029 with demonstrated finance interest, leadership experience, and availability for the selected in-person event.',
    experienceSummary:
      'The New York event is November 10, 2026 and the Chicago event is December 3, 2026. Applicants should choose one location; Houlihan Lokey says only the first application will be reviewed if multiple are submitted.',
    detailBasis:
      'Current official Houlihan Lokey Workday posting R3628, reviewed October 5, 2026.',
    why:
      'A concise sophomore insight program with a stated path to accelerated 2028 Summer Analyst interviews.',
    prep:
      'Choose one event location, submit a resume and original short essay, and be ready to explain finance interest and leadership experience.',
    sourceNote:
      'The October 19, 2026 deadline has passed. Preserve the prior-cycle format as context and monitor for a new official Workday posting.',
    lastChecked: '2026-11-16',
    statusReviewedAt: '2026-11-16T20:00:00.000Z',
  },
  {
    id: 'rothschild-sophomore-leadership-program',
    liveTimingEligible: true,
    name: 'Sophomore Leadership Program',
    organization: 'Rothschild & Co',
    category: 'Discovery Program',
    classYears: ['Sophomore'],
    timing: 'Winter',
    status: 'watching',
    confidence: 'high',
    funding: 'Not listed',
    location: 'New York, NY (virtual and in person)',
    url: 'https://rothschildandco.tal.net/vx/lang-en-GB/appcentre-1/candidate/postings/553',
    previousUrl: '',
    openDate: 'The January 2027 application window has closed; watch for the next cycle',
    deadline: 'The next application deadline has not been posted',
    tags: ['Investment banking', 'Financial services', 'Sophomores', 'Summer Analyst pipeline'],
    description:
      'Rothschild & Co Sophomore Leadership Program is a two-day finance immersion that combines a virtual session with in-person programming and networking in the New York office throughout January. Participants attend workshops, learn about Global Advisory, and meet Rothschild bankers.',
    eligibilitySummary:
      'Current undergraduate students with an anticipated graduation date no later than May 2029 and demonstrated academic excellence.',
    experienceSummary:
      'Every participant receives the opportunity to interview for a 2028 Summer Analyst position in Rothschild & Co offices in New York or Santa Monica.',
    detailBasis:
      'Current official Rothschild & Co candidate posting 553, reviewed October 5, 2026.',
    why:
      'The program pairs early advisory exposure with an explicit interview opportunity for the next Summer Analyst cycle.',
    prep:
      'Prepare a finance-interest story, academic examples, and questions about Global Advisory before applying through the official candidate page.',
    sourceNote:
      'The November 15, 2026 deadline has passed. Keep the official candidate page monitored for a future Sophomore Leadership Program posting.',
    lastChecked: '2026-11-16',
    statusReviewedAt: '2026-11-16T20:00:00.000Z',
  },
  {
    id: 'perella-weinberg-advisory-prep-program',
    liveTimingEligible: true,
    name: 'U.S. Advisory Prep Program',
    organization: 'Perella Weinberg Partners',
    category: 'Discovery Program',
    classYears: ['Sophomore'],
    timing: 'Fall',
    status: 'watching',
    confidence: 'high',
    funding: 'Not listed',
    location: 'Chicago, Los Angeles, New York, or San Francisco',
    url: 'https://pwpcareers.tal.net/vx/lang-en-GB/mobile-0/appcentre-1/brand-4/user-413790/xf-3692fcc9b38d/candidate/so/pm/1/pl/1/opp/1117-U-S-Advisory-Prep-Program/en-GB',
    previousUrl: '',
    openDate: 'The 2026 application window has closed; watch for the next Advisory Prep cycle',
    deadline: 'The next application deadline has not been posted',
    tags: ['Investment banking', 'Advisory', 'Sophomores', 'Interview preparation', 'Summer Analyst pipeline'],
    description:
      'Perella Weinberg Partners U.S. Advisory Prep Program combines a November 6 virtual skills workshop with an in-person Insight Day in November or December. Students practice pitching themselves and technical interviews, learn about the firm, and network with bankers.',
    eligibilitySummary:
      'Undergraduate students from all backgrounds graduating between December 2028 and June 2029.',
    experienceSummary:
      'Workshop participants are invited to interview for the 2028 Summer Analyst Program. Candidates who progress after that interview may attend one location-based Insight Day and receive fast-track superday consideration.',
    detailBasis:
      'Current official Perella Weinberg candidate posting 1117, reviewed October 5, 2026.',
    why:
      'It connects technical and interpersonal preparation to a concrete 2028 Summer Analyst interview pathway.',
    prep:
      'Choose a location preference, prepare a concise personal pitch, and review introductory investment-banking technical questions before the virtual workshop.',
    sourceNote:
      'The October 25, 2026 deadline has passed. Monitor the official candidate site for a future U.S. Advisory Prep Program cycle.',
    lastChecked: '2026-11-16',
    statusReviewedAt: '2026-11-16T20:00:00.000Z',
  },
  {
    id: 'bain-capital-investors-of-tomorrow',
    name: 'Investors of Tomorrow',
    organization: 'Bain Capital',
    category: 'Discovery Program',
    classYears: ['Sophomore'],
    timing: 'Fall',
    status: 'watching',
    confidence: 'high',
    funding: 'Domestic travel and accommodations covered for selected in-person participants',
    location: 'Boston, MA and virtual',
    url: 'https://baincapital.wd1.myworkdayjobs.com/en-US/External_Public/job/Bain-Capital-Investors-of-Tomorrow---November-December-2026_REQ_108406',
    previousUrl: '',
    openDate: 'The November and December 2026 events have ended',
    deadline: 'Next application deadline unconfirmed',
    tags: ['Investing', 'Private equity', 'Finance', 'Sophomores', 'Virtual option'],
    description:
      'Bain Capital Investors of Tomorrow introduces sophomores to investing through a small in-person program at the Boston office on November 19 and a broader virtual panel on December 2. Investment professionals across the Bain Capital platform share their work, backgrounds, and approach.',
    eligibilitySummary:
      'Current undergraduate sophomores. Applicants must complete both the Workday registration and the required Predictive Index behavioral and cognitive assessments for in-person consideration.',
    experienceSummary:
      'Selected in-person participants receive a half-day of programming and dinner in Boston with sponsored domestic travel and accommodations. The 2026 cycle also offered a virtual panel on December 2.',
    detailBasis:
      'Historical Bain Capital Workday posting REQ_108406, reviewed October 5, 2026.',
    why:
      'A direct early look at investing roles with both a selective in-person experience and an accessible virtual component.',
    prep:
      'Complete both application steps, reserve uninterrupted time for the timed cognitive assessment, and review the linked practice test first.',
    sourceNote:
      'The in-person application closed October 25, 2026. The separate virtual panel has ended. Watch for a new posting.',
    lastChecked: '2026-11-16',
    statusReviewedAt: '2026-11-16T20:00:00.000Z',
  },
  {
    id: 'stifel-emerging-leaders',
    name: 'Emerging Leaders',
    organization: 'Stifel',
    category: 'Discovery Program',
    classYears: ['All class years'],
    timing: 'Fall',
    status: 'watching',
    confidence: 'medium',
    funding: 'Free webinar',
    location: 'Virtual',
    url: 'https://stifel.zoom.us/webinar/register/WN_oQfCtXbuRFyk6q6OMmBCEQ#/registration',
    previousUrl: '',
    openDate: 'The October 16, 2026 webinar has ended; watch for a future Emerging Leaders event',
    deadline: 'The next event date and registration deadline have not been posted',
    tags: ['Finance', 'Investment banking', 'Capital markets', 'Equity research', 'Webinar'],
    description:
      'Stifel Emerging Leaders is a virtual information session for students exploring finance opportunities across Investment Banking, Fixed Income Capital Markets, Public Finance, and Equity Research.',
    eligibilitySummary:
      'The official registration page asks for school and graduation date but does not state a specific class-year requirement.',
    experienceSummary:
      'A live webinar about Stifel, internships, and several finance business areas. The official source does not describe an interview or internship-conversion pathway.',
    detailBasis:
      'Current official Stifel Zoom registration page, reviewed October 5, 2026; the social post supplied the lead but not the verified eligibility.',
    why:
      'A low-barrier way to learn about several finance paths, useful as discovery context but lighter than the selective in-person programs in this set.',
    prep:
      'Register before the event, choose the finance area you most want to understand, and submit a specific question about internship recruiting.',
    sourceNote:
      'The October 16, 2026 webinar has ended. Keep the Stifel-hosted source in monitoring for a new event and do not infer a feeder-program outcome.',
    lastChecked: '2026-11-16',
    statusReviewedAt: '2026-11-16T20:00:00.000Z',
  },
  {
    id: 'weiss-underclassmen-fellowship',
    name: 'Underclassmen Fellowship',
    organization: 'Weiss Asset Management',
    category: 'Fellowship',
    classYears: ['Freshman', 'Sophomore'],
    timing: 'Winter',
    status: 'watching',
    confidence: 'high',
    funding: 'Transportation and hotel covered',
    location: 'Boston, MA',
    url: 'https://job-boards.greenhouse.io/weissassetmanagement',
    previousUrl: 'https://job-boards.greenhouse.io/weissassetmanagement/jobs/8831639002',
    openDate: 'The January 2027 fellowship posting has closed; watch for the next underclassmen cycle',
    deadline: 'The next application deadline has not been posted',
    tags: ['Quant / Finance', 'Investment analysis', 'Freshmen', 'Sophomores', 'Python'],
    description:
      'Weiss Asset Management Underclassmen Fellowship is a two-day Boston program for freshmen and sophomores interested in finance. Fellows learn about financial markets, risk assessment, investment analysis, and the work of an investment analyst through sessions with analysts and senior leaders.',
    eligibilitySummary:
      'Current freshmen and sophomores in the Classes of 2029 and 2030. Applicants may choose a quantitative interview track emphasizing coding, statistics, and game theory or a fundamental track emphasizing research and analysis.',
    experienceSummary:
      'The January 7-8 program includes technical learning, mentorship, feedback, networking, and social programming. Transportation and hotel costs are covered, and high-performing fellows may be considered for future internships.',
    detailBasis:
      'The previous official posting confirms the program model, but it now redirects to the Weiss job board and is no longer an active application.',
    why:
      'A funded underclassmen program that exposes students to both quantitative and fundamental investing before internship recruiting.',
    prep:
      'Choose the interview track that best represents your strengths and prepare the requested transcript, test-score context, and examples of analytical achievement.',
    sourceNote:
      'The January 2027 application has closed and the direct posting now redirects to the Weiss job board. Monitor for a future underclassmen fellowship posting.',
    lastChecked: '2026-11-16',
    statusReviewedAt: '2026-11-16T20:00:00.000Z',
  },
  {
    id: 'five-rings-link-2027',
    name: 'LINK 2027: Software Development Intensive',
    organization: 'Five Rings',
    category: 'Discovery Program',
    discoveryScope: 'core',
    classYears: ['Sophomore'],
    audienceLabel: 'Current sophomores',
    timing: 'Summer',
    status: 'open',
    confidence: 'high',
    funding: '$2,000 stipend, travel, housing, breakfast and lunch',
    location: 'New York City, in person',
    programDuration: 'August 9–13, 2027',
    url: 'https://job-boards.greenhouse.io/fiveringsllc/jobs/5394515008',
    previousUrl: '',
    openDate: '',
    deadline: '',
    tags: ['Software Engineering', 'Quant / Finance', 'Trading systems', 'C++', 'Python', 'Sophomores'],
    description: 'Build trading systems with C++ and Python on Linux alongside Five Rings developers.',
    eligibilitySummary: 'Current sophomores interested in trading systems.',
    why: 'Build trading systems with C++ and Python on Linux alongside Five Rings developers.',
    prep: 'Check the official eligibility and participation requirements before applying.',
    sourceNote: 'Build trading systems with C++ and Python on Linux alongside Five Rings developers.',
    detailBasis: 'Official program and intake review, December 17, 2026.',
    editionReviewed: true,
    lastChecked: '2026-12-17',
    statusReviewedAt: '2026-12-18T03:25:00.000Z',
  },
  {
    id: 'five-rings-qt-connect-2027-us',
    name: 'QT Connect 2027 — US',
    organization: 'Five Rings',
    category: 'Discovery Program',
    discoveryScope: 'core',
    classYears: [],
    audienceLabel: 'December 2028 or spring/summer 2029',
    timing: 'Spring',
    status: 'open',
    confidence: 'high',
    funding: 'Travel and housing covered',
    location: 'New York City, in person',
    programDuration: 'March 11–12 or April 1–2, 2027',
    url: 'https://job-boards.greenhouse.io/fiveringsllc/jobs/5473043008',
    previousUrl: '',
    openDate: '',
    deadline: 'January 4, 2027',
    tags: ['Quantitative trading', 'STEM'],
    description: 'Practice market making and meet quantitative traders over two days.',
    eligibilitySummary: 'December 2028 or spring/summer 2029 graduates intending a STEM major with an interest in trading.',
    why: 'Practice market making and meet quantitative traders over two days.',
    prep: 'Check the official eligibility and participation requirements before applying.',
    sourceNote: 'Practice market making and meet quantitative traders over two days.',
    detailBasis: 'Official program and intake review, December 17, 2026.',
    editionReviewed: true,
    lastChecked: '2026-12-17',
    statusReviewedAt: '2026-12-18T03:25:00.000Z',
    requiresConfirmation: true,
  },
  {
    id: 'pwc-engineer-your-career',
    liveTimingEligible: true,
    name: 'Engineer Your Career',
    organization: 'PwC',
    category: 'Discovery Program',
    classYears: ['Sophomore'],
    timing: 'To Be Announced',
    status: 'watching',
    confidence: 'high',
    funding: 'Travel and accommodations paid by PwC',
    location: 'United States; 2027 event location not announced',
    url: 'https://jobs-us.pwc.com/us/en/engineer-your-career',
    previousUrl: '',
    openDate: '2027 program dates and application timing are not posted yet',
    deadline: 'No 2027 application deadline is posted',
    tags: ['Software Engineering', 'AI', 'Data Science', 'Human-Computer Interaction', 'Technology consulting', 'Sophomores'],
    description:
      'PwC Engineer Your Career is a three-day, in-person technology experience for sophomores. Students explore how PwC applies AI and emerging technology to client problems through interactive sessions, hands-on activities, and conversations with technologists and firm leaders.',
    eligibilitySummary:
      'Sophomores in a four-year bachelor\'s program, or juniors in a five-year program, pursuing fields such as computer science, data science, computer engineering, AI, HCI, software engineering, analytics, information systems, mathematics, or statistics. Students must also apply to a 2028 AI Engineering/Data Scientist or Software Engineering internship.',
    experienceSummary:
      'The program brings together students from across the country for three days of technical exploration, career context, and networking. PwC pays participant travel and accommodations; 2027 dates and logistics will be announced later.',
    detailBasis:
      'Current official PwC program page, reviewed October 26, 2026.',
    why:
      'A national sophomore discovery program focused specifically on software, data, AI, HCI, and other technology pathways rather than a general corporate insight event.',
    prep:
      'Watch for the 2027 technical internship requisitions, confirm work-authorization requirements for the selected role, and prepare examples of technical curiosity, teamwork, and problem solving.',
    sourceNote:
      'The official page confirms the three-day format, sophomore eligibility, qualifying technical majors, paid travel and accommodations, and the linked 2028 internship requirement. It does not yet provide 2027 program dates or an application deadline.',
    lastChecked: '2026-10-26',
    statusReviewedAt: '2026-10-26T12:58:56.584Z',
  },
  {
    id: 'pg-standout-emerging-leaders',
    name: 'Standout Emerging Leaders',
    organization: 'Procter & Gamble',
    category: 'Discovery Program',
    classYears: ['Sophomore'],
    timing: 'Summer',
    status: 'expectedSoon',
    confidence: 'medium',
    funding: 'All-expenses-paid three-day program',
    location: 'Cincinnati, OH',
    url: 'https://www.pgcareers.com/us/en/Standout-Emerging-Leaders',
    previousUrl: 'https://www.pgcareers.com/us/en/standout',
    openDate: 'Applications are scheduled to open in January 2027',
    deadline: 'The 2027 application deadline is not announced',
    tags: ['Information Technology', 'AI', 'Design', 'Research and Development', 'Engineering', 'Sophomores'],
    description:
      'P&G Standout Emerging Leaders is a selective three-day discovery and recruiting program with technical and commercial tracks. Technology-focused students can explore IT, digital products, data, automation, AI, research and development, engineering, or design while completing business challenges and meeting P&G leaders and hiring managers.',
    eligibilitySummary:
      'The current landing page describes an early-career national cohort but does not yet publish the complete 2027 requisition criteria. Prior official P&G track pages position Standout for sophomores; confirm the graduation window when applications open.',
    experienceSummary:
      'Selected students attend an all-expenses-paid program at P&G headquarters during the first week of August. The experience ends with a final interview, and high-potential participants may receive an internship offer for the following summer.',
    detailBasis:
      'Current official P&G Standout landing page, reviewed October 26, 2026; class-year eligibility remains subject to the January 2027 requisition.',
    why:
      'A major national discovery program with technical and design pathways plus a direct internship interview outcome.',
    prep:
      'Choose the technical or commercial track that fits your goals, prepare examples of leadership and collaborative problem solving, and recheck the official requisition for exact 2027 eligibility before applying.',
    sourceNote:
      'The official page confirms January 2027 applications, the August three-day experience, covered expenses, technical and commercial functions, a final interview, and possible internship offers. Keep alerts in review until the 2027 requisition confirms class-year eligibility and a deadline.',
    lastChecked: '2026-10-26',
    statusReviewedAt: '2026-10-26T12:58:56.584Z',
  },
  {
    id: 'cme-software-engineering-fellowship-2027',
    name: 'Software Engineering Fellowship',
    organization: 'CME Group',
    category: 'Fellowship',
    classYears: ['Sophomore', 'Junior'],
    timing: 'Summer',
    status: 'watching',
    confidence: 'medium',
    funding: 'Paid full-time fellowship',
    location: 'Chicago, IL',
    url: 'https://cmegroup.wd1.myworkdayjobs.com/en-US/cme_careers/job/Software-Engineering-Fellowship---Summer-2027_34824',
    previousUrl: '',
    openDate: 'Summer 2027 application availability unconfirmed',
    deadline: 'No current application deadline confirmed',
    tags: ['Software Engineering', 'FinTech', 'Mentorship', 'Sophomores', 'Juniors', 'First internship'],
    description:
      'CME Group’s Software Engineering Fellowship is a paid, full-time program that combines hands-on engineering work with technical learning, career development, and mentorship. Fellows explore software-design fundamentals, work alongside professional mentors, attend technical talks, and learn how engineering teams build technology for global financial markets.',
    eligibilitySummary:
      'Undergraduate students at any level may apply, but the program specifically targets rising sophomores and juniors in the Classes of 2028 and 2029 who may not have held a prior software engineering internship.',
    experienceSummary:
      'A 10-12 week, full-time summer fellowship in Chicago with engineering work, mentorship, technical enrichment, interview preparation, and a cohort of early-career students.',
    detailBasis:
      'CME Group Workday listing for Summer 2027, reviewed November 2, 2026.',
    why:
      'A strong underclassman pathway for students seeking their first substantive software engineering experience rather than another general internship listing.',
    prep:
      'Prepare a current resume and examples from coursework, projects, or technical clubs that demonstrate programming fundamentals, curiosity, and readiness to learn with a mentor.',
    sourceNote:
      'The Summer 2027 listing could not be read reliably. Check the Chicago posting for current availability.',
    lastChecked: '2026-11-02',
    statusReviewedAt: '2026-11-02T13:58:25.312Z',
  },
  {
    id: 'standard-chartered-spring-insight-2027-us',
    liveTimingEligible: true,
    name: 'Spring Insight Programme',
    organization: 'Standard Chartered',
    category: 'Discovery Program',
    classYears: ['Sophomore'],
    timing: 'Winter',
    status: 'watching',
    confidence: 'high',
    funding: 'Unpaid workshop; travel and accommodations reimbursed for students outside New York',
    location: 'New York, NY',
    url: 'https://jobs.standardchartered.com/job/Spring-Insight-Programme-2027-US/63952-en_GB',
    previousUrl: '',
    openDate: 'The 2027 U.S. application window has closed; watch for the next cycle',
    deadline: 'The next application deadline has not been posted',
    tags: ['Quant / Finance', 'Investment Banking', 'Markets', 'Transaction Banking', 'Sophomores', 'All majors'],
    description:
      'Standard Chartered’s Spring Insight Programme is a three-day introduction to Corporate and Investment Banking. Students explore Markets, Global Banking, Coverage Banking, and Transaction Banking through business simulations, workshops, job shadowing, conversations with employees, and career coaching.',
    eligibilitySummary:
      'Current sophomores from any degree discipline may apply. No prior banking or financial-services experience is required, and Standard Chartered encourages students from groups underrepresented in banking.',
    experienceSummary:
      'An in-person program at Standard Chartered’s New York headquarters from February 1-3, 2027. Strong performers receive fast-track consideration for the 2028 Summer Internship Programme, and travel and accommodations are reimbursed for students outside the immediate New York area.',
    detailBasis:
      'Current official Standard Chartered requisition 63952, reviewed November 2, 2026.',
    why:
      'A nationally accessible sophomore discovery program that lets students explore major finance pathways before they need prior banking experience.',
    prep:
      'Prepare examples of analytical thinking, teamwork, curiosity about markets, and interest in international banking while ApplyFirst watches for the next cycle.',
    sourceNote:
      'The November 15, 2026 deadline has passed. Preserve the all-major sophomore eligibility and program model as prior-cycle context while monitoring for the next U.S. requisition.',
    lastChecked: '2026-11-16',
    statusReviewedAt: '2026-11-16T20:00:00.000Z',
  },
].map(program => program.requiresConfirmation
  ? { ...program, deliveryEnabled: !program.closedEdition && Boolean(confirmationKey(program.id)) }
  : program);

export const monitoringOnlySources = [
  {
    status: 'watching',
    confidence: 'medium',
    detailBasis: 'BMO student event directory',
    deliveryEnabled: false,
    requiresConfirmation: false,
    discoveryScope: 'reference',
    classYears: [],
    timing: 'Spring',
    openDate: '',
    previousUrl: '',
    category: 'Community / Prep Program',
    deadline: '',
    tags: ['Event feed', 'Recruiting'],
    id: 'bmo-student-events-feed',
    name: 'Student recruiting information sessions',
    organization: 'BMO',
    url: 'https://jobs.bmo.com/ca/en/student-events',
    location: 'Canada, virtual events',
    programDuration: 'Varies by event',
    audienceLabel: 'Students',
    eligibilitySummary: 'Check each registration, campus and region separately.',
    funding: 'Unconfirmed',
    description: 'Monitor recruiting sessions for leads to structured student programs.',
    sourceNote: 'Information sessions only. No single application window or program admission.',
    actionLabel: 'View events',
    editionReviewed: true,
    lastChecked: '2026-12-28',
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
    why: 'Monitor recruiting sessions for leads to structured student programs.',
    prep: 'Check eligibility and availability for this edition before applying.',
    monitorUrl: 'https://jobs.bmo.com/ca/en/student-events',
  },
  // Preserve the program ID for historical decisions and saved records.
  {
    id: 'code2040-fellows-program',
    name: 'Code2040 Fellows Program',
    organization: 'Code2040',
    category: 'Fellowship',
    classYears: [],
    timing: 'Ended',
    status: 'closed',
    confidence: 'high',
    url: 'https://www.code2040.org/',
    previousUrl: 'https://programs.code2040.org/pages/fellows',
    tags: ['Archived'],
    openDate: '',
    deadline: '',
    sourceNote: 'Code2040 announced its final program and the end of operations.',
    lastChecked: '2026-12-25',
    monitoringEnabled: false,
    deliveryEnabled: false,
    retired: true,
  },
  {
    id: 'grok-campus-lead-spring-2027',
    name: 'Grok Campus Lead — Spring 2027',
    organization: 'SpaceX Super Intelligence',
    category: 'Community / Prep Program',
    classYears: [],
    timing: 'Spring',
    status: 'open',
    confidence: 'high',
    url: 'https://grok.com/campus-leads',
    applicationUrl: 'https://anysphere.typeform.com/campus-spring27',
    openDate: 'December 14, 2026',
    deadline: 'January 5, 2027 at midnight PST (boundary unclear)',
    location: 'Campus activities and San Francisco kickoff January 29–31',
    programDuration: 'Starts February 1, 2027',
    weeklyCommitment: 'Five hours per week',
    eligibilitySummary: 'Student community leaders and builders. Check campus-specific eligibility.',
    funding: 'Kickoff travel, event support and eligible hackathon travel reimbursement',
    tags: ['Campus ambassador', 'Grok'],
    description: 'Run campus workshops and events promoting Grok.',
    why: 'Campus ambassador research only.',
    prep: 'Apply before January 5 to avoid the midnight ambiguity.',
    sourceNote: 'The linked Typeform starts a Spring 2027 application. The promotional ambassador role is outside the student catalog.',
    editionReviewed: true,
    lastChecked: '2026-12-17',
    statusReviewedAt: '2026-12-18T03:25:00.000Z',
    deliveryEnabled: false,
  },
  {
    id: 'deutsche-bank-fic-nyc-2028',
    name: 'Fixed Income & Currencies Internship — NYC 2028',
    organization: 'Deutsche Bank',
    category: 'Internship',
    discoveryScope: 'reference',
    classYears: [],
    audienceLabel: 'December 2028–July 2029 graduates',
    timing: 'To Be Announced',
    status: 'closed',
    confidence: 'high',
    funding: '$110,000 annualized, no incentive compensation',
    location: 'New York City',
    programDuration: '10 weeks in 2028',
    url: 'https://db.recsolu.com/jobs/peMNnhnvhIBj-AzUqy2KPQ?locale=en',
    previousUrl: '',
    openDate: '',
    deadline: 'December 28, 2026 at 9 AM EST',
    tags: ['Finance', 'Trading', 'FIC'],
    description: 'Ten weeks of training and desk rotations. The 2028 New York application deadline has passed.',
    eligibilitySummary: 'Finish all degree requirements December 1, 2028–July 31, 2029. GPA 3.5+, at most 12 months of relevant full-time experience, responsible AI use, July 2029 availability and US work authorization without present or future sponsorship.',
    why: 'Training followed by nine weeks of desk rotations.',
    prep: 'Wait for an official replacement or an explicit extension.',
    sourceNote: 'NYC 2028 requisition peMNnhnvhIBj-AzUqy2KPQ expired December 28 at 9 AM EST. The login screen does not extend the deadline.',
    detailBasis: 'Deadline passed. New intake requires separate verification.',
    applicationUrl: 'https://db.recsolu.com/external/requisitions/peMNnhnvhIBj-AzUqy2KPQ/apply?locale=en',
    editionReviewed: true,
    lastChecked: '2026-12-28',
    statusReviewedAt: '2026-12-29T01:06:00.000Z',
    deliveryEnabled: false,
    actionLabel: 'View official source',
    closedEdition: true,
    requiresConfirmation: false,
  },
  {
    id: 'notion-full-stack-summer-2027',
    name: 'Software Engineering Intern, Full Stack — Summer 2027',
    organization: 'Notion',
    category: 'Internship',
    discoveryScope: 'reference',
    classYears: [],
    audienceLabel: 'Graduating before summer 2028',
    timing: 'Summer',
    status: 'open',
    confidence: 'high',
    funding: 'San Francisco rate unconfirmed',
    location: 'San Francisco office, in person',
    programDuration: 'May 24–August 13 or June 14–September 3, 2027',
    url: 'https://jobs.ashbyhq.com/notion/43ffba97-b64a-4c6a-ac13-c803253c9413',
    previousUrl: '',
    openDate: '',
    deadline: '',
    tags: ['Internship'],
    description: 'Build full-stack product features at Notion. The pay figures in the listing refer to New York.',
    eligibilitySummary: 'Pursuing a related bachelor’s or master’s degree in CS, engineering or similar. Graduate before summer 2028. Previous internship experience requested.',
    why: 'Build full-stack product features at Notion. The pay figures in the listing refer to New York.',
    prep: 'Check the official eligibility and participation requirements before applying.',
    sourceNote: 'Build full-stack product features at Notion. The pay figures in the listing refer to New York.',
    detailBasis: 'Official program and intake review, December 17, 2026.',
    applicationUrl: 'https://jobs.ashbyhq.com/notion/43ffba97-b64a-4c6a-ac13-c803253c9413/application',
    editionReviewed: true,
    lastChecked: '2026-12-17',
    statusReviewedAt: '2026-12-18T03:25:00.000Z',
    deliveryEnabled: false,
  },
  {
    id: 'capital-one-students-grads-event-feed',
    name: 'Students & Grads Event Feed',
    organization: 'Capital One',
    category: 'Discovery Program',
    classYears: ['Freshman', 'Sophomore', 'All class years'],
    timing: 'Rolling',
    status: 'verifyManually',
    confidence: 'needsReview',
    funding: 'Varies by event',
    location: 'Virtual and U.S. office events',
    url: 'https://capitalone.eightfold.ai/events/open?domain=capitalone.com',
    previousUrl: 'https://www.capitalonecareers.com/get-ahead-with-early-career-programs-for-students',
    openDate: 'New Students & Grads events are posted throughout the recruiting cycle',
    deadline: 'Each registration page has its own timing',
    tags: ['Internal event feed', 'Virtual events', 'Office visits', 'Students & Grads'],
    description:
      'Internal monitoring source for Capital One’s school-agnostic student summits, program overviews, recruiting workshops, and selective office events.',
    eligibilitySummary:
      'Maintainer review must confirm that an event is current, school-agnostic or nationally accessible, and relevant to an ApplyFirst role track.',
    experienceSummary:
      'Not a public opportunity. Relevant event pages are reviewed and either attached to an existing Capital One program, added as a substantive new program, or dismissed.',
    detailBasis:
      'Official Capital One Students & Grads event calendar and early-programs page.',
    why:
      'Captures short-lived official registrations without creating a permanent public card for every webinar.',
    prep:
      'Review event date, audience, location, travel support, and recruiting value before taking action.',
    sourceNote:
      'Monitoring-only event feed. Never deliver directly to students and never treat expired, campus-only, or generic employer-promotion sessions as programs.',
    lastChecked: '2026-11-17',
    statusReviewedAt: '2026-11-17T00:00:00.000Z',
    deliveryEnabled: false,
  },
  {
    id: 'microsoft-university-event-feed',
    name: 'University Virtual Event Feed',
    organization: 'Microsoft',
    category: 'Discovery Program',
    classYears: ['Freshman', 'Sophomore', 'All class years'],
    timing: 'Rolling',
    status: 'verifyManually',
    confidence: 'needsReview',
    funding: 'Free virtual events',
    location: 'Virtual',
    url: 'https://careers.microsoft.com/v2/global/en/virtualevents',
    previousUrl: 'https://careers.microsoft.com/v2/global/en/universityinternship',
    openDate: 'Microsoft updates university recruiting events throughout the year',
    deadline: 'Each event has its own registration timing',
    tags: ['Internal event feed', 'Virtual events', 'Software Engineering', 'Product Management', 'Design'],
    description:
      'Internal monitoring source for current Microsoft university webinars, program sessions, and recruiting workshops relevant to early-college students.',
    eligibilitySummary:
      'Maintainer review must confirm a current live session, U.S.-relevant access, and an ApplyFirst-aligned student audience.',
    experienceSummary:
      'Not a public opportunity. Recorded webinars and generic career content are excluded from alerts.',
    detailBasis:
      'Official Microsoft University Virtual Events page.',
    why:
      'Provides timely discovery around Explore, early-in-profession roles, and application preparation without cluttering the library.',
    prep:
      'Confirm the event is upcoming and live rather than an archived recording before surfacing it.',
    sourceNote:
      'Monitoring-only event feed. Keep all discoveries in maintainer review and attach useful sessions to their real Microsoft program when possible.',
    lastChecked: '2026-11-17',
    statusReviewedAt: '2026-11-17T00:00:00.000Z',
    deliveryEnabled: false,
  },
  {
    id: 'goldman-sachs-student-event-feed',
    name: 'Student Event Feed',
    organization: 'Goldman Sachs',
    category: 'Discovery Program',
    classYears: ['Freshman', 'Sophomore', 'All class years'],
    timing: 'Rolling',
    status: 'verifyManually',
    confidence: 'needsReview',
    funding: 'Varies by event',
    location: 'Virtual and U.S. offices',
    url: 'https://recruiting360.avature.net/candidates',
    previousUrl: 'https://www.goldmansachs.com/careers/students/prepare/',
    openDate: 'Goldman Sachs posts virtual and in-person student events throughout the recruiting cycle',
    deadline: 'Each event has its own registration timing',
    tags: ['Internal event feed', 'Virtual events', 'Engineering', 'Quant / Finance', 'Insight events'],
    description:
      'Internal monitoring source for school-agnostic Goldman Sachs information sessions, skill-building workshops, insight events, panels, and networking programs.',
    eligibilitySummary:
      'Maintainer review must confirm that an event is current, U.S.-relevant, broadly accessible, and useful to an ApplyFirst audience.',
    experienceSummary:
      'Not a public opportunity. Substantive selective programs remain separate records; ordinary recruiting events are digest-only when useful.',
    detailBasis:
      'Official Goldman Sachs Students and Prepare pages link to My GS Events for current registrations.',
    why:
      'Finds short-lived student events and potential new insight series while preserving the library’s narrower program focus.',
    prep:
      'Confirm current registration, audience, business track, and whether the event is more than generic company promotion.',
    sourceNote:
      'Monitoring-only event feed. Discoveries cannot enter student delivery without a separate verified public-program record.',
    lastChecked: '2026-11-17',
    statusReviewedAt: '2026-11-17T00:00:00.000Z',
    deliveryEnabled: false,
  },
];

export const stats = [
  { label: 'Programs', value: String(opportunities.length) },
  { label: 'Recommended', value: String(opportunities.filter((item) => getMonitorSignal(item).priority === 'high').length) },
  { label: 'Confirmed', value: String(opportunities.filter((item) => getVerificationState(item) === 'verified').length) },
  { label: 'Needs review', value: String(opportunities.filter((item) => getMonitorSignal(item).alertReadiness === 'verify').length) },
];

export const monitoringStats = [
  {
    label: 'Monitoring ready',
    value: String(opportunities.filter((item) => getMonitoringReadiness(item).alertable).length),
  },
  {
    label: 'Needs setup',
    value: String(opportunities.filter((item) => getMonitoringReadiness(item).status === 'Needs Setup').length),
  },
  {
    label: 'Needs verification',
    value: String(opportunities.filter((item) => getMonitoringReadiness(item).status === 'Needs Confirmation').length),
  },
];

export const verificationQueue = opportunities
  .filter((item) => !getMonitoringReadiness(item).alertable)
  .map((item) => ({
    opportunity: item,
    priority: getVerificationPriority(item),
    readiness: getMonitoringReadiness(item),
  }))
  .sort((a, b) => b.priority.score - a.priority.score || a.opportunity.name.localeCompare(b.opportunity.name));
