-- One row per confirmed send. Issuing or redeeming a link is not a send.
create table beta_invitation_sends (
  gmail_message_id text primary key not null,
  campaign text not null,
  message_kind text not null check (message_kind in ('invitation','reminder','rsa_reminder')),
  access_code_hash text not null references beta_invitations(access_code_hash) on delete cascade,
  recipient_email_hash text not null,
  sent_at text not null check (julianday(sent_at) is not null),
  link_expires_at integer not null,
  unique (campaign, recipient_email_hash)
);
create index beta_invitation_send_history on beta_invitation_sends(access_code_hash, sent_at);

-- Attribute a workspace once, to the last recorded send before creation.
-- Activity and consent reflect current state, including later unsubscribes.
create view beta_invitation_outcomes as
select s.*, w.created_at as joined_at, w.last_seen_at,
  exists(select 1 from watch_requests r where r.workspace_id=w.id
    and r.status='active' and coalesce(r.unsubscribed_at,'')=''
    and trim(coalesce(r.email,''))!='' and coalesce(r.notification_consent_at,'')!=''
    and r.preferred_contact_method in ('email','both')) as alerts_active,
  case when json_valid(w.state_json)
    then coalesce(json_array_length(w.state_json,'$.savedIds'),0) else 0 end as saved_count,
  (select count(*) from beta_program_watches p where p.workspace_id=w.id
    and p.is_watching=1) as watch_count
from beta_invitation_sends s
left join beta_invitations i on i.access_code_hash=s.access_code_hash
  and i.recipient_email_hash=s.recipient_email_hash
left join beta_access_workspaces w on w.access_code_hash=i.access_code_hash
  and s.gmail_message_id=(
    select m.gmail_message_id from beta_invitation_sends m
    where m.access_code_hash=w.access_code_hash and m.recipient_email_hash=i.recipient_email_hash
      and julianday(m.sent_at)<=julianday(w.created_at)
    order by julianday(m.sent_at) desc,m.gmail_message_id desc limit 1
  );
