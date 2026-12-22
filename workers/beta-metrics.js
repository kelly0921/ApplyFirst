// Match the email status students see in getProgramWatches. One active
// subscription is sufficient, even if a workspace has old request rows.
export const ACTIVE_EMAIL_SQL = `status = 'active'
  and coalesce(unsubscribed_at, '') = '' and trim(coalesce(email, '')) != ''
  and coalesce(notification_consent_at, '') != ''
  and preferred_contact_method in ('email', 'both')`;

export const STUDENT_WORKSPACE_IDS_SQL = `select id from beta_access_workspaces
  where coalesce(nullif(tester_segment, ''), 'unknown') != 'other'`;

// Group before counting. One student's best result wins across repeated visits
// to a path. A My Focus activation cannot complete a different setup flow.
export async function setupMetrics(db, since) {
  const { results } = await db.prepare(`with events as (
    select workspace_id,session_id,event_name,context_json->>'flowId' as flow,
      context_json->>'path' as path
    from beta_product_events
    where occurred_at >= ? and workspace_id in (${STUDENT_WORKSPACE_IDS_SQL})
      and session_id is not null and json_valid(context_json)
      and event_name in ('setup_viewed','prompt_viewed','setup_reviewed','setup_attempted',
        'setup_failed','setup_conflict','setup_back','setup_dismissed','alerts_enabled')
  ), visits as (
    select workspace_id,path,
      max(event_name='alerts_enabled') as activated,
      max(event_name in ('setup_failed','setup_conflict')) as failed,
      max(event_name='setup_attempted') as attempted,
      max(event_name='setup_reviewed') as reviewed,
      max(event_name='setup_back') as backed,
      max(event_name='setup_dismissed') as dismissed
    from events where flow is not null and path in ('onboarding','watch','returning')
    group by workspace_id,session_id,path,flow
    having max(event_name in ('setup_viewed','prompt_viewed'))=1
  ), students as (
    select workspace_id,path,
      max(case when activated then 7 when failed then 6 when attempted then 5
        when backed then 4 when reviewed then 3 when dismissed then 2 else 1 end) as stage
    from visits group by workspace_id,path
  )
  select path,count(*) as viewed,sum(stage>=3 or path='onboarding') as reviewed,
    sum(stage>=5) as attempted,sum(stage=7) as activated,
    sum(stage=6) as failed,sum(stage=5) as unconfirmed,sum(stage=4) as backed,
    sum(stage=3) as reviewOnly,sum(stage=2) as dismissed,sum(stage=1) as viewOnly
  from students group by path`).bind(since).all();
  return Object.fromEntries(results.map(({ path, ...counts }) => [path, counts]));
}

export const ACTIVE_EMAIL_WORKSPACES_SQL = `select distinct workspace_id from watch_requests
  where ${ACTIVE_EMAIL_SQL} and workspace_id is not null`;

// A later unsubscribe changes current status but preserves the activation milestone.
export async function alertReminderMetrics(db) {
  const { results } = await db.prepare(`select r.first_name as firstName, r.sent_at as sentAt,
      (select e.occurred_at from beta_product_events e
       where e.workspace_id=r.workspace_id and e.event_name='alerts_enabled'
         and julianday(e.occurred_at)>julianday(r.sent_at)
       order by julianday(e.occurred_at) limit 1) as activatedAt,
      r.workspace_id in (${ACTIVE_EMAIL_WORKSPACES_SQL}) as active
    from beta_alert_setup_reminders r
    join beta_access_workspaces w on w.id=r.workspace_id
    join beta_invitations i on i.access_code_hash=w.access_code_hash
      and i.recipient_email_hash=r.recipient_email_hash
    where w.id in (${STUDENT_WORKSPACE_IDS_SQL}) and coalesce(i.tester_segment,'unknown')!='other'
    order by r.sent_at desc`).all();
  return results;
}

export const PROFILE_COUNTS_SQL = `with active_email as (${ACTIVE_EMAIL_WORKSPACES_SQL})
  select count(*) as profiles,
    (select count(*) from active_email where workspace_id in
      (select id from beta_access_workspaces where tester_segment='other')) as internalProfiles,
    (select count(*) from watch_requests where ${ACTIVE_EMAIL_SQL}
      and not exists (select 1 from beta_access_workspaces where id=watch_requests.workspace_id)
    ) as unlinkedRequests
  from active_email where workspace_id in (${STUDENT_WORKSPACE_IDS_SQL})`;

export const WATCH_COUNTS_SQL = `with active_email as (${ACTIVE_EMAIL_WORKSPACES_SQL})
  select count(distinct w.workspace_id) as students,
    count(*) as programPairs, count(distinct w.program_id) as programs,
    count(distinct case when a.workspace_id is null then w.workspace_id end) as withoutEmail,
    count(case when a.workspace_id is null then 1 end) as pairsWithoutEmail
  from beta_program_watches w left join active_email a on a.workspace_id=w.workspace_id
  where w.is_watching=1 and w.workspace_id in (${STUDENT_WORKSPACE_IDS_SQL})`;

