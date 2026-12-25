-- One compact record per evaluated subscription per run. No message bodies or addresses.
create table if not exists notification_decisions (
  id integer primary key,
  run_id text not null,
  watch_request_id text references watch_requests(id) on delete cascade,
  trigger text not null,
  outcome text not null,
  details text not null check(json_valid(details)),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index if not exists idx_notification_decisions_time on notification_decisions(created_at desc);
create index if not exists idx_notification_decisions_request on notification_decisions(watch_request_id);

-- Immediate Watch emails are also written to the legacy channel ledger.
-- Only collapse linked records, never an entire recipient's history for a program.
create view if not exists alert_deliveries_standalone as
select d.* from alert_deliveries d
where not exists (
  select 1 from proactive_delivery_items i join proactive_delivery_batches b on b.id=i.batch_id
  where i.alert_candidate_id=d.alert_candidate_id and b.watch_request_id=d.watch_request_id
    and b.channel=d.channel and b.dedupe_key like 'immediate:%'
);

create view if not exists notification_delivery_history as
select b.id, b.watch_request_id as requestId, b.entry_source as route,
  b.delivery_format as format, b.channel, b.status,
  coalesce(b.sent_at,b.attempted_at,b.created_at) as createdAt,
  (select group_concat(program_id, ', ') from
    (select program_id from proactive_delivery_items where batch_id=b.id order by position)) as programs
from proactive_delivery_batches b
union all
select d.id,d.watch_request_id,'direct_watch','immediate',d.channel,d.status,
  coalesce(d.sent_at,d.created_at),a.program_id
from alert_deliveries_standalone d join alert_candidates a on a.id=d.alert_candidate_id;
