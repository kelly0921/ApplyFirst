import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync } from 'node:fs';
import { opportunities, monitoringOnlySources } from '../src/opportunities.js';
import { getPublicOpportunityStatusUpdate as update } from '../src/public-opportunity-status.js';
import { intakeAcceptsAlerts } from '../src/confirmed-watch.js';
import { classifySourceText } from '../workers/applyfirst-watch-worker.js';

const inventory = [...opportunities, ...monitoringOnlySources];
const find = id => inventory.find(item => item.id === id);
const positive = { status: 'open', confidence: 'high', lastCheckedAt: '2027-01-01T01:00Z' };
const now = Date.parse('2026-12-29T05:00Z');

test('reviewed routes stay distinct without duplicating locations or tracks', () => {
  assert.equal(new Set(inventory.map(p => p.id)).size, inventory.length);
  const routes = new Set();
  for (const p of inventory.filter(p => p.lastChecked === '2026-12-28')) {
    const key = new URL(p.applicationUrl || p.url);
    const path = key.hostname + key.pathname.replace(/\/$/, '');
    assert.ok(!routes.has(path), p.id);
    routes.add(path);
  }
  assert.equal(inventory.filter(p => p.id.startsWith('citadel-discover-')).length, 5);
  const imc = find('imc-launchpad-us');
  assert.deepEqual(imc.applicationRoutes.map(r => r.url.split('/').at(-2)), ['5040483101','5039502101']);
  assert.equal(imc.intake, 'rolling');
  assert.equal(imc.deadline, '');
  assert.match(find('hrt-explore-hrt-us').description, /Singapore.*London.*Mumbai.*New York/);
  assert.match(find('mlh-software-engineering-fellowship').eligibilitySummary, /hackathon or Global Hack Week/);
  assert.match(find('prism-ai-safety-2027-jan').priorityDeadline, /December 30/);
  assert.match(find('prism-ai-safety-2027-jan').deadline, /January 8/);
});

test('regional expiry, hold and short manual verification do not cross editions', () => {
  const london = find('jane-street-fttp-2027-ldn');
  const after = Date.parse('2027-01-04T00:00Z');
  assert.equal(update(london, positive, 'loaded', after).status, 'closed');
  assert.equal(update(find('jane-street-fttp-watch'), positive, 'loaded', after).status, 'open');
  assert.equal(update(find('citadel-womens-datathon-2027'), positive, 'loaded', now), null);
  const prism = find('prism-ai-safety-2027-jan');
  assert.equal(update(prism, null, 'loaded', now), null);
  assert.equal(update(prism, null, 'loaded', after).status, 'verifyManually');
  assert.equal(update(prism, null, 'unavailable', now).status, 'verifyManually');
  assert.equal(update(prism, positive, 'loaded', Date.parse(prism.closesAt)).status, 'closed');
  assert.equal(intakeAcceptsAlerts('3percentclub-ai-architect-winter-2027', '2027-01-11T05:00Z'), false);
});

test('D1 reconciliation is repeatable and stale CTAs cannot restore expired applications', t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  for (const file of readdirSync('cloudflare/d1').filter(f => f.endsWith('.sql')).sort()) {
    db.exec(readFileSync('cloudflare/d1/' + file, 'utf8'));
  }
  const sql = execFileSync(process.execPath, ['scripts/export-d1-watch-seed.mjs'], {encoding:'utf8',maxBuffer:8_000_000});
  db.exec(sql);
  for (const id of ['headstart-fellowship-watch','deutsche-bank-fic-nyc-2028']) {
    db.prepare("insert into program_alert_states(program_id,status) values(?,'open')").run(id);
    assert.equal(update(find(id),positive,'loaded',now).status,'closed');
    assert.equal(classifySourceText('Applications are open. Apply now.', {program_id:id,curated_status:'closed'},new Date(now)).suggestedStatus,'closed');
  }
  db.exec(sql);
  db.exec(sql);
  assert.equal(db.prepare("select count(*) n from program_alert_states where status='closed'").get().n,2);
  assert.equal(db.prepare('select count(*) n from official_sources').get().n,inventory.length);
  for (const p of inventory.filter(p => p.reviewHold || p.closedEdition || p.deliveryEnabled === false)) {
    assert.ok(!db.prepare('select 1 from program_delivery_catalog where program_id=? and delivery_enabled=1').get(p.id),p.id);
  }
  assert.equal(db.prepare('select count(*) n from alert_candidates').get().n,0);
});
