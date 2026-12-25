-- Admin observations are independent of fetch history, public state and delivery.
create table manual_source_events (
  id integer primary key,
  source_id text not null,
  program_id text not null,
  url text not null,
  checked_at text,
  http_status integer,
  action text not null check(action in ('verify','revoke','invalidate')),
  outcome text check(outcome in ('open','upcoming','closed','watching')),
  actor text not null,
  evidence text not null,
  created_at text not null,
  expires_at text,
  cutoff_at text,
  check ((action='verify' and outcome is not null and expires_at > created_at and expires_at is not null)
      or (action!='verify' and outcome is null and expires_at is null))
);
create index manual_source_history on manual_source_events(source_id,id desc);

-- A later failure on the same URL must never revive a superseded review.
create trigger end_manual_verification after update of url, enabled, program_id, last_error_message, last_http_status on official_sources
when old.url is not new.url or old.program_id is not new.program_id or new.enabled=0
  or coalesce(new.last_error_message,'')='' or new.last_http_status in (404,410)
begin
  insert into manual_source_events
    (source_id,program_id,url,checked_at,http_status,action,actor,evidence,created_at)
  select old.id, old.program_id, old.url, new.last_checked_at, new.last_http_status, 'invalidate','system',
    case when old.url is not new.url or old.program_id is not new.program_id then 'Source replaced'
         when new.enabled=0 then 'Source disabled'
         when new.last_http_status in (404,410) then 'Page missing'
         else 'Automated check recovered' end,
    strftime('%Y-%m-%dT%H:%M:%fZ','now')
  from manual_source_events
  where id=(select max(id) from manual_source_events where source_id=old.id)
    and action='verify' and url=old.url and program_id=old.program_id;
end;

create trigger manual_source_no_edit before update on manual_source_events
begin select raise(abort,'Manual review history is append-only'); end;
create trigger manual_source_no_delete before delete on manual_source_events
begin select raise(abort,'Manual review history is append-only'); end;
