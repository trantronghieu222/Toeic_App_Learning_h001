begin;
create function toeic.admin_required() returns void
language plpgsql stable set search_path='' as $$begin
 if not toeic.is_audio_admin(auth.uid()) then raise insufficient_privilege; end if;
end$$;

create function toeic.reportable(n bigint) returns boolean language sql immutable set search_path=''
as $$select n=0 or n>=5$$;

create function public.admin_metrics(days integer default 30, bucket text default 'day', kind_filter text default 'all')
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare cutoff timestamptz; upper_at timestamptz; response jsonb;
begin
 perform toeic.admin_required();
 if days is null or days not in (7,30,90) or bucket is null or bucket not in ('day','week','month')
  or kind_filter is null or kind_filter not in ('all','course','word','story','news','question','test')
  then raise invalid_parameter_value; end if;
 upper_at:=date_trunc('day',statement_timestamp() at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh';
 cutoff:=((upper_at at time zone 'Asia/Ho_Chi_Minh')::date-days)::timestamp at time zone 'Asia/Ho_Chi_Minh';
 -- Activity rows are private working data. Only protected aggregates leave this function.
 with vocabulary as materialized (
   select e.occurred_at at_time,i.profile_id,
     row_number() over(partition by i.profile_id,c.id order by e.occurred_at,e.id)=1 first_review
   from toeic.review_events e join toeic.review_items i on i.id=e.review_item_id
   join toeic.content_versions v on v.id=i.word_version_id
   join toeic.content c on c.id=v.content_id and not c.is_demo
   where e.occurred_at<upper_at and kind_filter in ('all','word')
 ), practice as materialized (
   select s.id,s.profile_id,s.part,s.started_at,
     not exists(select from toeic.practice_items i where i.session_id=s.id and not exists(
       select from toeic.practice_answers a where a.session_id=s.id and a.position=i.position and a.answered_at<upper_at)) completed
   from toeic.practice_sessions s where s.started_at>=cutoff and s.started_at<upper_at
   and not exists(select from toeic.practice_items i join toeic.content_versions v on v.id=i.version_id
     join toeic.content c on c.id=v.content_id and c.is_demo where i.session_id=s.id)
   and kind_filter in ('all','question')
 ), course_members as materialized (
   select e.profile_id,e.version_id,v.title,
     not exists(select from toeic.lessons l where l.version_id=e.version_id and not exists(
       select from toeic.lesson_progress p where p.profile_id=e.profile_id and p.version_id=e.version_id
         and p.lesson_id=l.id and p.completed_at<upper_at)) completed
   from toeic.enrollments e join toeic.content_versions v on v.id=e.version_id
   join toeic.content c on c.id=v.content_id and not c.is_demo
   where e.enrolled_at>=cutoff and e.enrolled_at<upper_at and kind_filter in ('all','course')
 ), activity as materialized (
   select i.profile_id,i.at_time,'word' category,0 minutes,i.first_review from vocabulary i where i.at_time>=cutoff
   union all
   select p.profile_id,p.completed_at,'course',0,false from toeic.lesson_progress p
     join toeic.content_versions v on v.id=p.version_id join toeic.content c on c.id=v.content_id and not c.is_demo
     where p.completed_at>=cutoff and p.completed_at<upper_at and kind_filter in ('all','course')
   union all
   select p.profile_id,p.completed_at,v.kind::text,0,false from toeic.reading_progress p
     join toeic.content_versions v on v.id=p.version_id join toeic.content c on c.id=v.content_id and not c.is_demo
     where p.completed_at>=cutoff and p.completed_at<upper_at and kind_filter in ('all',v.kind::text)
   union all
   select p.profile_id,p.started_at,'question',0,false from practice p
   union all
   select a.profile_id,a.started_at,'test',0,false from toeic.attempts a
     join toeic.content_versions v on v.id=a.test_version_id join toeic.content c on c.id=v.content_id and not c.is_demo
     where a.started_at>=cutoff and a.started_at<upper_at and a.mode in ('mini','mock') and kind_filter in ('all','test')
       and not exists(select from toeic.test_items i join toeic.content_versions q on q.id=i.question_version_id
         join toeic.content qc on qc.id=q.content_id and qc.is_demo where i.version_id=a.test_version_id)
   union all
   select p.profile_id,t.completed_at,'task',t.minutes,false from toeic.study_tasks t join toeic.study_plans p on p.id=t.plan_id
     left join toeic.content_versions v on v.id=t.content_version_id left join toeic.content c on c.id=v.content_id
     where t.completed_at>=cutoff and t.completed_at<upper_at and coalesce(c.is_demo,false)=false and kind_filter='all'
 ), totals as (
   select count(*) total,count(*) filter(where created_at>=cutoff and created_at<upper_at) new_users
   from toeic.profiles where created_at<upper_at
 ), people as (
   select count(distinct profile_id) active,count(distinct profile_id) filter(where category='task') time_people,
     coalesce(sum(minutes),0) minutes,count(distinct profile_id) filter(where first_review) first_people,
     count(*) filter(where first_review) first_words,
     count(distinct profile_id) filter(where category='word' and not first_review) repeat_people,
     count(*) filter(where category='word' and not first_review) repeat_words from activity
 ), distribution as (
   select category,count(*) total,count(distinct profile_id) people from activity group by category
 ), timeline as (
   select date_trunc(bucket,a.at_time at time zone 'Asia/Ho_Chi_Minh')::date day_key,count(*) total,
     count(distinct a.profile_id) people
   from activity a group by 1
 ), small_daily_groups as (
   select 1 from activity a
   group by (a.at_time at time zone 'Asia/Ho_Chi_Minh')::date,a.category
   having not toeic.reportable(count(distinct a.profile_id))
 ), completion as (
   select 'course' family,m.title label,m.version_id::text key,count(*) total,count(*) filter(where m.completed) done,
     count(distinct profile_id) people,count(distinct profile_id) filter(where completed) done_people,
     count(distinct profile_id) filter(where not completed) other_people
   from course_members m group by m.version_id,m.title
   union all
   select 'part','Part '||part,part::text,count(*),count(*) filter(where completed),count(distinct profile_id),
     count(distinct profile_id) filter(where completed),count(distinct profile_id) filter(where not completed)
   from practice group by part
 ), course_total as (
   select count(*) total,count(*) filter(where completed) done,count(distinct profile_id) people,
     count(distinct profile_id) filter(where completed) done_people,count(distinct profile_id) filter(where not completed) other_people
   from course_members
 )
 select jsonb_build_object(
   'asOf',statement_timestamp(),'from',cutoff,'to',upper_at,'threshold',5,
   'totalUsers',case when toeic.reportable(t.total) then t.total end,
   'newUsers',case when toeic.reportable(t.new_users) and toeic.reportable(t.total-t.new_users) then t.new_users end,
   'activeUsers',case when toeic.reportable(p.active) and toeic.reportable(t.total-p.active) then p.active end,
   'plannedMinutes',case when toeic.reportable(p.time_people) then p.minutes end,
   'learnedWords',case when toeic.reportable(p.first_people) then p.first_words end,
   'reviewedWords',case when toeic.reportable(p.repeat_people) then p.repeat_words end,
   'courseCompletion',case when ct.total=0 then null
     when not exists(select from completion c where c.family='course' and (not toeic.reportable(c.people)
       or not toeic.reportable(c.done_people) or not toeic.reportable(c.other_people)))
       and toeic.reportable(ct.people) and toeic.reportable(ct.done_people)
       and toeic.reportable(ct.other_people) then round(100.0*ct.done/ct.total) end,
   'activity',case when exists(select from distribution d where not toeic.reportable(d.people)) then null
     else coalesce((select jsonb_agg(jsonb_build_object('kind',d.category,'count',d.total) order by d.category) from distribution d),'[]'::jsonb) end,
   'trend',case when exists(select from small_daily_groups) then null
     else coalesce((select jsonb_agg(jsonb_build_object('day',d.day_key,'count',d.total,'learners',d.people) order by d.day_key) from timeline d),'[]'::jsonb) end,
   'courses',case when exists(select from completion c where c.family='course' and (not toeic.reportable(c.people)
       or not toeic.reportable(c.done_people) or not toeic.reportable(c.other_people))) then null else
     coalesce((select jsonb_agg(jsonb_build_object('label',label,'count',total,'complete',done) order by label,key)
       from completion c where c.family='course'),'[]'::jsonb) end,
   'parts',case when exists(select from completion c where c.family='part' and (not toeic.reportable(c.people)
       or not toeic.reportable(c.done_people) or not toeic.reportable(c.other_people))) then null else
     coalesce((select jsonb_agg(jsonb_build_object('label',label,'count',total,'complete',done) order by key)
       from completion c where c.family='part'),'[]'::jsonb) end
 )
 into response from totals t cross join people p cross join course_total ct;
 return response;
end
$$;

create function public.admin_operations(kind_filter text default 'all') returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 perform toeic.admin_required();
 if kind_filter not in ('all','course','word','story','news','question','test') or kind_filter is null then raise invalid_parameter_value; end if;
 return jsonb_build_object(
   'pending',(select count(*) from toeic.content_versions v join toeic.content c on c.id=v.content_id
     where v.status='in_review' and c.archived_at is null and not c.is_demo and kind_filter in ('all',v.kind::text)),
   'reports',(select count(*) from toeic.content_reports r left join toeic.content_versions v on v.id=r.version_id
     where r.status in ('open','in_review') and (kind_filter='all' or v.kind::text=kind_filter)),
   'media',(select count(*) from toeic.media_assets a join toeic.content_licenses l on l.id=a.license_id
     left join storage.buckets b on b.id=a.bucket
     where (b.id is null or b.public or l.valid_until<=statement_timestamp() or not exists(
       select from storage.objects o where o.bucket_id=a.bucket and o.name=a.object_key))
       and (kind_filter='all' or exists(select from toeic.version_media vm join toeic.content_versions v on v.id=vm.version_id
         where vm.asset_id=a.id and v.kind::text=kind_filter))),
   'news',(select count(*) from toeic.reading_contents r join toeic.content_versions v on v.id=r.version_id
     join toeic.content c on c.id=v.content_id join toeic.content_licenses l on l.id=r.license_id
     join toeic.content_sources s on s.id=l.source_id
     where kind_filter in ('all','news') and v.status='published' and v.withdrawn_at is null and c.archived_at is null
       and v.kind='news' and not c.is_demo and (l.valid_until<=statement_timestamp()+interval '30 days'
         or s.original_updated_on is null or s.reviewed_on is null or s.reviewed_on<current_date-90))
 );
end
$$;

create function public.admin_users(term text default '',page_offset integer default 0)
returns table(id uuid,display_name text,created_at timestamptz,suspended_at timestamptz,roles text[],scopes text[])
language plpgsql stable security definer set search_path='' as $$
begin
 perform toeic.admin_required();
 return query select p.id,p.display_name,p.created_at,p.suspended_at,
   array(select r.role::text from toeic.role_assignments r where r.profile_id=p.id order by r.role),
   array(select s.kind::text from toeic.editorial_scopes s where s.profile_id=p.id order by s.kind)
 from toeic.profiles p where coalesce(btrim(term),'')='' or strpos(lower(p.display_name),lower(left(btrim(term),100)))>0
   or p.id::text=btrim(term)
 order by p.created_at desc,p.id limit 25 offset least(24000,greatest(0,coalesce(page_offset,0)));
end
$$;

create function public.admin_access_change(target uuid,operation text,subject text,enabled boolean,note text)
returns void language plpgsql security definer set search_path='' as $$
declare old_state jsonb; new_state jsonb;
begin
 perform toeic.admin_required();
 if target=auth.uid() or enabled is null or coalesce(length(btrim(note)),0) not between 1 and 500
   then raise invalid_parameter_value; end if;
 perform pg_advisory_xact_lock(240014);
 perform toeic.admin_required();
 select jsonb_build_object('suspended',p.suspended_at is not null,
   'roles',array(select role from toeic.role_assignments where profile_id=target order by role),
   'scopes',array(select kind from toeic.editorial_scopes where profile_id=target order by kind))
 into old_state from toeic.profiles p where p.id=target for update;
 if not found then raise no_data_found; end if;
 if (operation='lock' and enabled or operation='role' and subject='admin' and not enabled)
    and toeic.is_audio_admin(target)
    and not exists(select from toeic.role_assignments r join toeic.profiles p on r.profile_id=p.id
      where r.role='admin' and p.suspended_at is null and p.id<>target)
 then raise check_violation; end if;
 case operation
   when 'role' then
     if subject is null or subject not in ('admin','editor','reviewer') then raise invalid_parameter_value; end if;
     if enabled then insert into toeic.role_assignments(profile_id,role,granted_by)
       values(target,subject::toeic.app_role,auth.uid()) on conflict do nothing;
     else delete from toeic.role_assignments where profile_id=target and role=subject::toeic.app_role; end if;
   when 'scope' then
     if subject is null or subject not in ('course','word','question','story','news','test','score_table','passage')
        then raise invalid_parameter_value; end if;
     if enabled then insert into toeic.editorial_scopes values(target,subject::toeic.content_kind) on conflict do nothing;
     else delete from toeic.editorial_scopes where profile_id=target and kind=subject::toeic.content_kind; end if;
   when 'lock' then update toeic.profiles set suspended_at=case when enabled then coalesce(suspended_at,statement_timestamp()) end where id=target;
   else raise invalid_parameter_value;
 end case;
 select jsonb_build_object('suspended',p.suspended_at is not null,
   'roles',array(select role from toeic.role_assignments where profile_id=target order by role),
   'scopes',array(select kind from toeic.editorial_scopes where profile_id=target order by kind))
 into new_state from toeic.profiles p where p.id=target;
 if old_state is distinct from new_state then
   insert into toeic.audit_logs(actor_id,action,entity_type,entity_id,reason,changes)
   values(auth.uid(),'admin.'||operation,'profile',target,btrim(note),jsonb_build_object('before',old_state,'after',new_state));
 end if;
end$$;

create function public.admin_content(kind_filter text default 'all',status_filter text default '',page_offset integer default 0)
returns table(id uuid,root uuid,title text,kind text,revision integer,status text,demo boolean,needs_rights_review boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 perform toeic.admin_required();
 return query select v.id,c.id,v.title,v.kind::text,v.revision,
   case when c.archived_at is not null then 'archived' else v.status::text end,c.is_demo,
   coalesce(v.kind='news' and (l.valid_until<=statement_timestamp()+interval '30 days'
     or s.original_updated_on is null or s.reviewed_on is null or s.reviewed_on<current_date-90),false)
 from toeic.content_versions v join toeic.content c on c.id=v.content_id
 left join toeic.reading_contents r on r.version_id=v.id
 left join toeic.content_licenses l on l.id=r.license_id left join toeic.content_sources s on s.id=l.source_id
 where kind_filter in ('all',v.kind::text)
   and (status_filter='' or status_filter=case when c.archived_at is not null then 'archived' else v.status::text end)
 order by (v.status='in_review' and c.archived_at is null) desc,v.published_at desc nulls last,v.id
 limit 25 offset least(24000,greatest(0,coalesce(page_offset,0)));
end
$$;

create function public.admin_reports(page_offset integer default 0)
returns table(id uuid,category text,details text,status text,created_at timestamptz,version_id uuid,asset_id uuid)
language plpgsql stable security definer set search_path='' as $$
begin
 perform toeic.admin_required();
 return query select r.id,r.category,r.details,r.status::text,r.created_at,r.version_id,r.asset_id
 from toeic.content_reports r order by (r.status in ('open','in_review')) desc,r.created_at desc,r.id
 limit 25 offset least(24000,greatest(0,coalesce(page_offset,0)));
end
$$;
create function public.admin_update_report(target uuid,new_status text,note text) returns void
language plpgsql security definer set search_path='' as $$
declare prior toeic.report_status;
begin
 perform toeic.admin_required();
 if new_status is null or new_status not in ('open','in_review','resolved','dismissed')
   or coalesce(length(btrim(note)),0) not between 1 and 500 then raise invalid_parameter_value; end if;
 select status into prior from toeic.content_reports where id=target for update;
 if not found then raise no_data_found; end if;
 if prior::text=new_status then return; end if;
 update toeic.content_reports set status=new_status::toeic.report_status,assigned_to=auth.uid(),
   resolved_at=case when new_status in ('resolved','dismissed') then statement_timestamp() end where id=target;
 insert into toeic.audit_logs(actor_id,action,entity_type,entity_id,reason,changes)
 values(auth.uid(),'admin.report','report',target,btrim(note),jsonb_build_object('before',prior,'after',new_status));
end$$;

create function public.report_content(target uuid,category_text text,details_text text) returns uuid
language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if not toeic.active_owner(auth.uid()) then raise insufficient_privilege; end if;
 if category_text is null or category_text not in ('content','media','rights')
   or coalesce(length(btrim(details_text)),0) not between 5 and 1000 then raise invalid_parameter_value; end if;
 if not exists(select from toeic.content_versions v where v.id=target and v.status='published' and toeic.visible_version(v.id))
   then raise no_data_found; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 if (select count(*) from toeic.content_reports where reporter_id=auth.uid() and created_at>statement_timestamp()-interval '1 day')>=10
   then raise check_violation; end if;
 insert into toeic.content_reports(version_id,reporter_id,category,details)
 values(target,auth.uid(),category_text,btrim(details_text)) returning id into result;
 return result;
end$$;

create table toeic.source_registry (
  source_id uuid primary key references toeic.content_sources(id),
  family uuid not null,
  revision integer not null check(revision>0),
  previous uuid unique references toeic.content_sources(id),
  archived_at timestamptz,
  unique(family,revision)
);
alter table toeic.source_registry enable row level security;

create function public.admin_sources(page_offset integer default 0)
returns table(id uuid,license_id uuid,publisher text,author text,url text,rights text,attribution text,usage text,
  expires timestamptz,revision integer,archived boolean,posted date,updated date,reviewed date)
language plpgsql stable security definer set search_path='' as $$
begin
 perform toeic.admin_required();
 return query select s.id,l.id,s.publisher,s.author,s.original_url,l.rights_code,l.attribution,l.usage_mode,
   l.valid_until,coalesce(reg.revision,1),reg.archived_at is not null,
   s.original_published_on,s.original_updated_on,s.reviewed_on
 from toeic.content_sources s left join toeic.content_licenses l on l.source_id=s.id
   left join toeic.source_registry reg on reg.source_id=s.id
 order by s.reviewed_on desc nulls last,s.id,l.id
 limit 25 offset least(24000,greatest(0,coalesce(page_offset,0)));
end$$;

create function public.admin_save_source(payload jsonb,previous uuid default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare id uuid; license uuid; family_id uuid; n integer; href text; mode_text text:=payload->>'usage';
begin
 perform toeic.admin_required();
 href:=nullif(btrim(payload->>'url'),'');
 if coalesce(length(btrim(payload->>'publisher')),0) not between 1 and 180
   or coalesce(length(payload->>'author'),0)>180 or coalesce(length(btrim(payload->>'rights')),0) not between 1 and 180
   or coalesce(length(btrim(payload->>'attribution')),0) not between 1 and 500
   or mode_text is null or mode_text not in ('full','excerpt','link_only')
   or (mode_text='link_only' and href is null)
   or nullif(payload->>'updated','')::date<nullif(payload->>'posted','')::date
   or (href is not null and (length(href)>2048 or href !~* '^https?://[a-z0-9][^[:space:]\\]*$'
     or split_part(split_part(split_part(split_part(href,'://',2),'/',1),'?',1),'#',1) like '%@%'))
   then raise invalid_parameter_value; end if;
 id:=gen_random_uuid(); family_id:=id; n:=1;
 if previous is not null then
   perform pg_advisory_xact_lock(hashtextextended(previous::text,240014));
   if not exists(select from toeic.content_sources where content_sources.id=previous) or exists(
     select from toeic.source_registry r where r.source_id=admin_save_source.previous and r.archived_at is not null)
     then raise no_data_found; end if;
   if exists(select from toeic.source_registry r where r.previous=admin_save_source.previous) then raise unique_violation; end if;
   select coalesce(r.family,admin_save_source.previous),coalesce(r.revision,1)+1 into family_id,n
   from toeic.content_sources c left join toeic.source_registry r on r.source_id=c.id where c.id=admin_save_source.previous;
 end if;
 insert into toeic.content_sources(id,publisher,author,original_url,original_published_on,original_updated_on,reviewed_on)
 values(id,btrim(payload->>'publisher'),nullif(btrim(payload->>'author'),''),href,
   nullif(payload->>'posted','')::date,nullif(payload->>'updated','')::date,current_date);
 insert into toeic.content_licenses(source_id,rights_code,attribution,usage_mode,valid_until)
 values(id,btrim(payload->>'rights'),btrim(payload->>'attribution'),mode_text,nullif(payload->>'expires','')::timestamptz)
 returning content_licenses.id into license;
 insert into toeic.source_registry values(id,family_id,n,previous,null);
 insert into toeic.audit_logs(actor_id,action,entity_type,entity_id,changes)
 values(auth.uid(),'admin.source.version','source',id,jsonb_build_object('before',previous,'after',
   jsonb_build_object('revision',n,'license',license,'usage',mode_text)));
 return license;
end$$;

create function public.admin_archive_source(target uuid,note text) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform toeic.admin_required();
 if coalesce(length(btrim(note)),0) not between 1 and 500 then raise invalid_parameter_value; end if;
 if not exists(select from toeic.content_sources where id=target) then raise no_data_found; end if;
 perform pg_advisory_xact_lock(hashtextextended(target::text,240014));
 insert into toeic.source_registry(source_id,family,revision,archived_at) values(target,target,1,statement_timestamp())
 on conflict(source_id) do update set archived_at=excluded.archived_at where toeic.source_registry.archived_at is null;
 if found then insert into toeic.audit_logs(actor_id,action,entity_type,entity_id,reason,changes)
 values(auth.uid(),'admin.source.archive','source',target,btrim(note),jsonb_build_object('before',false,'after',true)); end if;
end$$;

create function public.admin_attach_license(target uuid,license uuid,note text) returns void
language plpgsql security definer set search_path='' as $$
declare v toeic.content_versions%rowtype; l toeic.content_licenses%rowtype; old_license uuid;
 paragraphs integer; body_length integer;
begin
 perform toeic.admin_required();
 if coalesce(length(btrim(note)),0) not between 1 and 500 then raise invalid_parameter_value; end if;
 select * into v from toeic.content_versions where id=target for update;
 if not found or v.status<>'draft' or not exists(
   select from toeic.content c where c.id=v.content_id and c.archived_at is null
 ) then raise no_data_found; end if;
 select lc.* into l from toeic.content_licenses lc left join toeic.source_registry r on r.source_id=lc.source_id
 where lc.id=license and r.archived_at is null and (lc.valid_until is null or lc.valid_until>statement_timestamp());
 if not found or (v.kind not in ('story','news') and l.usage_mode<>'full') then raise invalid_parameter_value; end if;
 case v.kind
  when 'story','news' then
   if v.kind='news' and not exists(select from toeic.content_sources s where s.id=l.source_id
     and nullif(btrim(s.author),'') is not null and s.original_url is not null
     and s.original_published_on is not null and s.original_updated_on is not null and s.reviewed_on is not null)
     then raise invalid_parameter_value; end if;
   select count(*),coalesce(sum(length(body))+greatest(count(*)-1,0),0) into paragraphs,body_length
     from toeic.reading_sections where version_id=target;
   if (l.usage_mode='link_only')<>(paragraphs=0) or (l.usage_mode='excerpt' and body_length>1200)
     or (l.usage_mode='link_only' and exists(select from toeic.reading_questions where version_id=target))
     then raise invalid_parameter_value; end if;
   select license_id into old_license from toeic.reading_contents where version_id=target;
   update toeic.reading_contents set license_id=license where version_id=target;
  when 'question' then
   select license_id into old_license from toeic.question_versions where version_id=target;
   update toeic.question_versions set license_id=license where version_id=target;
  when 'word' then
   select license_id into old_license from toeic.vocabulary_entries where version_id=target;
   update toeic.vocabulary_entries set license_id=license where version_id=target;
  when 'passage' then
   select license_id into old_license from toeic.passage_versions where version_id=target;
   update toeic.passage_versions set license_id=license where version_id=target;
  when 'score_table' then
   select license_id into old_license from toeic.score_table_versions where version_id=target;
   update toeic.score_table_versions set license_id=license where version_id=target;
  else raise invalid_parameter_value;
 end case;
 if not found then raise no_data_found; end if;
 if old_license is distinct from license then insert into toeic.audit_logs(actor_id,action,entity_type,entity_id,reason,changes)
 values(auth.uid(),'admin.license.attach','revision',target,btrim(note),
   jsonb_build_object('before',old_license,'after',license)); end if;
end$$;

create function public.admin_media_issues(page_offset integer default 0, issues_only boolean default true)
returns table(id uuid,mime text,issue text,bytes bigint,rights text)
language plpgsql stable security definer set search_path='' as $$
begin
 perform toeic.admin_required();
 return query
 select a.id,a.mime_type,state.problem,a.size_bytes,l.rights_code
 from toeic.media_assets a left join storage.buckets b on b.id=a.bucket
 join toeic.content_licenses l on l.id=a.license_id
 cross join lateral (select case when b.id is null or b.public then 'bucket'
   when l.valid_until<=statement_timestamp() then 'rights'
   when not exists(select from storage.objects o where o.bucket_id=a.bucket and o.name=a.object_key)
     then 'missing' else 'available' end problem) state
 where not issues_only or state.problem<>'available'
 order by (state.problem<>'available') desc,a.id limit 25 offset least(24000,greatest(0,coalesce(page_offset,0)));
end$$;

create function toeic.audit_content_metadata() returns trigger
language plpgsql security definer set search_path='' as $$
declare before_meta jsonb; after_meta jsonb;
begin
 if auth.uid() is null then return new; end if;
 if tg_table_name='content_versions' then
   before_meta:=jsonb_build_object('status',old.status,'title',old.title,'reviewer',old.reviewer_id,'withdrawnAt',old.withdrawn_at);
   after_meta:=jsonb_build_object('status',new.status,'title',new.title,'reviewer',new.reviewer_id,'withdrawnAt',new.withdrawn_at);
 else
   before_meta:=jsonb_build_object('archivedAt',old.archived_at);
   after_meta:=jsonb_build_object('archivedAt',new.archived_at);
 end if;
 if before_meta is distinct from after_meta then
   insert into toeic.audit_logs(actor_id,action,entity_type,entity_id,changes)
   values(auth.uid(),'metadata.change',case when tg_table_name='content' then 'content' else 'revision' end,new.id,
     jsonb_build_object('before',before_meta,'after',after_meta));
 end if;
 return new;
end$$;
create trigger audit_content_status after update on toeic.content for each row execute function toeic.audit_content_metadata();
create trigger audit_revision_status after update on toeic.content_versions for each row execute function toeic.audit_content_metadata();

create function public.admin_audit(action_filter text default '',page_offset integer default 0)
returns table(id bigint,actor_id uuid,action text,entity_type text,entity_id uuid,reason text,changes jsonb,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 perform toeic.admin_required();
 return query select l.id,l.actor_id,l.action,l.entity_type,l.entity_id,l.reason,
   l.changes-'snapshot',l.created_at from toeic.audit_logs l
 where coalesce(action_filter,'')='' or l.action=action_filter
 order by l.created_at desc,l.id desc limit 25 offset least(24000,greatest(0,coalesce(page_offset,0)));
end$$;

-- Acquire the same lock for the legacy role endpoint, preserve its RPC contract
-- and keep an audit record before/after.
create or replace function public.manage_account_role(actor uuid,target uuid,assigned text,enabled boolean,reason text)
returns void language plpgsql security definer set search_path='' as $$
declare old_roles text[]; new_roles text[];
begin
 perform pg_advisory_xact_lock(240014);
 if not toeic.is_audio_admin(actor) then raise insufficient_privilege; end if;
 if actor=target or assigned is null or assigned not in ('editor','reviewer','admin') or enabled is null
   or coalesce(length(trim(reason)),0) not between 1 and 500 then raise invalid_parameter_value; end if;
 select array(select role::text from toeic.role_assignments where profile_id=target order by role) into old_roles;
 if enabled then
   insert into toeic.role_assignments(profile_id,role,granted_by) values(target,assigned::toeic.app_role,actor) on conflict do nothing;
 else delete from toeic.role_assignments where profile_id=target and role=assigned::toeic.app_role; end if;
 if found then
   select array(select role::text from toeic.role_assignments where profile_id=target order by role) into new_roles;
   insert into toeic.audit_logs(actor_id,action,entity_type,entity_id,reason,changes)
   values(actor,'role.change','profile',target,reason,jsonb_build_object('role',assigned,'enabled',enabled,'before',old_roles,'after',new_roles));
 end if;
end$$;

revoke all on function toeic.admin_required(),toeic.reportable(bigint),toeic.audit_content_metadata() from public,anon,authenticated;
revoke all on function public.admin_metrics(integer,text,text),public.admin_operations(text),public.admin_users(text,integer),
 public.admin_access_change(uuid,text,text,boolean,text),public.admin_content(text,text,integer),public.admin_reports(integer),
 public.admin_update_report(uuid,text,text),public.report_content(uuid,text,text),public.admin_sources(integer),
 public.admin_save_source(jsonb,uuid),public.admin_archive_source(uuid,text),public.admin_attach_license(uuid,uuid,text),
 public.admin_media_issues(integer,boolean),public.admin_audit(text,integer) from public,anon,authenticated;
grant execute on function public.admin_metrics(integer,text,text),public.admin_operations(text),public.admin_users(text,integer),
 public.admin_access_change(uuid,text,text,boolean,text),public.admin_content(text,text,integer),public.admin_reports(integer),
 public.admin_update_report(uuid,text,text),public.report_content(uuid,text,text),public.admin_sources(integer),
 public.admin_save_source(jsonb,uuid),public.admin_archive_source(uuid,text),public.admin_attach_license(uuid,uuid,text),
 public.admin_media_issues(integer,boolean),public.admin_audit(text,integer) to authenticated;

alter function public.course_transition(uuid,text,text) rename to course_transition_14_internal;
revoke all on function public.course_transition_14_internal(uuid,text,text) from public,anon,authenticated;
create function public.course_transition(target uuid,operation text,note text default null)
returns void language plpgsql security definer set search_path='' as $$
declare prior jsonb; updated jsonb;
begin
 if not toeic.active_owner(auth.uid()) then raise insufficient_privilege; end if;
 if operation<>'submit' and coalesce(length(btrim(note)),0) not between 1 and 500
   then raise invalid_parameter_value; end if;
 select jsonb_build_object('status',v.status,'reviewer',v.reviewer_id) into prior
 from toeic.content_versions v where id=target for update;
 perform public.course_transition_14_internal(target,operation,note);
 select jsonb_build_object('status',v.status,'reviewer',v.reviewer_id) into updated
 from toeic.content_versions v where id=target;
 insert into toeic.audit_logs(actor_id,action,entity_type,entity_id,reason,changes)
 values(auth.uid(),'admin.workflow.course.'||operation,'revision',target,nullif(btrim(note),''),
   jsonb_build_object('before',prior,'after',updated));
end$$;
revoke all on function public.course_transition(uuid,text,text) from public,anon,authenticated;
grant execute on function public.course_transition(uuid,text,text) to authenticated;

alter function public.reading_transition(uuid,text,text) rename to reading_transition_14_internal;
revoke all on function public.reading_transition_14_internal(uuid,text,text) from public,anon,authenticated;
create function public.reading_transition(target uuid,operation text,note text default null)
returns void language plpgsql security definer set search_path='' as $$
declare prior jsonb; updated jsonb;
begin
 if not toeic.active_owner(auth.uid()) then raise insufficient_privilege; end if;
 if operation<>'submit' and coalesce(length(btrim(note)),0) not between 1 and 500
   then raise invalid_parameter_value; end if;
 select jsonb_build_object('status',v.status,'reviewer',v.reviewer_id,
   'approvedBy',(select reviewer_id from toeic.reading_approvals where version_id=v.id)) into prior
 from toeic.content_versions v where id=target for update;
 perform public.reading_transition_14_internal(target,operation,note);
 select jsonb_build_object('status',v.status,'reviewer',v.reviewer_id,
   'approvedBy',(select reviewer_id from toeic.reading_approvals where version_id=v.id)) into updated
 from toeic.content_versions v where id=target;
 insert into toeic.audit_logs(actor_id,action,entity_type,entity_id,reason,changes)
 values(auth.uid(),'admin.workflow.reading.'||operation,'revision',target,nullif(btrim(note),''),
   jsonb_build_object('before',prior,'after',updated));
end$$;
revoke all on function public.reading_transition(uuid,text,text) from public,anon,authenticated;
grant execute on function public.reading_transition(uuid,text,text) to authenticated;

alter function public.question_transition(uuid,text,text) rename to question_transition_14_internal;
revoke all on function public.question_transition_14_internal(uuid,text,text) from public,anon,authenticated;
create function public.question_transition(target uuid,operation text,note text default null)
returns void language plpgsql security definer set search_path='' as $$
declare prior jsonb; updated jsonb;
begin
 if not toeic.active_owner(auth.uid()) then raise insufficient_privilege; end if;
 if operation<>'submit' and coalesce(length(btrim(note)),0) not between 1 and 500
   then raise invalid_parameter_value; end if;
 select jsonb_build_object('status',v.status,'reviewer',v.reviewer_id) into prior
 from toeic.content_versions v where id=target for update;
 perform public.question_transition_14_internal(target,operation,note);
 select jsonb_build_object('status',v.status,'reviewer',v.reviewer_id) into updated
 from toeic.content_versions v where id=target;
 insert into toeic.audit_logs(actor_id,action,entity_type,entity_id,reason,changes)
 values(auth.uid(),'admin.workflow.question.'||operation,'revision',target,nullif(btrim(note),''),
   jsonb_build_object('before',prior,'after',updated));
end$$;
revoke all on function public.question_transition(uuid,text,text) from public,anon,authenticated;
grant execute on function public.question_transition(uuid,text,text) to authenticated;

alter function public.exam_transition(uuid,text,text) rename to exam_transition_14_internal;
revoke all on function public.exam_transition_14_internal(uuid,text,text) from public,anon,authenticated;
create function public.exam_transition(target uuid,operation text,note text default null)
returns void language plpgsql security definer set search_path='' as $$
declare prior jsonb; updated jsonb;
begin
 if not toeic.active_owner(auth.uid()) then raise insufficient_privilege; end if;
 if operation<>'submit' and coalesce(length(btrim(note)),0) not between 1 and 500
   then raise invalid_parameter_value; end if;
 select jsonb_build_object('status',v.status,'reviewer',v.reviewer_id) into prior
 from toeic.content_versions v where id=target for update;
 perform public.exam_transition_14_internal(target,operation,note);
 select jsonb_build_object('status',v.status,'reviewer',v.reviewer_id) into updated
 from toeic.content_versions v where id=target;
 insert into toeic.audit_logs(actor_id,action,entity_type,entity_id,reason,changes)
 values(auth.uid(),'admin.workflow.exam.'||operation,'revision',target,nullif(btrim(note),''),
   jsonb_build_object('before',prior,'after',updated));
end$$;
revoke all on function public.exam_transition(uuid,text,text) from public,anon,authenticated;
grant execute on function public.exam_transition(uuid,text,text) to authenticated;

-- Retain an auditable fingerprint of draft data without copying answer keys
-- or article bodies into the administrative log.
create function toeic.draft_audit_state(target uuid) returns jsonb
language sql stable set search_path='' as $$
 select jsonb_build_object('title',v.title,'revision',v.revision,'kind',v.kind,'fingerprint',(
   select md5(coalesce(string_agg(item,',' order by item),''))
   from (
     select 'course_versions:'||to_jsonb(t)::text item from toeic.course_versions t where t.version_id=target
     union all
     select 'course_modules:'||to_jsonb(t)::text item from toeic.course_modules t where t.version_id=target
     union all
     select 'lessons:'||to_jsonb(t)::text item from toeic.lessons t where t.version_id=target
     union all
     select 'lesson_activities:'||to_jsonb(t)::text item from toeic.lesson_activities t where t.version_id=target
     union all
     select 'reading_contents:'||to_jsonb(t)::text item from toeic.reading_contents t where t.version_id=target
     union all
     select 'reading_sections:'||to_jsonb(t)::text item from toeic.reading_sections t where t.version_id=target
     union all
     select 'reading_marks:'||to_jsonb(t)::text item from toeic.reading_marks t where t.version_id=target
     union all
     select 'reading_questions:'||to_jsonb(t)::text item from toeic.reading_questions t where t.version_id=target
     union all
     select 'question_versions:'||to_jsonb(t)::text item from toeic.question_versions t where t.version_id=target
     union all
     select 'choices:'||to_jsonb(t)::text item from toeic.choices t where t.version_id=target
     union all
     select 'version_media:'||to_jsonb(t)::text item from toeic.version_media t where t.version_id=target
     union all
     select 'question_words:'||to_jsonb(t)::text item from toeic.question_words t where t.version_id=target
     union all
     select 'test_forms:'||to_jsonb(t)::text item from toeic.test_forms t where t.version_id=target
     union all
     select 'test_items:'||to_jsonb(t)::text item from toeic.test_items t where t.version_id=target
     union all
     select 'test_sections:'||to_jsonb(t)::text item from toeic.test_sections t where t.version_id=target
     union all
     select 'score_table_versions:'||to_jsonb(t)::text item from toeic.score_table_versions t where t.version_id=target
     union all
     select 'score_bands:'||to_jsonb(t)::text item from toeic.score_bands t where t.version_id=target
   ) draft
 )) from toeic.content_versions v where v.id=target
$$;
revoke all on function toeic.draft_audit_state(uuid) from public,anon,authenticated;

alter function public.save_course_draft(uuid,jsonb) rename to save_course_draft_14_internal;
revoke all on function public.save_course_draft_14_internal(uuid,jsonb) from public,anon,authenticated;
create function public.save_course_draft(target uuid,payload jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare prior jsonb; updated jsonb; result uuid;
begin
 if not toeic.active_owner(auth.uid()) then raise insufficient_privilege; end if;
 if target is not null then
   perform 1 from toeic.content_versions where id=target and author_id=auth.uid() for update;
   if not found then raise insufficient_privilege; end if;
   prior:=toeic.draft_audit_state(target);
 end if;
 result:=public.save_course_draft_14_internal(target,payload);
 updated:=toeic.draft_audit_state(result);
 if updated is distinct from prior then
   insert into toeic.audit_logs(actor_id,action,entity_type,entity_id,changes)
   values(auth.uid(),'admin.draft.save','revision',result,jsonb_build_object('before',prior,'after',updated));
 end if;
 return result;
end$$;
revoke all on function public.save_course_draft(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.save_course_draft(uuid,jsonb) to authenticated;

alter function public.reading_edit(uuid,jsonb) rename to reading_edit_14_internal;
revoke all on function public.reading_edit_14_internal(uuid,jsonb) from public,anon,authenticated;
create function public.reading_edit(target uuid,payload jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare prior jsonb; updated jsonb; result uuid;
begin
 if not toeic.active_owner(auth.uid()) then raise insufficient_privilege; end if;
 if target is not null then
   perform 1 from toeic.content_versions where id=target and author_id=auth.uid() for update;
   if not found then raise insufficient_privilege; end if;
   prior:=toeic.draft_audit_state(target);
 end if;
 result:=public.reading_edit_14_internal(target,payload);
 updated:=toeic.draft_audit_state(result);
 if updated is distinct from prior then
   insert into toeic.audit_logs(actor_id,action,entity_type,entity_id,changes)
   values(auth.uid(),'admin.draft.save','revision',result,jsonb_build_object('before',prior,'after',updated));
 end if;
 return result;
end$$;
revoke all on function public.reading_edit(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.reading_edit(uuid,jsonb) to authenticated;

alter function public.save_question_draft(uuid,jsonb) rename to save_question_draft_14_internal;
revoke all on function public.save_question_draft_14_internal(uuid,jsonb) from public,anon,authenticated;
create function public.save_question_draft(target uuid,payload jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare prior jsonb; updated jsonb; result uuid;
begin
 if not toeic.active_owner(auth.uid()) then raise insufficient_privilege; end if;
 if target is not null then
   perform 1 from toeic.content_versions where id=target and author_id=auth.uid() for update;
   if not found then raise insufficient_privilege; end if;
   prior:=toeic.draft_audit_state(target);
 end if;
 result:=public.save_question_draft_14_internal(target,payload);
 updated:=toeic.draft_audit_state(result);
 if updated is distinct from prior then
   insert into toeic.audit_logs(actor_id,action,entity_type,entity_id,changes)
   values(auth.uid(),'admin.draft.save','revision',result,jsonb_build_object('before',prior,'after',updated));
 end if;
 return result;
end$$;
revoke all on function public.save_question_draft(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.save_question_draft(uuid,jsonb) to authenticated;

alter function public.save_exam_draft(uuid,text,text,text,uuid,jsonb) rename to save_exam_draft_14_internal;
revoke all on function public.save_exam_draft_14_internal(uuid,text,text,text,uuid,jsonb) from public,anon,authenticated;
create function public.save_exam_draft(target uuid,kind_name text,title_text text,slug_text text,previous uuid,config jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare prior jsonb; updated jsonb; result uuid;
begin
 if not toeic.active_owner(auth.uid()) then raise insufficient_privilege; end if;
 if target is not null then
   perform 1 from toeic.content_versions where id=target and author_id=auth.uid() for update;
   if not found then raise insufficient_privilege; end if;
   prior:=toeic.draft_audit_state(target);
 end if;
 result:=public.save_exam_draft_14_internal(target,kind_name,title_text,slug_text,previous,config);
 updated:=toeic.draft_audit_state(result);
 if updated is distinct from prior then
   insert into toeic.audit_logs(actor_id,action,entity_type,entity_id,changes)
   values(auth.uid(),'admin.draft.save','revision',result,jsonb_build_object('before',prior,'after',updated));
 end if;
 return result;
end$$;
revoke all on function public.save_exam_draft(uuid,text,text,text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.save_exam_draft(uuid,text,text,text,uuid,jsonb) to authenticated;
commit;
