-- Revision zero means the workspace has never been created.
alter table beta_access_workspaces add column revision integer not null default 1;
alter table beta_access_workspaces add column alert_revision text not null default 'initial';

-- Invalidate open forms even for changes made outside My Focus, including
-- email unsubscribe, legacy reconciliation and changes made on another device.
create trigger alert_insert_revision after insert on watch_requests
when new.workspace_id is not null
begin
  update beta_access_workspaces set alert_revision=lower(hex(randomblob(16))) where id=new.workspace_id;
end;

create trigger alert_change_revision after update of workspace_id,status,unsubscribed_at,
  email,phone,preferred_contact_method,class_year,role_track,priority,send_timing on watch_requests
when old.workspace_id is not new.workspace_id or old.status is not new.status
  or old.unsubscribed_at is not new.unsubscribed_at or old.email is not new.email
  or old.phone is not new.phone or old.preferred_contact_method is not new.preferred_contact_method
  or old.class_year is not new.class_year or old.role_track is not new.role_track
  or old.priority is not new.priority or old.send_timing is not new.send_timing
begin
  update beta_access_workspaces set alert_revision=lower(hex(randomblob(16))) where id in (old.workspace_id,new.workspace_id);
end;

create trigger alert_delete_revision after delete on watch_requests
when old.workspace_id is not null
begin
  update beta_access_workspaces set alert_revision=lower(hex(randomblob(16))) where id=old.workspace_id;
end;
