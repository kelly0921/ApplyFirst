import assert from 'node:assert/strict';
import { opportunities, getVerificationState, monitoringOnlySources } from '../src/opportunities.js';
import {
  getOpportunityDiscoveryScope,
  isCoreOpportunity,
} from '../src/opportunity-scope.js';

const expectedCoreCommunityPrograms = new Set([
  'codepath-career-ready-courses',
  'basta-code2career',
  'mlt-career-prep',
  'mlt-ascend-career-accelerator-2027',
  'seo-tech-developer-core',
  'seo-tech-developer-first-year-academy',
  'jane-street-amp-watch',
  'codepath-futureforce-tech-launchpad',
]);

for (const opportunity of opportunities) {
  assert.ok(
    ['core', 'reference', 'review'].includes(getOpportunityDiscoveryScope(opportunity)),
    `${opportunity.id} must have a reversible discovery scope`,
  );
}

for (const programId of expectedCoreCommunityPrograms) {
  const opportunity = opportunities.find((item) => item.id === programId);
  assert.ok(opportunity, `${programId} must remain in the library`);
  assert.equal(isCoreOpportunity(opportunity), true, `${programId} should remain in the core experience`);
}

for (const programId of [
  'forage-virtual-experience',
  'rewriting-the-code-community',
  'colorstack-membership',
  'google-scholarships-watch',
  'ghc-scholarship-watch',
]) {
  const opportunity = opportunities.find((item) => item.id === programId);
  assert.ok(opportunity, `${programId} must remain available as a reference record`);
  assert.equal(
    getOpportunityDiscoveryScope(opportunity),
    'reference',
    `${programId} should not dominate the core discovery experience`,
  );
}

const coreCount = opportunities.filter(isCoreOpportunity).length;
const inventory = [...opportunities, ...monitoringOnlySources];
const reviewedIds = [
  '3percentclub-ai-architect-winter-2027',
  'spar-ai-safety-spring-2027',
  'clickhouse-goodwork-hackathon-2027',
  'madrona-maternal-family-ai-challenge-2027',
  'openai-foundation-fellowship-2027',
];
const [architect, spar, goodWork, challenge, foundation] = reviewedIds.map((id) => {
  const record = opportunities.find((item) => item.id === id);
  assert.ok(record, id);
  assert.equal(inventory.filter((item) => item.id === id || item.url === record.url ||
    item.applicationUrl === record.applicationUrl).length, 1, id);
  assert.equal(record.category, 'Applied AI Experience');
  assert.equal(record.deliveryEnabled, id !== 'clickhouse-goodwork-hackathon-2027');
  return record;
});
assert.equal(architect.deadline, 'January 10, 2027 at 11:59 PM ET');
assert.doesNotMatch(JSON.stringify(architect), /rolling|space remains|January 25/i);
assert.match(architect.aboutHighlights[0], /January 27.*January 28.*February 2/);
assert.ok(isCoreOpportunity(spar));
assert.match(spar.deadline, /AoE/);
assert.equal(goodWork.timing, 'Rolling');
assert.equal(goodWork.status, 'verifyManually');
assert.equal(getVerificationState(goodWork), 'needsReview');
assert.match(goodWork.programDuration, /February 5/);
assert.doesNotMatch(goodWork.deadline, /February 5/);
assert.equal(challenge.deadline, 'January 8, 2027');
assert.equal(isCoreOpportunity(foundation), false);
assert.deepEqual(foundation.classYears, []);
assert.match(foundation.eligibilitySummary, /at least two years/i);
const openWorks = opportunities.find((item) => item.id === 'openai-openworks');
assert.ok(openWorks);
assert.notEqual(openWorks.applicationUrl, foundation.applicationUrl);
assert.ok(coreCount > 0 && coreCount < opportunities.length);

console.log(`${coreCount} core programs and ${opportunities.length - coreCount} reference records classified.`);
