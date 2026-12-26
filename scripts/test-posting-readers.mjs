import assert from 'node:assert/strict';
import test from 'node:test';
import { opportunities } from '../src/opportunities.js';
import { postingReader, readPosting } from '../workers/source-adapters.js';
import { classifySourceText } from '../workers/applyfirst-watch-worker.js';

const now = new Date('2026-12-25T12:00Z');
function source(id) {
  const item = opportunities.find(row => row.id === id);
  assert.equal(item.status, 'watching');
  return { ...item, program_id:id, program_name:item.name };
}
const jsonLd = job => '<script type="application/ld+json">' +
  JSON.stringify({ '@type':'JobPosting', ...job }) + '</script>';

for (const [key, id, title, city] of [
  ['first-year-quant',11571,'Discovery Event: High School + First Year College Students (Virtual)','Bala Cynwyd'],
  ['growth-equity',11191,'Discovery Program: Growth Equity (On-site)','Bala Cynwyd'],
  ['capital-markets',11259,'Discovery Program: Capital Markets (On-site)','New York'],
  ['quant-trading-strategy',11148,'Discovery Program: Quantitative Trading and Quantitative Strategy Development (On-site)','New York'],
  ['trading-system-engineer',11491,'Discovery Program: Trading System Engineer (On-site)','Bala Cynwyd'],
]) {
  test('SIG '+id+' isolates the right discovery track and ignores unrelated links', () => {
    const item = source('sig-'+key+'-discovery-2027');
    const reader = postingReader({...item, failure_count:3});
    assert.equal(new URL(reader.endpoint).pathname, '/jobs/'+id);
    assert.equal(postingReader({...item, failure_count:4}).endpoint,item.url);
    const job = { title, jobLocation:{address:{addressLocality:city}}, url:item.url,
      description:'2027 discovery program for students.', validThrough:'2027-08-01' };
    const evidence = readPosting(reader,jsonLd(job)+'Apply now. Deadline February 1, 2027.',item.url,now);
    assert.doesNotMatch(evidence.text,/apply now|deadline|August 1/i);
    assert.equal(evidence.listingExpiration,'2027-08-01T00:00:00.000Z');
    assert.throws(()=>readPosting(reader,jsonLd(job),'https://careers.sig.com/jobs/123'));
    assert.throws(()=>readPosting(reader,jsonLd({...job,title:'Discovery Program: Operations'})));
    assert.throws(()=>readPosting(reader,jsonLd(job)+jsonLd(job)));
    if (id !== 11571) assert.throws(()=>readPosting(reader,jsonLd({...job,jobLocation:{address:{addressLocality:'Dublin'}}})));
    const expired = readPosting(reader,jsonLd({...job,validThrough:'2026-09-01',description:'Apply now.'}),item.url,now);
    assert.equal(classifySourceText(expired.text,item,now).result,'Listing expired');
  });
}

test('virtual SIG event requires the matching intake even when only HTML is available', () => {
  const reader = postingReader(source('sig-first-year-quant-discovery-2027'));
  const page = '<title>Discovery Event: High School + First Year College Students (Virtual) in Bala Cynwyd</title>' +
    '<section itemprop="description">May 2027 session. Applications are closed.</section>Apply now for a different job.';
  assert.doesNotMatch(readPosting(reader,page).text,/Apply now/);
  assert.throws(()=>readPosting(reader,page.replace('May 2027','December 2026')));
  assert.throws(()=>readPosting(reader,page.replace('Bala Cynwyd','Dublin')));
});

test('Workday requires Chicago requisition 34824 and keeps listing dates out of application evidence', () => {
  const item = source('cme-software-engineering-fellowship-2027');
  const html = postingReader(item);
  const reader = postingReader({...item,last_http_status:200,last_error_message:'Empty page'});
  const job = { title:'Software Engineering Fellowship - Summer 2027', jobReqId:'34824',
    location:'Chicago - 20 S. Wacker', jobDescription:'<p>Applications are closed.</p>',
    externalUrl:item.url,endDate:'2027-01-30' };
  const read = changes => readPosting(reader,JSON.stringify({jobPostingInfo:{...job,...changes}}),reader.endpoint,now);
  assert.match(read({}).text,/Applications are closed/);
  assert.doesNotMatch(read({}).text,/2027-01-30/);
  assert.equal(classifySourceText(read({endDate:'2026-12-01',jobDescription:'Apply now'}).text,item,now).result,'Listing expired');
  assert.equal(postingReader({...item,last_http_status:200,last_error_message:'Official source returned an access challenge.'}).kind,'cme');
  for (const changes of [{posted:false},{jobReqId:'34825'},{location:'London'},{title:'Software Engineering Internship'},
    {jobDescription:''},{externalUrl:item.url+'2'},{externalUrl:item.url.replace('cmegroup','other')}]) assert.throws(()=>read(changes));
  assert.throws(()=>readPosting(reader,'<html></html>'));
  const body = jsonLd({title:job.title,description:job.jobDescription,jobLocation:{address:{addressLocality:job.location}}});
  assert.match(readPosting(html,body).text,/Applications are closed/);
});

test('Palantir overview and Bloomberg event never replace a verified live application', () => {
  const item = source('palantir-american-tech-fellowship');
  const reader = postingReader(item);
  assert.equal(item.deliveryEnabled,false);
  const analyze = url => classifySourceText(readPosting(reader,'American Tech Fellowship Apply now '+url).text,item,now);
  assert.equal(analyze(item.previousUrl).reviewDecision,'Monitor Only');
  assert.equal(analyze('https://jobs.lever.co/palantir/12345678-1234-1234-1234-123456789012').reviewDecision,'Manual Review');
  assert.throws(()=>readPosting(reader,'Careers. Apply now.'));
  const bloomberg = source('bloomberg-nextgen-leadership-summit');
  assert.equal(bloomberg.deliveryEnabled,false);
  assert.match(bloomberg.monitorUrl,/jobId=21511/);
});
