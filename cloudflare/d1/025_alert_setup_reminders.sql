-- One personal setup reminder per existing workspace. No invitation or consent changes.
create table beta_alert_setup_reminders (
  gmail_message_id text primary key not null,
  workspace_id text not null unique references beta_access_workspaces(id) on delete cascade,
  recipient_email_hash text not null unique,
  first_name text not null check (length(trim(first_name)) between 1 and 80),
  sent_at text not null check (julianday(sent_at) is not null)
);
