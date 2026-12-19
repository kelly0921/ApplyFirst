-- A fresh, explicitly dated opening can supply missing timing for a
-- previously reviewed program. Neither a reseed nor a fetch edits consent.
alter table program_delivery_catalog add column timing_only integer not null default 0;
alter table source_checks add column confirmed_open_until text;

create view program_delivery_readiness as
select s.id as source_id, s.program_id,
  case
    when s.enabled != 1 then 'Source disabled'
    when c.program_id is null or c.delivery_enabled != 1 then 'Delivery disabled by catalog'
    when c.verified != 1 then 'Review official source and eligibility'
    when c.monitoring_ready = 1 then 'ready'
    when c.timing_only != 1 then 'Review category, audience and monitoring requirements'
    when a.status = 'open' and a.confidence = 'high' and a.review_decision = 'Alert Candidate'
      and k.suggested_status = 'open' and k.suggested_confidence = 'high'
      and k.review_decision = 'Alert Candidate'
      and julianday(k.confirmed_open_until) > julianday('now')
      and julianday(a.last_checked_at) between julianday('now','-14 days') and julianday('now')
      and julianday(a.last_checked_at) > julianday(c.verified_at)
      and s.last_http_status between 200 and 299 and coalesce(s.last_error_message,'') = ''
      and candidate.status in ('auto_ready','auto_sent') and candidate.candidate_type = 'opening'
      and julianday(candidate.created_at) between julianday('now','-14 days') and julianday('now')
      and julianday(candidate.created_at) > julianday(c.verified_at)
      and c.official_url = s.url
      and not exists (select 1 from alert_candidates pending where pending.program_id = s.program_id
        and pending.status = 'pending_review' and pending.created_at >= candidate.created_at)
      then 'watch_only'
    else 'Verify current application dates and resolve any pending review'
  end as decision
from official_sources s
left join program_delivery_catalog c on c.program_id = s.program_id
left join program_alert_states a on a.program_id = s.program_id and a.official_source_id = s.id
left join source_checks k on k.id = a.last_source_check_id and k.official_source_id = s.id
left join alert_candidates candidate on candidate.id = a.last_alert_candidate_id
  and candidate.official_source_id = s.id;
