-- No email, plaintext invite code, link token or session secret is stored here.
create table beta_invitation_links (
  token_hash text primary key not null,
  access_code_hash text not null references beta_invitations(access_code_hash) on delete cascade,
  recipient_email_hash text not null,
  signup_id integer,
  expires_at integer not null,
  redeemed_at integer,
  session_hash text unique,
  session_expires_at integer
);

create unique index beta_one_pending_link on beta_invitation_links(access_code_hash)
  where redeemed_at is null;
create index beta_link_workspace on beta_invitation_links(access_code_hash);

-- Pausing and later resuming a code must never resurrect an old link or session.
create trigger beta_revoke_invitation_links after update of status, recipient_email_hash on beta_invitations
when new.status not in ('active','sent') or old.recipient_email_hash is not new.recipient_email_hash
begin
  delete from beta_invitation_links where access_code_hash = old.access_code_hash;
end;
