-- Run each SELECT separately against Watch D1. Aggregate results only.
-- Current student state versus historical activity and the rolling 30 day window.
with students as (
  select id, created_at, coalesce(json_array_length(state_json, '$.savedIds'), 0) saves
  from beta_access_workspaces where coalesce(tester_segment, 'unknown') != 'other'
), activity as (
  select workspace_id, event_name, coalesce(nullif(occurred_at,''),created_at) t
  from beta_product_events
), flags as (
  select workspace_id, max(event_name='alerts_enabled') ever_enabled,
    max(event_name='session_started') ever_started,
    max(event_name='program_saved') ever_saved,
    max(event_name='watch_started') ever_watched,
    max(event_name='alerts_enabled' and julianday(t)>=julianday('now')-30) enabled30,
    count(distinct case when julianday(t)>=julianday('now')-30 then date(t) end) days30
  from activity group by workspace_id
), facts as (
  select s.*, coalesce(f.ever_enabled,0) recorded, coalesce(f.enabled30,0) recorded30,
    coalesce(f.ever_started,0) started, coalesce(f.days30,0) days30,
    coalesce(f.ever_saved,0) save_event, coalesce(f.ever_watched,0) watch_event,
    (select count(*) from beta_program_watches where workspace_id=s.id and is_watching=1) watches,
    exists(select 1 from watch_requests where workspace_id=s.id and status='active'
      and coalesce(unsubscribed_at,'')='' and trim(coalesce(email,''))!=''
      and coalesce(notification_consent_at,'')!='' and preferred_contact_method in ('email','both')) enabled
  from students s left join flags f on f.workspace_id=s.id
)
select datetime('now') utc, count(*) workspaces, sum(started) session_seen,
  sum(saves) saves, sum(saves>0) savers, max(saves) largest_saved_list,
  sum(watches) watches, sum(watches>0) watchers,
  sum(enabled) active_email, sum(watches>0 and not enabled) watchers_without_email,
  sum(case when not enabled then watches else 0 end) watches_without_email,
  sum(enabled and not recorded) active_missing_event, sum(recorded and not enabled) historical_only,
  sum(saves>0 and not save_event) savers_missing_event,
  sum(watches>0 and not watch_event) watchers_missing_event,
  sum(recorded30) enabled_event_30d, sum(days30>0) event_active_30d, sum(days30>=2) multiple_days_30d
from facts;

-- Campaign cohort. Repeated addresses across campaigns must not be added as unique students.
select campaign,message_kind,count(*) sent,count(joined_at) joined,sum(alerts_active) active_email,
  sum(saved_count>0) savers,sum(saved_count) saves,sum(watch_count>0) watchers,sum(watch_count) watches
from beta_invitation_outcomes group by campaign,message_kind;

-- Fully observed time windows. Coverage refers to recorded session starts, not guaranteed visits.
with windows(start_day,end_day) as (values (1,8),(8,31)),
cohorts as (
  select start_day,end_day,s.id,
    max(case when age>=0 and age<1 then 1 else 0 end) baseline,
    max(case when age>=start_day and age<end_day then 1 else 0 end) came_back
  from windows cross join beta_access_workspaces s
  left join (
    select e.workspace_id,julianday(coalesce(nullif(e.occurred_at,''),e.created_at))-julianday(w.created_at) age
    from beta_product_events e join beta_access_workspaces w on e.workspace_id=w.id
    where e.event_name='session_started'
  ) v on v.workspace_id=s.id
  where coalesce(s.tester_segment,'unknown')!='other'
    and julianday('now')-julianday(s.created_at)>=end_day
  group by start_day,end_day,s.id
)
select start_day,end_day,count(*) mature,sum(came_back) observed_returns,
  sum(baseline) first_day_seen,sum(baseline and came_back) returns_with_baseline
from cohorts group by start_day,end_day;

-- Separate explicit feedback from application inference. Keep attempt counts independent.
with students as (
  select id from beta_access_workspaces where coalesce(tester_segment,'unknown')!='other'
), recent as (
  select * from beta_program_evidence where workspace_id in (select id from students)
    and julianday(relevance_updated_at)>=julianday('now')-30
), attempts as (
  select * from beta_application_attempts where workspace_id in (select id from students)
    and julianday(applied_at)>=julianday('now')-30
)
select count(distinct case when relevance_source='explicit' then workspace_id end) respondents,
  count(distinct case when relevance_source='explicit' and relevance in ('this_cycle','future_cycle')
    then workspace_id end) found_relevant,
  count(distinct case when relevance_source='explicit' and relevance in ('this_cycle','future_cycle')
    and prior_awareness='no' then workspace_id end) new_discovery,
  count(distinct case when relevance_source='inferred_applied' then workspace_id end) inferred,
  (select count(*) from attempts) attempts,
  (select count(distinct workspace_id) from attempts) applicants,
  (select count(*) from attempts where outcome='pending') pending
from recent;
