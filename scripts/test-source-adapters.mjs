import assert from 'node:assert/strict';
import {
  buildStructuredSourceRequest,
  buildUnpublishedPostingText,
  detectOfficialSourceType,
  extractFramerSearchIndexUrl,
  extractStructuredJobPostingText,
  formatFramerSearchIndexPayload,
  formatStructuredSourcePayload,
} from '../workers/source-adapters.js';
import { classifySourceText } from '../workers/applyfirst-watch-worker.js';

const sharedSeo = 'Submit your application from January 12, 2027 – March 1, 2027. Apply now. ' +
  'SEO Tech Developer First-Year Academy is a separate program. Apply today. ' +
  'Applications are open from December 14, 2026 - February 7, 2027.';
const checkIntake = (program_id, text, date = '2026-12-19', url = '') =>
  classifySourceText(text, { program_id, url }, new Date(date + 'T12:00Z'));
const coreWindow = checkIntake('seo-tech-developer-core', sharedSeo);
assert.equal(coreWindow.suggestedStatus, 'expectedSoon');
assert.equal(coreWindow.detectedSignal, 'January 12, 2027');
assert.equal(checkIntake('seo-tech-developer-core', sharedSeo, '2027-01-12').reviewDecision, 'Manual Review');
assert.equal(checkIntake('seo-tech-developer-core', sharedSeo, '2027-03-02').result, 'Deadline passed');
const academyWindow = checkIntake('seo-tech-developer-first-year-academy', sharedSeo);
assert.equal(academyWindow.suggestedStatus, 'open');
assert.equal(academyWindow.detectedSignal, 'February 7, 2027');
assert.equal(checkIntake('seo-tech-developer-first-year-academy', sharedSeo, '2027-02-08').result, 'Deadline passed');
assert.equal(checkIntake('microsoft-explore-watch', 'Apply now for an apprenticeship.', '2026-12-19',
  'https://careers.microsoft.com/v2/global/en/exploremicrosoft').suggestedStatus, 'watching');
assert.equal(checkIntake('develop-for-good-student-projects',
  'Apply now. Summer 2027 batch timeline Mar 27, 2027 Student volunteer application deadline').suggestedStatus, 'watching');
assert.equal(checkIntake('acm-w-research-conference-scholarships',
  'Upcoming deadline: Conferences April 1, 2027 through May 31, 2027. Applications must be submitted by February 15, 2027.').detectedSignal,
  'February 15, 2027');

const decemberCheck = new Date('2026-12-18T17:00:00Z');
assert.equal(checkIntake('microsoft-explore-watch', 'Senior Software Engineer. Apply now.',
  '2026-12-20', 'https://careers.microsoft.com/v2/global/en/job/123').result, 'Exact posting needed');
assert.equal(checkIntake('perplexity-ai-expert-advisor-fellows',
  'Recruiting is open now. Applications are closed.').result, 'Registration closed');
assert.equal(checkIntake('perplexity-ai-expert-advisor-fellows', 'Apply now').reviewDecision, 'Manual Review');
assert.equal(checkIntake('codepath-applied-ai-engineering', 'Apply now for Spring 2027').reviewDecision, 'Monitor Only');
assert.equal(checkIntake('develop-for-good-student-projects', 'This form is currently unavailable!').suggestedStatus, 'watching');
assert.equal(checkIntake('develop-for-good-student-projects', 'Applications are now open').reviewDecision, 'Manual Review');
const sparSource = { program_id: 'spar-ai-safety-spring-2027' };
const sparText = 'Spring 2027 fellow applications are open! Apply now. Apply by January 13. Sign up for updates.';
assert.equal(classifySourceText(sparText, sparSource, decemberCheck).suggestedStatus, 'open');
assert.equal(classifySourceText(sparText, sparSource, new Date('2027-01-15T12:00:00Z')).result, 'Deadline passed');
assert.equal(classifySourceText('Sign up for updates.', sparSource, decemberCheck).result, 'Interest form only');
assert.equal(classifySourceText(
  'Winter 2027 applications are open. Priority deadline: Jan 10. Rolling if space remains. Demo March 5. Apply now.',
  { program_id: '3percentclub-ai-architect-winter-2027' }, decemberCheck,
).suggestedStatus, 'open');

