-- One shared allowance per provider for scheduled searches, research and previews.
create table if not exists discovery_limits (
  provider text primary key,
  day_key text not null,
  day_count integer not null,
  month_count integer not null,
  paused_until text,
  reason text,
  lease text,
  lease_until text,
  last_success text
);

-- Keep existing usage and honor an already exhausted allowance on rollout.
-- Older Applied AI searches had no run records, so historical usage is a lower bound.
insert or ignore into discovery_limits(provider,day_key,day_count,month_count,paused_until,reason,last_success)
select provider,date('now'),
  sum(case when date(created_at)=date('now') then searched_queries else 0 end),
  sum(searched_queries),
  case when max(case when raw_summary_json like '%HTTP 402%' then created_at end)
    > coalesce(max(case when status='completed' then created_at end),'')
    then strftime('%Y-%m-%dT00:00:00.000Z','now','start of month','+1 month') end,
  null,max(case when status='completed' then created_at end)
from discovery_search_runs where created_at>=date('now','start of month') group by provider;
update discovery_limits set reason='provider_quota' where paused_until is not null and reason is null;

-- Keep the original fragment for diagnosis without letting a truncated row
-- break JSON queries across a date range. Lost results are unknown, not zero.
update discovery_search_runs
set raw_summary_json=json_object('legacyTruncated',1,'legacyFragment',raw_summary_json)
where raw_summary_json is not null and json_valid(raw_summary_json)=0;
