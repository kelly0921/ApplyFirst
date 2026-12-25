-- Persist the failure streak separately from application and delivery status.
alter table official_sources add column failure_count integer not null default 0;
alter table official_sources add column retry_not_before text;
alter table official_sources add column status_before_failure text;

update official_sources as o set
  failure_count=max(1,(
    select count(*) from page_snapshots p where p.official_source_id=o.id
      and length(p.error_message)>0 and p.fetched_at>coalesce((
        select max(s.fetched_at) from page_snapshots s where s.official_source_id=o.id
          and coalesce(s.error_message,'')=''
      ),'')
  )),
  last_http_status=case when last_error_message glob '*HTTP [1-5][0-9][0-9]*'
    then cast(substr(last_error_message,instr(last_error_message,'HTTP ')+5,3) as integer)
    else last_http_status end,
  status_before_failure=(
    select case when c.review_decision='Alert Candidate' and c.suggested_status='open'
      then case when c.suggested_confidence='high' then 'open' else 'open_review' end end
    from page_snapshots s join source_checks c on c.page_snapshot_id=s.id
    where s.official_source_id=o.id and coalesce(s.error_message,'')=''
    order by s.fetched_at desc limit 1
  )
where length(last_error_message)>0;

-- Bring old transient failures back into rotation gradually, one per cron slot.
-- Never postpone an earlier scheduled check or force disabled pages.
with pending as (
  select id,row_number() over (order by exists(
    select 1 from beta_program_watches w where w.program_id=o.program_id and w.is_watching=1
  ) desc, last_checked_at,id) as slot
  from official_sources o where enabled=1 and failure_count>0
    and (last_http_status in (408,429) or last_http_status>=500 or last_error_message like '%timed out%')
    and julianday(last_checked_at)<=julianday('now','-1 day')
)
update source_schedule_profiles set next_check_at=min(next_check_at,(
  select strftime('%Y-%m-%dT%H:%M:%fZ','now','+'||(slot*30)||' minutes') from pending where id=official_source_id
))
where official_source_id in (select id from pending) and next_check_at is not null;

-- A reviewed replacement starts with a clean fetch history for scheduling.
create trigger reset_source_recovery after update of url on official_sources
when old.url is not new.url
begin
  update official_sources set failure_count=0,retry_not_before=null,status_before_failure=null,
    last_checked_at=null,last_http_status=null,last_error_message=null,last_content_hash=null where id=new.id;
  update source_schedule_profiles set next_check_at=null where official_source_id=new.id and old.failure_count>0;
end;
