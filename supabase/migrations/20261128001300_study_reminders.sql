begin;
create table toeic.study_settings (
  profile_id uuid primary key references toeic.profiles(id),
  study_days smallint[] not null check(cardinality(study_days) between 1 and 7 and study_days <@ array[1,2,3,4,5,6,7]::smallint[]),
  reminder_time time not null
);
alter table toeic.study_settings enable row level security;
create table toeic.study_generated_days (
  plan_id uuid references toeic.study_plans(id),
  local_day date,
  primary key(plan_id,local_day)
);
alter table toeic.study_generated_days enable row level security;
alter table toeic.study_tasks add column lane text check(lane in ('vocabulary','lesson','reading','practice')),
  add column generated_for date, add column lesson_id uuid references toeic.lessons(id),
  add column practice_part smallint check(practice_part between 1 and 7),
  add column practice_difficulty smallint check(practice_difficulty between 1 and 5),
  add column revision integer not null default 1 check(revision>0);
create unique index study_task_once on toeic.study_tasks(plan_id,generated_for,lane) where generated_for is not null;
create index study_pending_day on toeic.study_tasks(plan_id,due_on) where status='pending';
-- The existing SELECT grant on the invoker view is table-level. Add new columns to its projection.
create or replace view public.study_tasks with (security_invoker=true) as select * from toeic.study_tasks;

revoke insert(profile_id,channel,enabled,reminder_time,quiet_start,quiet_end),
  update(enabled,reminder_time,quiet_start,quiet_end)
  on public.notification_preferences,toeic.notification_preferences from authenticated;
grant insert(profile_id,channel) on public.notification_preferences,toeic.notification_preferences to authenticated;

create table toeic.notification_topics (
  profile_id uuid,
  channel text,
  kind text check(kind in ('study_reminder','overdue_tasks')),
  enabled boolean not null default false,
  primary key(profile_id,channel,kind),
  foreign key(profile_id,channel) references toeic.notification_preferences(profile_id,channel)
);
alter table toeic.notification_topics enable row level security;
alter table toeic.notification_events add column notification_kind text check(notification_kind in ('study_reminder','overdue_tasks')),
  add column local_day date, add column task_count integer check(task_count>0),
  add column next_attempt_at timestamptz, add column lease_token uuid,
  add column lease_until timestamptz, add column dispatch_started_at timestamptz, add column recipient_fingerprint bytea, add column failure_code text;
create or replace view public.notification_events with (security_invoker=true) as
  select id,profile_id,channel,dedupe_key,scheduled_at,status,delivery_attempts,sent_at,read_at,
    notification_kind,local_day,task_count,next_attempt_at,null::uuid as lease_token,
    null::timestamptz as lease_until,failure_code from toeic.notification_events;
revoke select on toeic.notification_events from authenticated;
grant select(id,profile_id,channel,dedupe_key,scheduled_at,status,delivery_attempts,sent_at,read_at,
  notification_kind,local_day,task_count,next_attempt_at,failure_code) on toeic.notification_events to authenticated;
create index study_email_claim on toeic.notification_events(next_attempt_at,id) where channel='email' and status='pending';

create function toeic.study_local_reminder(day date, at_time time, zone text) returns timestamptz
language sql stable set search_path='' as $$select (day+at_time) at time zone zone$$;

create function toeic.fill_study_day(owner uuid, day date, instant timestamptz) returns void
language plpgsql security definer set search_path='' as $$
declare plan uuid; budget integer; remaining integer; word_count integer; reading_ref record; lesson_ref record;
  part_no integer; difficulty_no integer; goal smallint; vocab_minutes integer; zone text;