assert.equal(
  detectOfficialSourceType('https://job-boards.greenhouse.io/virtu/jobs/8445018002'),
  'greenhouse_posting',
);
assert.equal(detectOfficialSourceType('https://jobs.lever.co/palantir'), 'lever_board');
assert.equal(
  detectOfficialSourceType('https://jobs.ashbyhq.com/kleinerperkinsfellows/abc'),
  'ashby_posting',
);
assert.equal(detectOfficialSourceType('https://example.com/program'), 'official_program_page');

const framerHtml = '<meta name="framer-search-index" content="https://framerusercontent.com/search-index.json">';
assert.equal(
  extractFramerSearchIndexUrl(framerHtml),
  'https://framerusercontent.com/search-index.json',
);
const framerText = formatFramerSearchIndexPayload(
  {
    '/': {
      title: 'Thrive Capital Summer Fellowship 2027',
      h2: ['Eligibility', 'Timeline'],
      p: [
        'Today, we are excited to open the Summer 2027 Thrive Fellowship application.',
        'Current college student with US work authorization.',
        'Application Deadline',
        'December 11, 2026',
      ],
    },
  },
  'https://fellows.thrivecap.com/',
);
assert.match(framerText, /December 11, 2026/);
const framerAnalysis = classifySourceText(
  framerText,
  { program_id: 'thrive-capital-summer-fellowship', program_name: 'Thrive Capital Summer Fellowship' },
  new Date('2026-11-09T12:00:00Z'),
);
assert.deepEqual(
  [framerAnalysis.suggestedStatus, framerAnalysis.reviewDecision, framerAnalysis.detectedSignal],
  ['open', 'Alert Candidate', 'December 11, 2026'],
  'Framer search-index text should expose a current opening and deadline before large HTML truncates them',
);

const greenhouseRequest = buildStructuredSourceRequest({
  url: 'https://job-boards.greenhouse.io/virtu/jobs/8445018002',
});
assert.deepEqual(greenhouseRequest, {
  adapter: 'greenhouse',
  endpoint: 'https://boards-api.greenhouse.io/v1/boards/virtu/jobs/8445018002',
  isDirectPosting: true,
  postingId: '8445018002',
});

const greenhouseText = formatStructuredSourcePayload(
  greenhouseRequest,
  {
    id: 8445018002,
    title: "2027 Women's Winternship - New York",
    location: { name: 'New York, NY' },
    first_published: '2026-09-01T12:00:00Z',
    updated_at: '2026-10-01T12:00:00Z',
    content: '<p>Open to sophomore students. Apply by October 30, 2026.</p>',
  },
  { program_name: "Women's Winternship" },
);
assert.match(greenhouseText, /Applications are open/);
assert.match(greenhouseText, /October 30, 2026/);
assert.deepEqual(
  [
    classifySourceText(
      greenhouseText,
      { program_id: 'virtu-womens-winternship-watch', program_name: "Women's Winternship" },
      new Date('2026-10-17T12:00:00Z'),
    ).suggestedStatus,
    classifySourceText(
      greenhouseText,
      { program_id: 'virtu-womens-winternship-watch', program_name: "Women's Winternship" },
      new Date('2026-10-17T12:00:00Z'),
    ).reviewDecision,
  ],
  ['open', 'Alert Candidate'],
);

const leverRequest = buildStructuredSourceRequest({
  url: 'https://jobs.lever.co/palantir/0ccbe620-a3ef-41d1-a5c4-68e56b3c91d0',
});
assert.equal(leverRequest.adapter, 'lever');
assert.equal(leverRequest.isDirectPosting, true);
assert.match(leverRequest.endpoint, /api\.lever\.co\/v0\/postings\/palantir/);

const leverText = formatStructuredSourcePayload(
  leverRequest,
  {
    id: '0ccbe620-a3ef-41d1-a5c4-68e56b3c91d0',
    text: 'American Tech Fellowship',
    categories: { location: 'Remote', commitment: 'Full-time' },
    descriptionPlain: 'A technical fellowship for builders with two years of experience.',
  },
  { program_name: 'American Tech Fellowship' },
);
assert.match(leverText, /Applications are open/);
assert.match(leverText, /Remote/);

const ashbyRequest = buildStructuredSourceRequest({
  url: 'https://jobs.ashbyhq.com/kleinerperkinsfellows/ae095fcc-c38e-4c41-814d-b562f05fa776',
});
assert.equal(ashbyRequest.adapter, 'ashby');
assert.equal(ashbyRequest.isDirectPosting, true);
assert.equal(
  ashbyRequest.endpoint,
  'https://api.ashbyhq.com/posting-api/job-board/kleinerperkinsfellows?includeCompensation=true',
);

