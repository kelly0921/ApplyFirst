import { pastApplicationDate } from './application-deadlines.js';

// Only feature programs with reviewed copy. Keep one example per organization.
const features = {
  'seo-tech-developer-core': {
    benefit: 'Practice technical interviews with a mentor.',
    highlight: 'Free training with a stipend.',
    audience: 'US citizens in sophomore year with coding experience',
  },
  'akuna-trading-sneak-peek-2027-may': {
    benefit: 'Try options trading at an unpaid Chicago workshop.',
    highlight: 'Travel and housing covered.',
    audience: 'Dec 2027 to Jul 2028 grads in eligible fields',
  },
  'claude-corps-2027': {
    benefit: 'Build AI tools for a mission-driven team and train staff to use them.',
    highlight: 'Paid, yearlong fellowship.',
    audience: 'Early career, 18+, authorized to work in the US without sponsorship',
  },
  'apple-swift-student-challenge-2027': {
    benefit: 'Design an interactive app playground in Swift.',
    highlight: 'Build a project you can show.',
    audience: 'Students meeting Apple’s enrollment and developer rules',
  },
  'loreal-usa-fellowship-2027': {
    benefit: 'Explore marketing, operations and technology at L’Oréal.',
    highlight: 'Monthly virtual sessions.',
    audience: 'Eligible US undergrads graduating Dec 2028 to Jun 2029',
  },
  'microsoft-explore-watch': {
    benefit: 'Work with a small team to build software at Microsoft.',
    highlight: '12 weeks of hands-on experience.',
    audience: 'First or second year, with introductory CS and calculus',
  },
};

const signals = { open: 'open', deadline: 'deadlineSoon', opening_soon: 'expectedSoon' };
const maxAge = 72 * 60 * 60 * 1000;

export function featuredPrograms(records, feed = {}, now = Date.now()) {
  const byId = new Map(records.map(p => [p.id, p]));
  const picks = [];
  for (const [id, copy] of Object.entries(features)) {
    const program = byId.get(id);
    const live = feed[id];
    if (!program?.url || program.status === 'closed' || live?.status === 'closed' ||
        program.pastDeadline || pastApplicationDate(program, now)) continue;
    const checked = Date.parse(live?.lastCheckedAt);
    const current = checked <= now && now - checked <= maxAge &&
      live.confidence === 'high' && signals[live.status] === program.status &&
      program.confidence === 'high' && !program.hasLocalVerificationEdit &&
      (!program.statusReviewedAt || checked >= Date.parse(program.statusReviewedAt));
    picks.push({ ...program, ...copy, displayStatus: current ? program.status : null });
  }
  return picks.sort((a, b) => Number(!!b.displayStatus) - Number(!!a.displayStatus)).slice(0, 3);
}
