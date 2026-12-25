import { opportunities } from '../src/opportunities.js';
import { manualSourceReview } from '../src/source-review-notes.js';
import { classifySourceText } from '../workers/applyfirst-watch-worker.js';
import { admissionsSignal, admissionsText } from '../workers/admissions-source.js';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync, readdirSync} from 'node:fs';
import {recoverySchedule, sourceHttpError} from '../workers/source-recovery.js';

test('migration preserves previous successes, counts only consecutive failures and staggers overdue recovery', t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  for (const f of readdirSync('cloudflare/d1').filter(f=>f.endsWith('.sql') && f < '027').sort()) {
    db.exec(readFileSync('cloudflare/d1/'+f,'utf8'));
  }
  for (const [id,status] of [['a',429],['b',503],['c',403],['d',503]]) {
    db.prepare(`insert into official_sources(id,program_id,program_name,url,enabled,last_checked_at,last_error_message)
      values(?1,?1,?1,'https://example.invalid/'||?1,?2,datetime('now','-8 days'),?3)`)
      .run(id,id==='d'?0:1,'Official source returned HTTP '+status+'.');
    db.prepare("insert into source_schedule_profiles(official_source_id,program_id,next_check_at) values(?1,?1,'2099-01-01')").run(id);
  }
  for (const i of [1,2,3,4]) db.prepare(`insert into page_snapshots(id,official_source_id,fetched_at,error_message,content_hash)
    values(?1,'a','2026-01-0'||?1,?2,'abc')`).run(String(i),i===2?'':'fetch failed');
  db.exec("insert into source_checks(id,program_id,official_source_id,page_snapshot_id,result,suggested_status,suggested_confidence,review_decision) values('x','a','a','2','Open','open','high','Alert Candidate')");
  db.exec(readFileSync('cloudflare/d1/027_source_recovery.sql','utf8'));
  const rows = db.prepare('select * from official_sources join source_schedule_profiles on official_source_id=id order by id').all();
  assert.equal(rows[0].last_http_status,429);
  assert.equal(rows[0].failure_count,2);
  assert.equal(rows[0].status_before_failure,'open');
  assert.equal(Date.parse(rows[1].next_check_at)-Date.parse(rows[0].next_check_at),1800000);
  assert.equal(rows[2].next_check_at,'2099-01-01');
  assert.equal(rows[3].next_check_at,'2099-01-01');
});

test('retry dates override a shorter local delay and persistent errors reach a bounded cadence',()=>{
  const now=new Date();
  const date=new Date(+now+86400000).toUTCString();
  const err=sourceHttpError(new Response('',{status:503,headers:{'retry-after':date}}));
  assert.equal(recoverySchedule({},err.message,503,now.toISOString(),err.retryAfter).nextCheckAt,new Date(date).toISOString());
  assert.equal(recoverySchedule({failure_count:50},'timeout',null,now.toISOString()).hours,168);
  assert.equal(recoverySchedule({failure_count:50},'blocked',403,now.toISOString()).hours,336);
  assert.equal(recoverySchedule({has_watch:1},'timeout',null,now.toISOString()).hours,1);
});

test('manual observations belong only to the exact failing program and URL', () => {
  const items = opportunities.map(o => ({ programId:o.id, url:o.monitorUrl || o.url, lastErrorMessage:'Blocked' }));
  assert.equal(items.filter(manualSourceReview).length, 17);
  for (const item of items) {
    assert.equal(manualSourceReview({...item, lastErrorMessage:''}), null);
    assert.equal(manualSourceReview({...item, url:'https://example.invalid/other'}), null);
  }
});

test('shared pages and retired event links cannot trigger a different application', () => {
  for (const id of ['nvidia-ignite','hrt-inside-hrt','hrt-women-trading-technology',
    'citadel-conference-travel-grant','citadel-datathon-watch','bloomberg-nextgen-leadership-summit']) {
    const o = opportunities.find(o => o.id === id);
    const result = classifySourceText('Applications are now open. Apply now by January 11, 2027.',
      {program_id:id,program_name:o.name,url:o.monitorUrl || o.url},new Date('2026-12-25'));
    assert.equal(result.suggestedStatus,'watching',id);
    assert.equal(result.result,'Exact posting needed',id);
  }
});

test('admissions monitoring rejects mismatched articles, repeated sections and ambiguous dates', () => {
  const id = 'break-through-tech-ai-program';
  const o = opportunities.find(o => o.id === id);
  const source = {program_id:id, url:o.monitorUrl || o.url};
  const body = 'Break Through Tech AI Program (Summer/Fall 2027) Summer / Fall 2027 AI Program ' +
    'application is now open. Applications are due by March 1, 2027. Apply now.';
  const article = {id:54057675102235,locale:'en-us',html_url:source.url,draft:false,body};
  const read = fields => admissionsText(source,{article:{...article,...fields}},s=>s);
  for (const change of [{id:1},{locale:'fr'},{html_url:'https://example.invalid/'},{body:body+body},{body:''}]) {
    assert.throws(()=>read(change));
  }
  assert.equal(admissionsSignal(id,read({}),'2027-03-03'),'expired');
  for (const changed of [body+' Applications closed.',body+' Applications are due by February 4, 2027.',body.replace('March 1','May 2'),body.replace('Apply now','')]) {
    assert.equal(admissionsSignal(id,changed,'2026-12-25'),'review');
  }
});