begin
  select p.daily_minutes,sp.id,p.timezone,p.target_score into budget,plan,zone,goal from toeic.profiles p
  join toeic.study_settings s on s.profile_id=p.id join toeic.study_plans sp on sp.profile_id=p.id and sp.archived_at is null
  where p.id=owner and p.suspended_at is null and p.daily_minutes is not null
    and (p.exam_date is null or day<=p.exam_date) and extract(isodow from day)::smallint=any(s.study_days);
  if not found then return; end if;
  insert into toeic.study_generated_days values(plan,day) on conflict do nothing;
  if not found then return; end if;
  select greatest(0,budget-coalesce(sum(minutes),0)) into remaining from toeic.study_tasks
    where plan_id=plan and due_on=day and status<>'skipped';
  if remaining=0 then return; end if;
  select count(*) into word_count from toeic.review_items i where i.profile_id=owner and i.archived_at is null
    and i.word_version_id is not null and i.due_at<greatest(instant,((day+1)::timestamp at time zone zone)) and toeic.published_word(i.word_version_id);
  vocab_minutes:=least(remaining,greatest(3,ceil(budget*0.4)::integer));
  insert into toeic.study_tasks(plan_id,title,reason,due_on,minutes,lane,generated_for)
  values(plan,case when word_count>0 then 'Ôn từ đến hạn' else 'Học từ TOEIC mới' end,
    case when word_count>0 then format('%s từ đang đến hạn. Mở flashcard để ôn.',word_count)
         else 'Dành phần đầu buổi học cho từ vựng theo chủ đề.' end,
    day,vocab_minutes,'vocabulary',day);
  remaining:=remaining-vocab_minutes;

  if remaining>=3 then
    select l.id,l.version_id,l.title into lesson_ref from toeic.enrollments e
      join toeic.lessons l on l.version_id=e.version_id join toeic.course_modules m on m.id=l.module_id
      left join toeic.lesson_progress lp on lp.profile_id=e.profile_id and lp.lesson_id=l.id and lp.version_id=e.version_id
      join toeic.content_versions v on v.id=e.version_id and v.status='published'
    where e.profile_id=owner and e.withdrawn_at is null and lp.completed_at is null and toeic.visible_version(v.id)
      and not exists(select from toeic.study_tasks t where t.plan_id=plan and t.lesson_id=l.id and t.status='pending')
    order by lp.updated_at desc nulls last,e.enrolled_at desc,m.position,l.position,l.id limit 1;
    if found then
      insert into toeic.study_tasks(plan_id,title,reason,due_on,minutes,lane,generated_for,content_version_id,lesson_id)
        values(plan,lesson_ref.title,'Tiếp tục bài chưa hoàn thành trong khóa đã ghi danh.',day,least(remaining,10),'lesson',day,lesson_ref.version_id,lesson_ref.id);
      remaining:=remaining-least(remaining,10);
    end if;
  end if;

  if remaining>=3 then
    select v.id,v.title,r.reading_minutes into reading_ref from toeic.reading_contents r
      join toeic.content_versions v on v.id=r.version_id join toeic.content_licenses lic on lic.id=r.license_id
      join toeic.content c on c.id=v.content_id
      left join toeic.reading_progress rp on rp.profile_id=owner and rp.version_id=v.id
    where v.status='published' and toeic.visible_version(v.id) and lic.usage_mode in ('full','excerpt')
      and rp.completed_at is null and r.reading_minutes<=remaining and not c.is_demo
      and not exists(select from toeic.study_tasks t where t.plan_id=plan and t.content_version_id=v.id and t.status='pending')
    order by (rp.last_section is not null) desc,r.reading_minutes,v.published_at desc,v.id limit 1;
    if found then
      insert into toeic.study_tasks(plan_id,title,reason,due_on,minutes,lane,generated_for,content_version_id)
        values(plan,reading_ref.title,'Củng cố từ vựng trong bài tiếng Anh chưa đọc xong.',day,reading_ref.reading_minutes,'reading',day,reading_ref.id);
      remaining:=remaining-reading_ref.reading_minutes;
    end if;
  end if;

  if remaining>=3 then
    select available.part into part_no
    from (select distinct q.part from toeic.question_versions q join toeic.content_versions v on v.id=q.version_id
      where v.status='published' and toeic.practice_available(v.id)) available
    left join lateral (
      select count(*) as n,avg(a.is_correct::int) accuracy from toeic.practice_sessions ps
      join toeic.practice_answers a on a.session_id=ps.id
      where ps.profile_id=owner and ps.part=available.part and a.answered_at>=instant-interval '30 days'
    ) history on true
    order by coalesce(history.accuracy,0.5),history.n,available.part limit 1;
    if found then
      select q.difficulty into difficulty_no from toeic.question_versions q
      where q.part=part_no and toeic.practice_available(q.version_id)
      order by abs(q.difficulty-case when goal>=850 then 5 when goal>=700 then 4 when goal>=550 then 3 when goal>=400 then 2 else 1 end),
        q.difficulty limit 1;
      insert into toeic.study_tasks(plan_id,title,reason,due_on,minutes,lane,generated_for,practice_part,practice_difficulty)
        values(plan,format('Luyện TOEIC Part %s',part_no),'Ưu tiên Part còn yếu hoặc ít được luyện, với độ khó gần mục tiêu.',day,least(remaining,10),'practice',day,part_no,difficulty_no);
    end if;
  end if;