// Keep every stage on the same sent/active invitation cohort. A reminder,
// second application or replacement subscription must never add a student.
export async function executiveMetrics(db, now) {
  const dates = Array.from({ length: 30 }, (_, i) =>
    new Date(now - (29 - i) * 86400000).toISOString().slice(0, 10));
  const [counts, history] = await Promise.all([
    db.prepare(`with cohort as (
      select w.id from beta_invitations i left join beta_access_workspaces w
        on w.access_code_hash=i.access_code_hash
      where i.status in ('sent','active') and coalesce(i.tester_segment,'')!='other'
        and coalesce(w.tester_segment,'')!='other'
    ), active_email as (${ACTIVE_EMAIL_WORKSPACES_SQL}),
    watchers as (select distinct workspace_id from beta_program_watches where is_watching=1)
    select count(*) as invited, count(id) as joined,
      count(case when id in (select workspace_id from active_email) then 1 end) as active,
      count(case when id in (select workspace_id from watch_requests
        where status in ('active','inactive','unsubscribed') and preferred_contact_method in ('email','both')
          and trim(coalesce(email,''))!='' and coalesce(notification_consent_at,'')!='') then 1 end) as activated,
      count(case when id in (select workspace_id from watchers) then 1 end) as watching,
      count(case when id in (select workspace_id from watchers)
        and id not in (select workspace_id from active_email) then 1 end) as withoutEmail,
      count(case when id in (select workspace_id from beta_application_attempts) then 1 end) as applied
    from cohort`).first(),
    db.prepare(`select date(coalesce(nullif(occurred_at,''),created_at)) as day,
      count(distinct workspace_id) as students from beta_product_events
      where workspace_id in (${STUDENT_WORKSPACE_IDS_SQL})
        and date(coalesce(nullif(occurred_at,''),created_at)) between ? and ?
      group by day`).bind(dates[0], dates.at(-1)).all(),
  ]);
  const byDay = new Map(history.results.map(row => [row.day, row.students]));
  return { ...counts, daily: dates.map(day => ({ day, students: byDay.get(day) ?? 0 })) };
}

// Complete elapsed-day windows, independent of local midnight and DST.
export async function engagementMetrics(db, now) {
  const until = new Date(now).toISOString();
  const since = new Date(now - 30 * 86400000).toISOString();
  const [returns, mail] = await Promise.all([
    db.prepare(`with windows(first_day, end_day) as (values (1,8),(8,31)),
      sessions as (
        select workspace_id, julianday(coalesce(nullif(occurred_at,''),created_at)) as at_day
        from beta_product_events where event_name='session_started'
      ), observations as (
        select w.id, first_day, end_day,
          max(case when s.at_day < julianday(w.created_at)+1 then 1 else 0 end) as initial,
          max(case when s.at_day >= julianday(w.created_at)+first_day then 1 else 0 end) as came_back
        from windows cross join beta_access_workspaces w
        left join sessions s on s.workspace_id=w.id and s.at_day>=julianday(w.created_at)
          and s.at_day<julianday(w.created_at)+end_day
        where w.id in (${STUDENT_WORKSPACE_IDS_SQL}) and julianday(w.created_at)+end_day<=julianday(?)
        group by w.id,first_day,end_day
      )
      select first_day as firstDay,count(*) as eligible,sum(initial) as initial,
        sum(came_back) as returned,sum(initial*came_back) as initialReturned
      from observations group by first_day order by first_day`).bind(until).all(),
    db.prepare(`with sent as (
        select id,workspace_id,delivery_format,sent_at from proactive_delivery_batches
        where channel='email' and status='sent' and workspace_id in (${STUDENT_WORKSPACE_IDS_SQL})
          and julianday(sent_at) between julianday(?) and julianday(?)
      ), actions as (
        select b.id,e.action from sent b join proactive_delivery_engagement_events e on e.batch_id=b.id
        where julianday(e.created_at) between julianday(b.sent_at) and julianday(?)
        union all
        select b.id,'source_clicked' from beta_product_events e join sent b
          on e.workspace_id=b.workspace_id and b.id=json_extract(case when json_valid(e.context_json)
            then e.context_json end,'$.deliveryBatchId')
        where e.event_name='official_source_clicked'
          and julianday(coalesce(nullif(e.occurred_at,''),e.created_at)) between julianday(b.sent_at) and julianday(?)
      ), formats(kind) as (values ('all'),('immediate'),('digest'))
      select kind,count(distinct b.id) as messages,count(distinct b.workspace_id) as recipients,
        count(distinct case when a.action='source_clicked' then b.workspace_id end) as clicked,
        count(distinct case when a.action='useful' then b.workspace_id end) as useful
      from formats left join sent b on kind='all' or kind=b.delivery_format
      left join actions a on a.id=b.id group by kind`).bind(since, until, until, until).all(),
  ]);
  return {
    retention: [1,8].map(firstDay => returns.results.find(row => row.firstDay === firstDay)
      ?? { firstDay, eligible: 0, initial: 0, returned: 0, initialReturned: 0 }),
    notifications: mail.results,
  };
}
