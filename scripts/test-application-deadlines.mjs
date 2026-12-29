import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applicationDateFromText, usableDeadline, pastApplicationDate } from '../src/application-deadlines.js';
import { createSourceAnalysis } from '../src/monitoring.js';
import { opportunities, monitoringOnlySources } from '../src/opportunities.js';
import { classifySourceText, getCuratedTemporalExpiry } from '../workers/applyfirst-watch-worker.js';
import { extractStructuredJobPostingText } from '../workers/source-adapters.js';
import { buildDeliveryCopyState, getDeadlineReminderStage, getDeadlineDaysRemaining } from '../workers/proactive-delivery.js';

const now = new Date('2026-12-25T12:00:00Z');
const options = {now, sendTiming:'openAndDeadline'};
const item = {
  programId:'example', verified:true, confidence:'high', status:'open', curatedStatus:'open',
  statusEvidenceType:'source_check', statusEvidenceAt:now, statusReviewDecision:'Alert Candidate',
  curatedStatusReviewedAt:now,
};
function job(description, validThrough = '2027-12-25') {
  const posting = {'@type':'JobPosting', title:'Student discovery', description, datePosted:'2026-12-25', validThrough};
  return extractStructuredJobPostingText('<script type="application/ld+json">'+JSON.stringify(posting)+'</script>',now);
}
const classify = text => classifySourceText(text,{program_id:'example'},now);

test('listing lifetime never supplies an opening, cutoff or closure', () => {
  for (const expiry of ['2026-12-28','2027-12-25','invalid','']) {
    const result = classify(job('Eligible students can learn about the program.',expiry));
    assert.equal(result.detectedSignal,'');
    assert.ok(!['Alert Candidate','Deadline Candidate'].includes(result.reviewDecision));
  }
  const expired = classify(job('Apply now. Students must apply by December 28, 2026.','2026-11-15'));
  assert.equal(expired.result,'Listing expired');
  assert.equal(expired.reviewDecision,'Monitor Only');
  assert.equal(expired.detectedSignal,'');
});

test('independent application evidence survives a different listing expiry', () => {
  const result = classify(job('Applications are open. Students must apply by December 29, 2026.'));
  assert.equal(result.suggestedStatus,'open');
  assert.equal(result.detectedSignal,'December 29, 2026');
  assert.equal(classify(job('Apply now. Application deadline December 1, 2026.')).result,'Deadline passed');
  assert.equal(classify(job('Applications are open for students.')).detectedSignal,'');
});

test('Worker and Admin agree on application dates and ignore unrelated milestones', () => {
  for (const [text, expected = ''] of [
    ['Students apply by December 30, 2026. Listing expires December 26, 2026.', 'December 30, 2026'],
    ['Applications open December 26, 2026 and close January 9, 2027.', 'January 9, 2027'],
    ['Applications must be submitted by 2027-01-03.', 'January 3, 2027'],
    ['Deadline: January 4, 2027. Interview date December 31, 2026.', 'January 4, 2027'],
    ['Priority deadline December 28, 2026. Final deadline January 15, 2027.', 'January 15, 2027'],
    ['Registration closes on Friday, January 1, 2027.', 'January 1, 2027'],
    ['Application deadline February 29, 2027.'],
    ['Listing closes December 28, 2026. Apply now.'],
    ['Job posting deadline December 29, 2026.'],
    ['Application deadline not posted. Program begins January 1, 2027.'],
    ['Applications are open. Deadline TBD. Event date December 29, 2026.'],
    ['Applications are open until January 31.'],
    ['Application deadline April 1, 2027. Application deadline May 1, 2027.'],
    ['Teacher recommendations due January 2, 2027.'],
    ['Priority application deadline December 28, 2026.'],
    ['Listing valid through December 29, 2026.'],
    ['Posted December 12, 2026. Program starts January 7, 2027.'],
  ]) {
    assert.equal(applicationDateFromText(text),expected,text);
    assert.equal(createSourceAnalysis({id:'example',deadline:''},text).deadline,expected,text);
    assert.equal(classify(text).detectedSignal,expected,text);
  }
});

test('old catalog and candidate listing dates cannot trigger deadline emails', () => {
  for (const [programId,deadline] of [
    ['sig-quant-trading-strategy-discovery-2027','August 3, 2027'],
    ['sig-trading-system-engineer-discovery-2027','September 9, 2027'],
    ['sig-growth-equity-discovery-2027','August 13, 2027'],
    ['sig-capital-markets-discovery-2027','August 6, 2027'],
    ['example','Listing expires December 27, 2026'],
    ['example','December 27, 2026, end of build window'],
    ['example','Rolling applications. Batch starts December 27, 2026'],
    ['example','No application deadline is listed. Event December 27, 2026'],
  ]) {
    assert.equal(usableDeadline(deadline,programId),'');
    const at = programId === 'example' ? now : new Date(Date.parse(deadline+' UTC') - 86400000);
    const opts = {...options,now:at};
    const old = {...item,programId,deadline,curatedDeadline:deadline,curatedStatusReviewedAt:at,statusEvidenceAt:at};
    for (const row of [old,{...old,status:'deadline',detectedSignal:deadline,statusReviewDecision:'Deadline Candidate'}]) {
      assert.equal(buildDeliveryCopyState(row,opts).deadlineVerified,false);
      assert.equal(getDeadlineReminderStage(row,opts),'');
      assert.equal(getDeadlineDaysRemaining(row,opts),Infinity);
    }
    if (programId !== 'example') {
      assert.equal(getCuratedTemporalExpiry({program_id:programId,curated_status:'open',curated_deadline:deadline},new Date('2028-01-01')),null);
    }
  }
});

test('the reminder window uses the exact date verified for the message', () => {
  const row = {...item,status:'deadline',statusReviewDecision:'Deadline Candidate',
    detectedSignal:'December 28, 2026',deadline:'February 12, 2027'};
  assert.equal(buildDeliveryCopyState(row,options).timingValue,row.detectedSignal);
  assert.equal(getDeadlineReminderStage(row,options),'deadline_soon');
  assert.equal(getDeadlineReminderStage({...row,deadline:row.detectedSignal,detectedSignal:row.deadline},options),'');
});

test('catalog avoids inferred dates and keeps independently verified deadlines', () => {
  const all = [...opportunities,...monitoringOnlySources];
  for (const o of all) {
    if (o.id.startsWith('sig-')) {
      assert.equal(usableDeadline(o.deadline,o.id),'');
      assert.doesNotMatch(JSON.stringify(o),/(August (3|6|13)|September 9), 2027/);
    }
    if (['bain-capital-investors-of-tomorrow','clickhouse-goodwork-hackathon-2027','recurse-center'].includes(o.id)) {
      assert.equal(usableDeadline(o.deadline,o.id),'');
    }
    if (o.id === 'bank-of-america-student-leaders') assert.equal(usableDeadline(o.deadline,o.id),'February 15, 2027 at 11:59 PM ET');
  }
});

assert.equal(pastApplicationDate({deadline:'December 1, 2026'},Date.parse('2026-12-02T12:01Z')),true);
assert.equal(pastApplicationDate({deadline:'December 1, 2026'},Date.parse('2026-12-02T01:00Z')),false);
assert.equal(pastApplicationDate({deadline:'Listing expires December 1, 2026'}),false);