end
$$;

create function public.my_study_settings() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('days',s.study_days,'reminder',s.reminder_time)
  from toeic.study_settings s where s.profile_id=auth.uid() and toeic.active_owner(s.profile_id)
$$;

create function public.save_study_settings(score integer, exam date, minutes integer, days smallint[], reminder time, zone text)
returns date language plpgsql security definer set search_path='' as $$
declare owner uuid:=auth.uid(); instant timestamptz:=statement_timestamp(); today date; next_day date;
begin
  if not toeic.active_owner(owner) then raise insufficient_privilege; end if;
  if score is null or score not between 10 and 990 or score%5<>0 or minutes is null or minutes not between 5 and 300
    or coalesce(cardinality(days),0) not between 1 and 7 or array_position(days,null) is not null
    or not(days <@ array[1,2,3,4,5,6,7]::smallint[])
    or reminder is null or reminder>=time '24:00'
    or not exists(select from pg_catalog.pg_timezone_names where name=zone) then raise invalid_parameter_value; end if;
  today:=(instant at time zone zone)::date;
  if exam is not null and exam<today then raise invalid_parameter_value; end if;
  perform 1 from toeic.profiles where id=owner for update;
  update toeic.profiles set target_score=score,exam_date=exam,daily_minutes=minutes,timezone=zone where id=owner;
  insert into toeic.study_settings values(owner,array(select distinct unnest(days) order by 1),reminder)
    on conflict(profile_id) do update set study_days=excluded.study_days,reminder_time=excluded.reminder_time;
  insert into toeic.study_plans(profile_id,revision)
    values(owner,coalesce((select max(revision) from toeic.study_plans where profile_id=owner),0)+1)
    on conflict(profile_id) where archived_at is null do nothing;
  select today+n into next_day from generate_series(0,6) n
    where extract(isodow from today+n)::smallint=any(days) and (exam is null or today+n<=exam) order by n limit 1;
  if next_day is not null then perform toeic.fill_study_day(owner,next_day,instant); end if;
  return next_day;
end
$$;

