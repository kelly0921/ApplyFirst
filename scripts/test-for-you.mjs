import test from 'node:test';
import assert from 'node:assert/strict';
import { forYouPrograms } from '../src/for-you.js';
import { opportunities, getOpportunityTracks } from '../src/opportunities.js';

const prefs = { classYear: 'Sophomore', roleTrack: 'Software Engineering' };
const item = { ...opportunities[0], discoveryScope:'core', classYears:['Sophomore'], tags:['software'], id:'sample' };
const matches = (overrides, focus = prefs) => forYouPrograms([{ ...item, ...overrides }], focus).length;

test('For you requires a focus and known audience, respects broad and specific years and priority', () => {
  assert.equal(matches({}, {}), 0);
  assert.equal(matches({}, { classYear:'Sophomore' }), 0);
  assert.equal(matches({}, { ...prefs, roleTrack:'Design' }), 0);
  assert.equal(matches({ classYears:['Freshman'] }), 0);
  assert.equal(matches({ classYears:['All class years'] }), 1);
  assert.equal(matches({}, { ...prefs, classYear:'All class years' }), 1);
  assert.equal(matches({ classYears:[] }, { ...prefs, classYear:'All class years' }), 0);
  assert.equal(matches({}, { ...prefs, priority:'foundation' }), 0);
  assert.equal(matches({ discoveryScope:'reference' }), 0);
});

test('Known mismatches are suppressed without using email delivery as browsing eligibility', () => {
  for (const relevance of ['not_eligible','not_a_fit']) {
    assert.deepEqual(forYouPrograms([item], prefs, {sample:{relevance}}), []);
  }
  assert.deepEqual(forYouPrograms([item], prefs, {}, ['sample']), []);
  assert.equal(matches({ requiresConfirmation:true, deliveryEnabled:false }), 1);
});

test('Interest matching distinguishes AI from incidental letters in company names', () => {
  const example = {name:'Bain Capital', tags:['finance']};
  assert(!getOpportunityTracks(example).includes('Software Engineering'));
  assert(getOpportunityTracks({...example, tags:['AI']}).includes('Software Engineering'));
});
