import { ACTIVE_EMAIL_WORKSPACES_SQL, STUDENT_WORKSPACE_IDS_SQL } from './beta-metrics.js';

// Only returned by the authenticated history endpoint. No recipient identifiers.
export async function automationHealth(env) {
  const now = Date.now();
  const since = new Date(now - 86400000).toISOString();
  const paused = env.OPPORTUNITY_EMAIL_PAUSED === 'true';
  const [stats, reasons] = await Promise.all([
    env.DB.prepare(`with students as (${STUDENT_WORKSPACE_IDS_SQL}),
      messages as (select h.status,h.createdAt from notification_delivery_history h
        join watch_requests r on r.id=h.requestId where h.channel='email'
          and r.workspace_id in (select id from students))
      select
        (select count(*) from students where id in (${ACTIVE_EMAIL_WORKSPACES_SQL})) as subscribers,
        (select max(createdAt) from messages where status='sent') as lastSent,
        (select count(*) from messages where status='sent' and createdAt>=?1) as sent,
        (select count(*) from messages where status='failed' and createdAt>=?1) as failed,
        (select max(created_at) from proactive_delivery_runs where trigger not in ('manual','watch_setup')) as lastRun,
        (select min(created_at) from notification_decisions where outcome='delivery_paused'
          and created_at>coalesce((select max(created_at) from proactive_delivery_runs
            where trigger not in ('manual','watch_setup')),'')) as pauseObserved,
        (select count(*) from notification_decisions where outcome='delivery_paused' and created_at>=?1) as pausedRuns,
        (select max(created_at) from page_snapshots where http_status between 200 and 299
          and coalesce(error_message,'')='') as lastGoodCheck,
        (select count(*) from source_checks where created_at>=?1) as checks,
        (select count(*) from discovery_candidates where source='Official page link'
          and created_at>=?1) as directoryLeads,
        (select count(*) from notification_decisions d join watch_requests r on d.watch_request_id=r.id
          where r.workspace_id in (select id from students) and d.created_at>=?1
          and d.outcome in ('already_sent','no_match','not_due','frequency_capped')) as skipped,
        (select count(distinct r.workspace_id) from notification_decisions d
          join watch_requests r on d.watch_request_id=r.id
          where r.workspace_id in (select id from students) and d.created_at>=?1
            and exists(select 1 from json_each(d.details) item where json_extract(item.value,'$.kind') is not null)
          ) as eligibleStudents
    `).bind(since).first(),
    env.DB.prepare(`select d.outcome,count(*) as n from notification_decisions d
      join watch_requests r on d.watch_request_id=r.id
      where r.workspace_id in (${STUDENT_WORKSPACE_IDS_SQL}) and d.created_at>=?
      group by d.outcome order by n desc limit 8`).bind(since).all()
  ]);
  const next = (hour,weekday) => {
    const date = new Date(now);
    date.setUTCHours(Number(hour),0,0,0);
    if (+date <= now) date.setUTCDate(date.getUTCDate()+1);
    if (weekday != null) date.setUTCDate(date.getUTCDate()+(Number(weekday)-date.getUTCDay()+7)%7);
    return date.toISOString();
  };
  return { ...stats, outcomes:reasons.results, paused,
    enabled:env.PROACTIVE_DELIVERY_ENABLED === 'true',
    searchEnabled:env.AUTO_DISCOVERY_SEARCH_ENABLED === 'true',
    nextCheck:new Date((Math.floor(now/1800000)+1)*1800000).toISOString(),
    roundup:next(env.PROACTIVE_ACTION_ROUNDUP_HOUR_UTC ?? 21),
    weekly:next(env.PROACTIVE_DIGEST_HOUR_UTC ?? 16,env.PROACTIVE_DIGEST_WEEKDAY_UTC ?? 1) };
}