const ashbyText = formatStructuredSourcePayload(
  ashbyRequest,
  {
    jobs: [{
      title: '2027 Kleiner Perkins Engineering Fellow',
      location: 'San Francisco Bay Area',
      workplaceType: 'OnSite',
      employmentType: 'Intern',
      publishedAt: '2026-10-01T12:00:00Z',
      jobUrl: 'https://jobs.ashbyhq.com/kleinerperkinsfellows/ae095fcc-c38e-4c41-814d-b562f05fa776',
      descriptionPlain: 'Applications are now open until 11:59pm PT on January 31. Students join a portfolio company for the summer.',
    }],
  },
  { program_name: 'Kleiner Perkins Fellows' },
);
assert.match(ashbyText, /Applications are open/);
assert.match(ashbyText, /San Francisco Bay Area/);
assert.doesNotMatch(ashbyText, /Application deadline January 31, 2027/);
const ashbyAnalysis = classifySourceText(
  ashbyText,
  { program_id: 'kleiner-perkins-fellows', program_name: 'Kleiner Perkins Fellows' },
  new Date('2026-10-17T12:00:00Z'),
);
assert.deepEqual(
  [ashbyAnalysis.suggestedStatus, ashbyAnalysis.reviewDecision],
  ['open', 'Alert Candidate'],
);

const currentJsonLd = `<script type="application/ld+json">${JSON.stringify({
  '@context': 'https://schema.org',
  '@type': 'JobPosting',
  title: 'Engineering Fellow',
  datePosted: '2026-10-01',
  validThrough: '2027-01-31T23:59:00-08:00',
  description: '<p>Students build with a portfolio company.</p>',
  hiringOrganization: { '@type': 'Organization', name: 'Kleiner Perkins' },
})}</script>`;
const currentJsonLdText = extractStructuredJobPostingText(currentJsonLd, new Date('2026-10-17T12:00:00Z'));
assert.doesNotMatch(currentJsonLdText, /Applications are open|Application deadline/);
assert.match(currentJsonLdText, /Kleiner Perkins/);
assert.doesNotMatch(currentJsonLdText, /January 31, 2027/);

const currentJsonLdAnalysis = classifySourceText(
  currentJsonLdText,
  { program_id: 'kleiner-perkins-fellows', program_name: 'Kleiner Perkins Fellows' },
  new Date('2026-10-17T12:00:00Z'),
);
assert.ok(!['Alert Candidate','Deadline Candidate'].includes(currentJsonLdAnalysis.reviewDecision));
assert.equal(currentJsonLdAnalysis.detectedSignal, '');

const expiredJsonLdText = extractStructuredJobPostingText(currentJsonLd, new Date('2027-02-01T12:00:00Z'));
assert.match(expiredJsonLdText, /Structured listing expired/);
assert.doesNotMatch(expiredJsonLdText, /Applications are open/);
const expiredJsonLdAnalysis = classifySourceText(
  expiredJsonLdText,
  { program_id: 'kleiner-perkins-fellows', program_name: 'Kleiner Perkins Fellows' },
  new Date('2027-02-01T12:00:00Z'),
);
assert.deepEqual(
  [expiredJsonLdAnalysis.suggestedStatus, expiredJsonLdAnalysis.reviewDecision],
  ['watching', 'Monitor Only'],
);

assert.equal(
  extractStructuredJobPostingText(
    currentJsonLd,
    new Date('2026-10-17T12:00:00Z'),
    { program_name: 'Unrelated Discovery Program' },
  ),
  '',
  'a broad career page must not let an unrelated structured posting open a program',
);

const unpublishedText = buildUnpublishedPostingText({ program_name: 'Sample Fellowship' });
assert.match(unpublishedText, /Applications are closed/);
const unpublishedAnalysis = classifySourceText(
  unpublishedText,
  { program_id: 'sample-fellowship', program_name: 'Sample Fellowship' },
  new Date('2026-10-17T12:00:00Z'),
);
assert.deepEqual(
  [unpublishedAnalysis.suggestedStatus, unpublishedAnalysis.reviewDecision],
  ['watching', 'Monitor Only'],
  'an unpublished direct posting must not imply that a new cycle is opening soon',
);

console.log('Structured source adapter checks passed.');
