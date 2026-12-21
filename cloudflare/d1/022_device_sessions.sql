-- Each sign in is independent. A remembered device can issue short tab
-- sessions only until its original deadline. No credentials are stored in clear.
create table workspace_devices (
  device_hash text primary key not null,
  access_code_hash text not null references beta_invitations(access_code_hash) on delete cascade,
  recipient_hash text,
  recovery integer not null default 0,
  expires_at integer not null
);
create index device_owner on workspace_devices(access_code_hash);
create index device_expiry on workspace_devices(expires_at);

create table workspace_tabs (
  session_hash text primary key not null,
  device_hash text not null references workspace_devices(device_hash) on delete cascade,
  expires_at integer not null,
  signup_id integer
);
create index tab_device on workspace_tabs(device_hash);
create index tab_expiry on workspace_tabs(expires_at);

create trigger revoke_devices after update of status, recipient_email_hash on beta_invitations
when new.status not in ('active','sent') or old.recipient_email_hash is not new.recipient_email_hash
begin
  delete from workspace_devices where access_code_hash=old.access_code_hash;
end;

create trigger forget_removed_workspace before delete on beta_access_workspaces
begin
  delete from workspace_devices where access_code_hash=old.access_code_hash;
end;

create view active_workspace_devices as
select d.* from workspace_devices d join beta_invitations i on i.access_code_hash=d.access_code_hash
where i.status in ('sent','active') and i.recipient_email_hash is d.recipient_hash
  and (d.recovery=0 or exists (
    select 1 from recoverable_workspaces w where w.access_code_hash=d.access_code_hash
  ));
