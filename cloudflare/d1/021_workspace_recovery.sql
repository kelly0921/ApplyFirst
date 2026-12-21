-- Recovery is tied to an existing workspace, never a new invitation.
create view recoverable_workspaces as
select w.id, w.access_code_hash, i.recipient_email_hash
from beta_access_workspaces w join beta_invitations i on i.access_code_hash=w.access_code_hash
where i.status in ('sent','active') and i.recipient_email_hash is not null
  and 1=(select count(*) from beta_invitations other
    where other.recipient_email_hash=i.recipient_email_hash and other.status in ('sent','active'));

create table workspace_recovery (
  token_hash text primary key not null,
  workspace_id text not null references beta_access_workspaces(id) on delete cascade,
  recipient_hash text not null,
  expires_at integer not null,
  session_hash text unique,
  session_expires_at integer
);
create index workspace_recovery_owner on workspace_recovery(workspace_id);
create index workspace_recovery_expiry on workspace_recovery(expires_at);

create trigger revoke_workspace_recovery after update of status, recipient_email_hash on beta_invitations
when new.status not in ('active','sent') or old.recipient_email_hash is not new.recipient_email_hash
begin
  delete from workspace_recovery where workspace_id in
    (select id from beta_access_workspaces where access_code_hash=old.access_code_hash);
end;
create trigger remove_workspace_recovery before delete on beta_invitations
begin
  delete from workspace_recovery where workspace_id in
    (select id from beta_access_workspaces where access_code_hash=old.access_code_hash);
end;

create table workspace_recovery_limits (
  bucket text primary key not null,
  attempts integer not null,
  last_at integer not null,
  reset_at integer not null
);
create index workspace_recovery_reset on workspace_recovery_limits(reset_at);