create function public.change_study_task(target uuid, known_revision integer, operation text, new_day date default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare task toeic.study_tasks%rowtype; local_today date; exam date;
begin
  select t.* into task from toeic.study_tasks t join toeic.study_plans p on p.id=t.plan_id
    where t.id=target and p.archived_at is null and p.profile_id=auth.uid() and toeic.active_owner(p.profile_id) for update of t;
  if not found then raise no_data_found; end if;
  if operation not in ('done','skip','reschedule') or operation is null then raise invalid_parameter_value; end if;
  if (operation='done' and task.status='done') or (operation='skip' and task.status='skipped')
    or (operation='reschedule' and task.status='pending' and task.due_on=new_day) then
    return jsonb_build_object('revision',task.revision,'status',task.status,'day',task.due_on);
  end if;
  if task.status<>'pending' or task.revision is distinct from known_revision then raise unique_violation; end if;
  if operation='reschedule' then
    select (statement_timestamp() at time zone p.timezone)::date,p.exam_date into local_today,exam
      from toeic.profiles p where p.id=auth.uid();
    if new_day is null or new_day<local_today or new_day>local_today+365 or (exam is not null and new_day>exam)
      then raise invalid_parameter_value; end if;
  end if;
  update toeic.study_tasks set revision=revision+1,
    status=case operation when 'done' then 'done'::toeic.task_status when 'skip' then 'skipped'::toeic.task_status else status end,
    completed_at=case when operation='done' then statement_timestamp() end,
    due_on=case when operation='reschedule' then new_day else due_on end
    where id=target returning * into task;
  return jsonb_build_object('revision',task.revision,'status',task.status,'day',task.due_on);
end
$$;

create function public.my_notification_settings() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('channels',coalesce((select jsonb_object_agg(channel,enabled) from toeic.notification_preferences
    where profile_id=auth.uid()),'{}'::jsonb),
    'topics',coalesce((select jsonb_object_agg(channel||'/'||kind,enabled) from toeic.notification_topics
      where profile_id=auth.uid()),'{}'::jsonb))
  where toeic.active_owner(auth.uid())
$$;

create function public.set_study_notifications(channel_name text, enabled_flag boolean, reminders boolean, overdue boolean)
returns void language plpgsql security definer set search_path='' as $$
declare owner uuid:=auth.uid();
begin
  if not toeic.active_owner(owner) then raise insufficient_privilege; end if;
  if channel_name is null or channel_name not in ('in_app','email') or enabled_flag is null
    or reminders is null or overdue is null then raise invalid_parameter_value; end if;
  insert into toeic.notification_preferences(profile_id,channel,enabled) values(owner,channel_name,enabled_flag)
    on conflict(profile_id,channel) do update set enabled=excluded.enabled,updated_at=statement_timestamp();
  insert into toeic.notification_topics values(owner,channel_name,'study_reminder',reminders),(owner,channel_name,'overdue_tasks',overdue)
    on conflict(profile_id,channel,kind) do update set enabled=excluded.enabled;
  update toeic.notification_events set status='cancelled',lease_token=null,lease_until=null,failure_code='opt_out'
    where profile_id=owner and channel=channel_name and status='pending' and dispatch_started_at is null and
      (not enabled_flag or notification_kind='study_reminder' and not reminders or notification_kind='overdue_tasks' and not overdue);
end
$$;

create function public.read_study_notification(target uuid) returns void
language sql security definer set search_path='' as $$
 update toeic.notification_events set read_at=coalesce(read_at,statement_timestamp())
 where id=target and profile_id=auth.uid() and toeic.active_owner(profile_id) and channel='in_app' and status='sent'
$$;

create function toeic.study_notice_current(target uuid) returns boolean
language sql stable set search_path='' as $$
  select exists(select from toeic.notification_events e join toeic.profiles pr on pr.id=e.profile_id
    join toeic.notification_preferences p on p.profile_id=e.profile_id and p.channel=e.channel and p.enabled
    join toeic.notification_topics k on k.profile_id=e.profile_id and k.channel=e.channel and k.kind=e.notification_kind and k.enabled
    join toeic.study_plans sp on sp.profile_id=e.profile_id and sp.archived_at is null
    where e.id=target and pr.suspended_at is null
      and (pr.exam_date is null or e.local_day<=pr.exam_date)
      and exists(select from toeic.study_tasks t where t.plan_id=sp.id and t.status='pending'
         and case e.notification_kind when 'study_reminder' then t.due_on=e.local_day else t.due_on<e.local_day end))
$$;

create function public.prepare_study_notices() returns integer
language plpgsql security definer set search_path='' as $$
declare instant timestamptz:=statement_timestamp(); row_data record; created integer;
begin
  for row_data in select s.profile_id,(instant at time zone p.timezone)::date as local_date
    from toeic.study_settings s join toeic.profiles p on p.id=s.profile_id
    join toeic.study_plans sp on sp.profile_id=p.id and sp.archived_at is null
    where p.suspended_at is null and p.daily_minutes is not null
      and (p.exam_date is null or (instant at time zone p.timezone)::date<=p.exam_date)
      and extract(isodow from instant at time zone p.timezone)::smallint=any(s.study_days)
      and not exists(select from toeic.study_generated_days gd where gd.plan_id=sp.id and gd.local_day=(instant at time zone p.timezone)::date)
    order by sp.id limit 500
  loop
    perform toeic.fill_study_day(row_data.profile_id,row_data.local_date,instant);
  end loop;

  insert into toeic.notification_events(profile_id,channel,dedupe_key,scheduled_at,status,sent_at,notification_kind,local_day,task_count,next_attempt_at)
  select s.profile_id,np.channel,topic.kind||':'||day_info.local_date,reminder_clock.due_at,
    'pending'::toeic.delivery_status,null,topic.kind,day_info.local_date,task.n,reminder_clock.due_at
  from toeic.study_settings s join toeic.profiles p on p.id=s.profile_id and p.suspended_at is null
  join toeic.study_plans plan on plan.profile_id=p.id and plan.archived_at is null
  join toeic.notification_preferences np on np.profile_id=p.id and np.enabled and np.channel in ('in_app','email')
  join toeic.notification_topics topic on topic.profile_id=p.id and topic.channel=np.channel and topic.enabled
  cross join lateral(select (instant at time zone p.timezone)::date as local_date) day_info
  cross join lateral(select toeic.study_local_reminder(day_info.local_date,s.reminder_time,p.timezone) as due_at) reminder_clock
  cross join lateral(select count(*)::integer n from toeic.study_tasks t where t.plan_id=plan.id and t.status='pending'
    and case topic.kind when 'study_reminder' then t.due_on=day_info.local_date else t.due_on<day_info.local_date end) task
  where extract(isodow from day_info.local_date)::smallint=any(s.study_days)
    and (p.exam_date is null or day_info.local_date<=p.exam_date)
    and reminder_clock.due_at<=instant and instant<reminder_clock.due_at+interval '2 hours' and task.n>0
    and not exists(select from toeic.notification_events already where already.profile_id=p.id and already.channel=np.channel
      and already.dedupe_key=topic.kind||':'||day_info.local_date)
  order by reminder_clock.due_at,p.id,np.channel,topic.kind limit 1000
  on conflict(profile_id,channel,dedupe_key) do nothing;
  get diagnostics created=row_count;

  -- Draining the in-app queue under the same preference lock as opt-out
  -- separates scheduling from delivery and rechecks current opt-ins.
  for row_data in select e.id,e.profile_id from toeic.notification_events e
    where e.channel='in_app' and e.status='pending' and e.notification_kind is not null
      and e.scheduled_at<=instant and e.scheduled_at+interval '2 hours'>instant
    order by e.scheduled_at,e.id limit 1000
  loop
    perform 1 from toeic.notification_preferences p
      where p.profile_id=row_data.profile_id and p.channel='in_app' for share;
    if toeic.study_notice_current(row_data.id) then
      update toeic.notification_events set status='sent',sent_at=clock_timestamp()
        where id=row_data.id and status='pending';
    end if;
  end loop;


  update toeic.notification_events e set status='cancelled',lease_token=null,lease_until=null,failure_code='no_longer_eligible'
    where e.status='pending' and e.notification_kind is not null and not toeic.study_notice_current(e.id)
      and (e.dispatch_started_at is null or e.lease_until<=instant);
  update toeic.notification_events e set status='failed',lease_token=null,lease_until=null,
      failure_code=case when e.delivery_attempts=0 then 'not_dispatched' else 'retry_window_expired' end
    where e.status='pending' and e.notification_kind is not null and e.scheduled_at+interval '2 hours'<=instant
      and (e.lease_until is null or e.lease_until<=instant);
  return created;
end
$$;

create function public.claim_study_email() returns uuid
language plpgsql security definer set search_path='' as $$
declare target uuid; instant timestamptz:=clock_timestamp();
begin
  select e.id into target from toeic.notification_events e join auth.users u on u.id=e.profile_id
    where e.channel='email' and e.status='pending' and e.notification_kind is not null and e.next_attempt_at<=instant
      and e.scheduled_at+interval '2 hours'>instant and (e.lease_until is null or e.lease_until<=instant)
      and e.delivery_attempts<4 and u.email_confirmed_at is not null and nullif(btrim(u.email),'') is not null
      and toeic.study_notice_current(e.id)
    order by e.next_attempt_at,e.id limit 1 for update of e skip locked;
  if not found then return null; end if;
  update toeic.notification_events set lease_token=gen_random_uuid(),lease_until=instant+interval '2 minutes',dispatch_started_at=null
    where id=target returning lease_token into target;
  return target;
end
$$;

create function public.begin_study_email(token uuid)
returns table(token_id uuid, event_id uuid, recipient text, kind text, task_count integer)
language plpgsql security definer set search_path='' as $$
declare target uuid; owner uuid; instant timestamptz:=clock_timestamp();
  fingerprint bytea;
begin
  select e.profile_id into owner from toeic.notification_events e where e.lease_token=token and e.channel='email';
  if owner is null then return; end if;
  perform 1 from toeic.notification_preferences p where p.profile_id=owner and p.channel='email' for update;
  select e.id into target from toeic.notification_events e
    where e.lease_token=token and e.channel='email' and e.status='pending' and e.lease_until>instant
      and e.delivery_attempts<4 and e.scheduled_at+interval '2 hours'>instant
    for update of e;
  if not found or not toeic.study_notice_current(target) then return; end if;
  select sha256(convert_to(btrim(u.email),'UTF8')) into fingerprint
  from auth.users u where u.id=owner and u.email_confirmed_at is not null and nullif(btrim(u.email),'') is not null;
  if fingerprint is null or exists(select from toeic.notification_events e where e.id=target
    and e.recipient_fingerprint is not null and e.recipient_fingerprint<>fingerprint) then
    update toeic.notification_events set status='cancelled',lease_token=null,lease_until=null,
      dispatch_started_at=null,failure_code='recipient_changed' where notification_events.id=target;
    return;
  end if;
  -- Rotate the lease on admission so duplicate callers cannot initiate another send.
  return query update toeic.notification_events e set delivery_attempts=e.delivery_attempts+1,
    lease_token=gen_random_uuid(),lease_until=instant+interval '2 minutes',dispatch_started_at=instant,recipient_fingerprint=fingerprint
  from auth.users u where e.id=target and u.id=e.profile_id and u.email_confirmed_at is not null and nullif(btrim(u.email),'') is not null
    returning e.lease_token,e.id,btrim(u.email),e.notification_kind,e.task_count;
end
$$;

create function public.settle_study_email(token uuid, delivered boolean, retryable boolean) returns void
language plpgsql security definer set search_path='' as $$
declare instant timestamptz:=clock_timestamp();
begin
  if delivered is null or retryable is null then raise invalid_parameter_value; end if;
  update toeic.notification_events e set
    status=case when delivered then 'sent'::toeic.delivery_status
      when not toeic.study_notice_current(e.id) then 'cancelled'::toeic.delivery_status
      when retryable and e.delivery_attempts<4 and instant+make_interval(secs=>60*(1<<(e.delivery_attempts-1)))<e.scheduled_at+interval '2 hours'
        then 'pending'::toeic.delivery_status else 'failed'::toeic.delivery_status end,
    sent_at=case when delivered then instant end,
    next_attempt_at=case when not delivered and retryable and e.delivery_attempts<4
      then instant+make_interval(secs=>60*(1<<(e.delivery_attempts-1))) end,
    lease_token=null,lease_until=null,dispatch_started_at=null,
    failure_code=case when delivered then null when retryable then 'provider_temporary' else 'provider_rejected' end
  where e.channel='email' and e.status='pending' and e.lease_token=token and e.delivery_attempts>0;
end
$$;

revoke all on function toeic.study_local_reminder(date,time,text),toeic.fill_study_day(uuid,date,timestamptz),
  toeic.study_notice_current(uuid) from public,anon,authenticated;
revoke all on function public.my_study_settings(),public.save_study_settings(integer,date,integer,smallint[],time,text),
  public.change_study_task(uuid,integer,text,date),public.my_notification_settings(),public.set_study_notifications(text,boolean,boolean,boolean),
  public.read_study_notification(uuid) from public,anon,authenticated;
grant execute on function public.my_study_settings(),public.save_study_settings(integer,date,integer,smallint[],time,text),
  public.change_study_task(uuid,integer,text,date),public.my_notification_settings(),public.set_study_notifications(text,boolean,boolean,boolean),
  public.read_study_notification(uuid) to authenticated;
revoke all on function public.prepare_study_notices(),public.claim_study_email(),public.begin_study_email(uuid),
  public.settle_study_email(uuid,boolean,boolean) from public,anon,authenticated;
grant execute on function public.prepare_study_notices(),public.claim_study_email(),public.begin_study_email(uuid),
  public.settle_study_email(uuid,boolean,boolean) to service_role;
commit;
