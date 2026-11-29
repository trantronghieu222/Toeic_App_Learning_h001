begin;
alter table toeic.test_forms add column resume_grace_seconds integer check(resume_grace_seconds between 30 and 7200),
  add column show_explanations boolean not null default false;
alter table toeic.score_table_versions add column listening_total smallint not null default 100 check(listening_total between 1 and 100),
  add column reading_total smallint not null default 100 check(reading_total between 1 and 100);
alter table toeic.attempt_results add column applied_score_version uuid references toeic.score_table_versions(version_id);

create table toeic.exam_runtime (
  attempt_id uuid primary key references toeic.attempts(id),
  last_seen timestamptz not null,
  hidden_at timestamptz
);
alter table toeic.exam_runtime enable row level security;

create function toeic.exam_visible(target uuid) returns boolean
language sql stable set search_path='' as $$
  select exists(select from toeic.attempts a join toeic.content_versions v on v.id=a.test_version_id
    join toeic.content c on c.id=v.content_id left join toeic.exam_runtime r on r.attempt_id=a.id
    where a.id=target and toeic.active_owner(a.profile_id) and r.hidden_at is null
    and (a.mode not in ('mini','mock') or c.archived_at is null and v.withdrawn_at is null))
$$;
create function toeic.exam_expired(target uuid, instant timestamptz) returns boolean
language sql stable set search_path='' as $$
  select coalesce(a.deadline_at<=instant,false)
    or coalesce(f.resume_grace_seconds is not null and r.last_seen + make_interval(secs=>f.resume_grace_seconds)<=instant,false)
  from toeic.attempts a join toeic.test_forms f on f.version_id=a.test_version_id
    left join toeic.exam_runtime r on r.attempt_id=a.id where a.id=target
$$;

create function toeic.exam_section_open(target uuid, section_name text, instant timestamptz) returns boolean
language sql stable set search_path='' as $$
  select exists(select from toeic.attempts a
    join toeic.test_sections s on s.version_id=a.test_version_id and s.section=section_name
    left join toeic.test_sections first on first.version_id=a.test_version_id and first.section='listening'
    where a.id=target and a.status='in_progress' and not toeic.exam_expired(target,instant)
      and (not exists(select from toeic.exam_runtime where attempt_id=target) or (
        instant>=a.started_at+make_interval(secs=>case when section_name='reading' then coalesce(first.duration_seconds,0) else 0 end)
        and instant<a.started_at+make_interval(secs=>s.duration_seconds+
          case when section_name='reading' then coalesce(first.duration_seconds,0) else 0 end))))
$$;

-- Check the window in the database, including callers of the legacy Listening RPC.
create function toeic.guard_exam_window() returns trigger language plpgsql set search_path='' as $$
declare section_name text; question uuid;
begin
  if not exists(select from toeic.exam_runtime r where r.attempt_id=new.attempt_id) then return new; end if;
  select i.section,i.question_version_id into section_name,question from toeic.test_items i
    where i.version_id=new.test_version_id and i.position=new.position;
  if not toeic.exam_visible(new.attempt_id) or not toeic.available_exam_question(question) or not toeic.exam_section_open(new.attempt_id,section_name,clock_timestamp())
    then raise check_violation; end if;
  return new;
end
$$;
-- The existing response_lifecycle trigger obtains the attempt row lock first.
create trigger zz_exam_response_window before insert or update on toeic.responses
  for each row execute function toeic.guard_exam_window();

create or replace function toeic.active_listening_attempt(target uuid) returns boolean
language sql stable set search_path='' as $$
  select toeic.exam_visible(target) and toeic.exam_section_open(target,'listening',statement_timestamp())
$$;

create function toeic.available_exam_question(target uuid) returns boolean
language sql stable set search_path='' as $$
  select exists(select from toeic.content_versions v
    where v.id=target and v.kind='question' and v.status='published' and toeic.visible_version(v.id))
$$;

create function public.exam_catalog()
returns table(id uuid,title text,revision integer,mode toeic.attempt_mode,duration_seconds integer,item_count bigint)
language sql stable security definer set search_path='' as $$
  select v.id,v.title,v.revision,f.mode,f.duration_seconds,(select count(*) from toeic.test_items where version_id=v.id)
  from toeic.test_forms f join toeic.content_versions v on v.id=f.version_id
  where toeic.active_owner(auth.uid()) and v.status='published' and f.mode in ('mini','mock')
    and f.duration_seconds is not null and toeic.visible_version(v.id)
    and not exists(select from toeic.content_versions newer where newer.content_id=v.content_id and newer.revision>v.revision
      and newer.status='published' and newer.withdrawn_at is null and newer.published_at<=statement_timestamp())
  order by v.published_at desc,v.id limit 50
$$;

create function public.start_exam(target uuid, request_key uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare f toeic.test_forms%rowtype; saved toeic.attempts%rowtype; started_instant timestamptz; result uuid;
begin
  if not toeic.active_owner(auth.uid()) then raise insufficient_privilege; end if;
  if request_key is null then raise invalid_parameter_value; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||request_key::text,0));
  select * into saved from toeic.attempts where profile_id=auth.uid() and start_key=request_key;
  if found then
    if saved.test_version_id<>target then raise unique_violation; end if;
    if not toeic.exam_visible(saved.id) then raise no_data_found; end if;
    return saved.id;
  end if;
  select forms.* into f from toeic.test_forms forms join toeic.content_versions v on v.id=forms.version_id
    join toeic.content c on c.id=v.content_id where v.id=target and v.status='published'
      and forms.mode in ('mini','mock') and forms.duration_seconds is not null and toeic.visible_version(v.id)
    for share of c,v;
  if not found then raise no_data_found; end if;
  if (select coalesce(sum(s.duration_seconds),0) from toeic.test_sections s where s.version_id=target)<>f.duration_seconds
    or exists(select from toeic.test_items i where i.version_id=target and not toeic.available_exam_question(i.question_version_id))
    then raise check_violation; end if;
  started_instant:=clock_timestamp();
  insert into toeic.attempts(profile_id,test_version_id,mode,started_at,deadline_at,start_key)
    values(auth.uid(),target,f.mode,started_instant,started_instant+make_interval(secs=>f.duration_seconds),request_key) returning id into result;
  insert into toeic.exam_runtime values(result,started_instant,null);
  return result;
end
$$;

create function toeic.finalize_exam(target uuid, request_submit boolean) returns toeic.attempt_status
language plpgsql security definer set search_path='' as $$
declare a toeic.attempts%rowtype; instant timestamptz; applied uuid; ls smallint; rs smallint;
  good integer; bad integer; blank integer; listening_good integer; reading_good integer;
begin
  select * into a from toeic.attempts where id=target for update;
  if not found then raise no_data_found; end if;
  if a.status<>'in_progress' then return a.status; end if;
  instant:=clock_timestamp();
  if toeic.exam_expired(target,instant) then a.status:='timed_out';
  elsif request_submit then a.status:='submitted';
  else return a.status; end if;
  select count(*) filter(where c.is_correct),count(*) filter(where r.choice_id is not null and not c.is_correct),
    count(*) filter(where r.choice_id is null),count(*) filter(where i.section='listening' and c.is_correct),
    count(*) filter(where i.section='reading' and c.is_correct)
  into good,bad,blank,listening_good,reading_good
  from toeic.test_items i left join toeic.responses r on r.attempt_id=target and r.position=i.position
    left join toeic.choices c on c.id=r.choice_id and c.version_id=i.question_version_id where i.version_id=a.test_version_id;
  select st.version_id,lb.scaled_score,rb.scaled_score into applied,ls,rs
  from toeic.test_forms f join toeic.score_table_versions st on st.version_id=f.score_table_version_id
    join toeic.content_versions v on v.id=st.version_id join toeic.content_licenses l on l.id=st.license_id
    join toeic.score_bands lb on lb.version_id=st.version_id and lb.section='listening' and lb.raw_correct=listening_good
    join toeic.score_bands rb on rb.version_id=st.version_id and rb.section='reading' and rb.raw_correct=reading_good
  where f.version_id=a.test_version_id and v.status='published' and v.published_at<=a.started_at
    and v.withdrawn_at is null and toeic.visible_version(v.id) and l.usage_mode='full'
    and st.effective_on<=(a.started_at at time zone 'UTC')::date
    and st.listening_total=(select count(*) from toeic.test_items where version_id=f.version_id and section='listening')
    and st.reading_total=(select count(*) from toeic.test_items where version_id=f.version_id and section='reading');
  update toeic.attempts set status=a.status,closed_at=instant where id=target;
  insert into toeic.attempt_results(attempt_id,correct_count,incorrect_count,omitted_count,estimated_listening,estimated_reading,applied_score_version)
    values(target,good,bad,blank,ls,rs,applied) on conflict do nothing;
  return a.status;
end
$$;

create function public.finish_exam(target uuid, submit boolean default true) returns text
language plpgsql security definer set search_path='' as $$
begin
  if not toeic.exam_visible(target) then raise no_data_found; end if;
  perform 1 from toeic.attempts where id=target for update;
  if not toeic.exam_visible(target) then raise no_data_found; end if;
  return toeic.finalize_exam(target,coalesce(submit,false))::text;
end
$$;

create function public.save_exam_choice(target uuid,item integer,choice uuid,sequence_no integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a toeic.attempts%rowtype; r toeic.responses%rowtype; i toeic.test_items%rowtype; instant timestamptz;
begin
  if not toeic.exam_visible(target) then raise no_data_found; end if;
  if sequence_no is null or sequence_no<1 or sequence_no>2147483646 then raise invalid_parameter_value; end if;
  select * into a from toeic.attempts where id=target for update;
  if not toeic.exam_visible(target) then raise no_data_found; end if;
  perform toeic.finalize_exam(target,false);
  instant:=clock_timestamp();
  select * into i from toeic.test_items where version_id=a.test_version_id and position=item;
  if not found or (choice is not null and not exists(select from toeic.choices c
    where c.version_id=i.question_version_id and c.id=choice)) then raise invalid_parameter_value; end if;
  select * into r from toeic.responses where attempt_id=target and position=item;
  if r.revision=sequence_no and r.choice_id is not distinct from choice then
    return jsonb_build_object('accepted',true,'revision',r.revision,'choice',r.choice_id);
  end if;
  if not toeic.exam_section_open(target,i.section,instant) or not toeic.available_exam_question(i.question_version_id) then
    return jsonb_build_object('accepted',false,'reason','closed','revision',coalesce(r.revision,0),'choice',r.choice_id);
  end if;
  if coalesce(r.revision,0)>=sequence_no then
    return jsonb_build_object('accepted',false,'reason','stale','revision',r.revision,'choice',r.choice_id);
  end if;
  perform public.save_response(target,item::smallint,choice,coalesce(r.marked_for_review,false),sequence_no);
  update toeic.exam_runtime set last_seen=instant where attempt_id=target;
  return jsonb_build_object('accepted',true,'revision',sequence_no,'choice',choice);
exception when check_violation then
  perform toeic.finalize_exam(target,false);
  return jsonb_build_object('accepted',false,'reason','closed','revision',coalesce(r.revision,0),'choice',r.choice_id);
end
$$;

create function public.exam_snapshot(target uuid, touch boolean default false) returns jsonb
language plpgsql security definer set search_path='' as $$
declare state toeic.attempt_status; instant timestamptz; result jsonb;
begin
  if not toeic.exam_visible(target) then raise no_data_found; end if;
  state:=toeic.finalize_exam(target,false);
  if not toeic.exam_visible(target) then raise no_data_found; end if;
  instant:=clock_timestamp();
  if state='in_progress' and touch then update toeic.exam_runtime set last_seen=instant where attempt_id=target; end if;
  select jsonb_build_object('id',a.id,'title',v.title,'mode',a.mode,'status',state,'started',a.started_at,
    'deadline',a.deadline_at,'managed',exists(select from toeic.exam_runtime where attempt_id=a.id),'serverTime',instant,'resumeGrace',f.resume_grace_seconds,
    'sections',coalesce((select jsonb_agg(jsonb_build_object('name',s.section,'opens',a.started_at+
      make_interval(secs=>case when s.section='reading' then coalesce(l.duration_seconds,0) else 0 end),
      'closes',a.started_at+make_interval(secs=>s.duration_seconds+
        case when s.section='reading' then coalesce(l.duration_seconds,0) else 0 end),
      'active',toeic.exam_section_open(target,s.section,instant)) order by s.section)
      from toeic.test_sections s left join toeic.test_sections l on l.version_id=s.version_id and l.section='listening'
      where s.version_id=f.version_id),'[]'::jsonb),
    'items',coalesce((select jsonb_agg(jsonb_build_object('position',i.position,'section',i.section,'part',q.part,
      'choice',r.choice_id,'revision',coalesce(r.revision,0),
      'stem',case when flags.show_item then q.stem end,
      'stimulus',case when flags.show_item and q.part>=5 then coalesce(q.stimulus,(
        select p.body from toeic.passage_versions p join toeic.content_licenses pl on pl.id=p.license_id
          where p.version_id=q.passage_version_id and pl.usage_mode='full' and toeic.visible_version(p.version_id))) end,
      'options',case when flags.show_item then (select jsonb_agg(jsonb_build_object('id',ch.id,'position',ch.position,
        'body',case when q.part>2 or flags.feedback then ch.body end) order by ch.position)
        from toeic.choices ch where ch.version_id=q.version_id) end,
      'audio',case when media.asset_id is not null then jsonb_build_object('id',media.asset_id,'replay',media.allow_replay,
        'seek',media.allow_seek,'pause',media.allow_pause,'claimed',media.claimed) end,
      'imageAlt',case when flags.show_item and exists(select from toeic.practice_assets(q.version_id,'image')) then q.image_alt end,
      'feedback',case when flags.feedback then jsonb_build_object('explanation',q.explanation,
        'correctChoice',(select id from toeic.choices where version_id=q.version_id and is_correct)) end)
      order by i.position)
    from toeic.test_items i join toeic.question_versions q on q.version_id=i.question_version_id
    left join toeic.responses r on r.attempt_id=target and r.position=i.position
    left join lateral public.exam_audio(target,i.position) media on i.section='listening' and state='in_progress'
    cross join lateral(select toeic.available_exam_question(q.version_id) and ((state='in_progress'
        and toeic.exam_section_open(target,i.section,instant)) or (state in ('submitted','timed_out') and f.show_explanations)) show_item,
      state in ('submitted','timed_out') and f.show_explanations and toeic.available_exam_question(q.version_id) feedback) flags
    where i.version_id=a.test_version_id),'[]'::jsonb),
    'result',(select jsonb_build_object('correct',res.correct_count,'incorrect',res.incorrect_count,'omitted',res.omitted_count,
      'listening',res.estimated_listening,'reading',res.estimated_reading,'scale',scale.title,'scaleRevision',scale.revision,
      'breakdown',(select jsonb_agg(to_jsonb(b) order by b.section,b.part) from (
        select i.section,q.part,count(*) filter(where c.is_correct) correct,
          count(*) filter(where r.choice_id is not null and not c.is_correct) incorrect,
          count(*) filter(where r.choice_id is null) omitted from toeic.test_items i
          join toeic.question_versions q on q.version_id=i.question_version_id
          left join toeic.responses r on r.attempt_id=target and r.position=i.position
          left join toeic.choices c on c.id=r.choice_id and c.version_id=i.question_version_id
          where i.version_id=a.test_version_id group by grouping sets((i.section),(i.section,q.part))
      ) b))
      from toeic.attempt_results res left join toeic.content_versions scale on scale.id=res.applied_score_version
      where res.attempt_id=target))
    into result
    from toeic.attempts a join toeic.test_forms f on f.version_id=a.test_version_id
      join toeic.content_versions v on v.id=a.test_version_id where a.id=target;
  return result;
end
$$;

create function public.exam_image(target uuid,item integer)
returns table(bucket text,object_key text)
language sql stable security definer set search_path='' as $$
  select media.bucket,media.object_key from toeic.attempts a join toeic.test_items i on i.version_id=a.test_version_id
    join toeic.test_forms f on f.version_id=a.test_version_id
    join lateral toeic.practice_assets(i.question_version_id,'image') media on true
  where a.id=target and i.position=item and toeic.exam_visible(target) and toeic.available_exam_question(i.question_version_id)
    and (toeic.exam_section_open(target,i.section,statement_timestamp()) or a.status in ('submitted','timed_out') and f.show_explanations)
  limit 1
$$;

create function public.exam_history()
returns table(id uuid,title text,mode toeic.attempt_mode,status toeic.attempt_status,started_at timestamptz,closed_at timestamptz)
language sql stable security definer set search_path='' as $$
  select a.id,v.title,a.mode,a.status,a.started_at,a.closed_at from toeic.attempts a
    join toeic.content_versions v on v.id=a.test_version_id
  where a.profile_id=auth.uid() and a.mode in ('mini','mock') and toeic.exam_visible(a.id)
  order by a.started_at desc,a.id limit 30
$$;

create function public.hide_exam_attempt(target uuid, reason text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not toeic.is_audio_admin(auth.uid()) then raise insufficient_privilege; end if;
  if coalesce(length(btrim(reason)),0) not between 1 and 500 then raise invalid_parameter_value; end if;
  perform 1 from toeic.attempts where id=target for update;
  if not found then raise no_data_found; end if;
  insert into toeic.exam_runtime(attempt_id,last_seen,hidden_at) values(target,clock_timestamp(),clock_timestamp())
    on conflict(attempt_id) do update set hidden_at=excluded.hidden_at where toeic.exam_runtime.hidden_at is null;
  if found then insert into toeic.audit_logs(actor_id,action,entity_type,entity_id,reason)
    values(auth.uid(),'exam.hide','attempt',target,btrim(reason)); end if;
end
$$;

-- public.my_attempts / results inherit this restriction through their invoker views.
create function toeic.can_read_attempt(target uuid) returns boolean
language sql stable security definer set search_path='' as $$select toeic.exam_visible(target)$$;
revoke all on function toeic.can_read_attempt(uuid) from public,anon,authenticated;
grant execute on function toeic.can_read_attempt(uuid) to authenticated;
create policy visible_exam_attempt on toeic.attempts as restrictive for select to authenticated using(toeic.can_read_attempt(id));

create function public.expire_exam_attempts(batch integer default 100) returns integer
language plpgsql security definer set search_path='' as $$
declare id uuid; n integer:=0;
begin
  for id in select a.id from toeic.attempts a join toeic.exam_runtime r on r.attempt_id=a.id
    where a.status='in_progress' and toeic.exam_expired(a.id,statement_timestamp())
    order by a.deadline_at limit least(500,greatest(1,coalesce(batch,100))) for update of a skip locked loop
    perform toeic.finalize_exam(id,false);
    n:=n+1;
  end loop;
  return n;
end
$$;
revoke all on function public.expire_exam_attempts(integer) from public,anon,authenticated;
grant execute on function public.expire_exam_attempts(integer) to service_role;

create function toeic.exam_editor_allowed(target uuid) returns boolean
language sql stable set search_path='' as $$
 select exists(select from toeic.content_versions v join toeic.content c on c.id=v.content_id
  where v.id=target and v.kind in ('test','score_table') and c.archived_at is null and (
    toeic.scoped(v.kind,'editor') and v.author_id=auth.uid()
    or toeic.scoped(v.kind,'reviewer') and v.status in ('in_review','published')))
$$;

create function public.exam_editorial() returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('editTest',toeic.scoped('test','editor'),'editScale',toeic.scoped('score_table','editor'),
  'reviewTest',toeic.scoped('test','reviewer'),'reviewScale',toeic.scoped('score_table','reviewer'),
  'admin',toeic.is_audio_admin(auth.uid()),'entries',coalesce((select jsonb_agg(to_jsonb(e)) from (
    select v.id,v.title,v.kind,v.status,v.revision,v.author_id from toeic.content_versions v
     where toeic.exam_editor_allowed(v.id) order by (v.status='in_review') desc,v.id limit 100
  ) e),'[]'::jsonb))
$$;

create function public.exam_draft(target uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('kind',v.kind,'title',v.title,'revision',v.revision,'status',v.status,'author',v.author_id,
   'note',(select reason from toeic.audit_logs where entity_id=v.id and action='exam.reject' order by id desc limit 1),
   'config',case when v.kind='test' then jsonb_build_object(
     'mode',f.mode,'score',f.score_table_version_id,'resumeGrace',f.resume_grace_seconds,'explain',f.show_explanations,
     'sections',(select jsonb_agg(to_jsonb(s)-'version_id' order by s.section) from toeic.test_sections s where s.version_id=v.id),
     'items',(select jsonb_agg(jsonb_build_object('section',i.section,'question',i.question_version_id) order by i.position)
       from toeic.test_items i where i.version_id=v.id))
   else jsonb_build_object('effective',st.effective_on,'publisher',src.publisher,'source',src.source_label,
     'url',src.original_url,'license',l.rights_code,'attribution',l.attribution,
     'listening',(select jsonb_agg(scaled_score order by raw_correct) from toeic.score_bands where version_id=v.id and section='listening'),
     'reading',(select jsonb_agg(scaled_score order by raw_correct) from toeic.score_bands where version_id=v.id and section='reading'))
   end)
 from toeic.content_versions v left join toeic.test_forms f on f.version_id=v.id
 left join toeic.score_table_versions st on st.version_id=v.id left join toeic.content_licenses l on l.id=st.license_id
 left join toeic.content_sources src on src.id=l.source_id
 where v.id=target and toeic.exam_editor_allowed(target)
$$;

create function public.save_exam_draft(target uuid, kind_name text, title_text text, slug_text text, previous uuid, config jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare k toeic.content_kind; root uuid; rev integer; mode_no toeic.attempt_mode; total integer;
  row_data jsonb; pos integer:=0; scale uuid; source_key uuid; license_key uuid; ln integer; rn integer;
begin
  if kind_name is null or kind_name not in ('test','score_table') then raise invalid_parameter_value; end if;
  k:=kind_name::toeic.content_kind;
  if not toeic.scoped(k,'editor') then raise insufficient_privilege; end if;
  if coalesce(length(btrim(title_text)),0) not between 1 and 180 or jsonb_typeof(config) is distinct from 'object'
    then raise invalid_parameter_value; end if;
  if target is null then
    if previous is null then
      insert into toeic.content(kind,slug) values(k,slug_text) returning id into root;
      rev:=1;
    else
      select c.id into root from toeic.content c join toeic.content_versions v on v.content_id=c.id
        where v.id=previous and v.kind=k and v.status='published' and c.archived_at is null for update of c;
      if not found then raise no_data_found; end if;
      select max(revision)+1 into rev from toeic.content_versions where content_id=root;
    end if;
    insert into toeic.content_versions(content_id,kind,revision,title,author_id)
      values(root,k,rev,btrim(title_text),auth.uid()) returning id into target;
  else
    update toeic.content_versions v set title=btrim(title_text)
      where v.id=target and v.kind=k and v.status='draft' and v.author_id=auth.uid() and toeic.exam_editor_allowed(v.id);
    if not found then raise insufficient_privilege; end if;
  end if;
  if k='test' then
    mode_no:=(config->>'mode')::toeic.attempt_mode;
    if mode_no is null or mode_no not in ('mini','mock') or jsonb_typeof(config->'sections') is distinct from 'array'
      or jsonb_typeof(config->'items') is distinct from 'array' then raise invalid_parameter_value; end if;
    if jsonb_array_length(config->'sections') not between 1 and 2 or jsonb_array_length(config->'items') not between 1 and 200
      then raise invalid_parameter_value; end if;
    select sum((value->>'duration_seconds')::integer) into total from jsonb_array_elements(config->'sections');
    if total is null or total not between 1 and 7200 then raise invalid_parameter_value; end if;
    scale:=nullif(config->>'score','')::uuid;
    if scale is not null and not exists(select from toeic.content_versions v where v.id=scale
      and v.kind='score_table' and v.status='published' and toeic.visible_version(v.id)) then raise invalid_parameter_value; end if;
    delete from toeic.test_items where version_id=target;
    delete from toeic.test_sections where version_id=target;
    insert into toeic.test_forms(version_id,mode,duration_seconds,score_table_version_id,resume_grace_seconds,show_explanations)
    values(target,mode_no,total,scale,(config->>'resumeGrace')::integer,coalesce((config->>'explain')::boolean,false))
    on conflict(version_id) do update set mode=excluded.mode,duration_seconds=excluded.duration_seconds,
      score_table_version_id=excluded.score_table_version_id,resume_grace_seconds=excluded.resume_grace_seconds,
      show_explanations=excluded.show_explanations;
    for row_data in select value from jsonb_array_elements(config->'sections') loop
      insert into toeic.test_sections(version_id,section,duration_seconds,allow_replay,allow_seek,allow_pause)
      values(target,row_data->>'section',(row_data->>'duration_seconds')::integer,
        coalesce((row_data->>'allow_replay')::boolean,mode_no<>'mock'),
        coalesce((row_data->>'allow_seek')::boolean,true),coalesce((row_data->>'allow_pause')::boolean,true));
    end loop;
    for row_data in select value from jsonb_array_elements(config->'items') loop
      if not toeic.practice_available((row_data->>'question')::uuid) then raise invalid_parameter_value; end if;
      pos:=pos+1;
      insert into toeic.test_items values(target,pos,row_data->>'section',(row_data->>'question')::uuid);
    end loop;
  else
    if coalesce(length(btrim(config->>'publisher')),0) not between 1 and 180
      or coalesce(length(btrim(config->>'license')),0) not between 1 and 180
      or coalesce(length(btrim(config->>'attribution')),0) not between 1 and 500
      or config->>'url' is null and coalesce(length(btrim(config->>'source')),0) not between 1 and 500
      or config->>'url' is not null and (length(config->>'url')>2048 or config->>'url' !~* '^https?://[a-z0-9][^[:space:]\\]*$')
      or jsonb_typeof(config->'listening') is distinct from 'array' or jsonb_typeof(config->'reading') is distinct from 'array'
      then raise invalid_parameter_value; end if;
    ln:=jsonb_array_length(config->'listening')-1; rn:=jsonb_array_length(config->'reading')-1;
    if ln not between 1 and 100 or rn not between 1 and 100 then raise invalid_parameter_value; end if;
    insert into toeic.content_sources(publisher,source_label,original_url)
      values(btrim(config->>'publisher'),btrim(config->>'source'),config->>'url') returning id into source_key;
    insert into toeic.content_licenses(source_id,rights_code,attribution,usage_mode)
      values(source_key,btrim(config->>'license'),btrim(config->>'attribution'),'full') returning id into license_key;
    delete from toeic.score_bands where version_id=target;
    insert into toeic.score_table_versions(version_id,license_id,effective_on,listening_total,reading_total)
      values(target,license_key,(config->>'effective')::date,ln,rn)
      on conflict(version_id) do update set license_id=excluded.license_id,effective_on=excluded.effective_on,
        listening_total=excluded.listening_total,reading_total=excluded.reading_total;
    insert into toeic.score_bands
    select target,s.section,b.ordinal-1,b.value::smallint from (values('listening'),('reading')) s(section)
    cross join lateral jsonb_array_elements_text(config->s.section) with ordinality b(value,ordinal);
  end if;
  insert into toeic.audit_logs(actor_id,action,entity_type,entity_id) values(auth.uid(),'exam.save','revision',target);
  return target;
end
$$;

create function public.exam_transition(target uuid,operation text,note text default null) returns void
language plpgsql security definer set search_path='' as $$
declare v toeic.content_versions%rowtype;
begin
 select * into v from toeic.content_versions where id=target for update;
 if not found or not toeic.exam_editor_allowed(target) then raise insufficient_privilege; end if;
 if operation='submit' then
   if v.status<>'draft' or v.author_id is distinct from auth.uid() or not toeic.scoped(v.kind,'editor') then raise insufficient_privilege; end if;
   update toeic.content_versions set status='in_review' where id=target;
 else
   if v.status<>'in_review' or v.author_id is not distinct from auth.uid() or not toeic.scoped(v.kind,'reviewer') then raise insufficient_privilege; end if;
   if operation='publish' then
     if v.kind='test' and (
       exists(select from toeic.test_sections s where s.version_id=target and not exists(
         select from toeic.test_items i where i.version_id=target and i.section=s.section)) or
       exists(select from toeic.test_items i where i.version_id=target and not toeic.practice_available(i.question_version_id)) or
       exists(select from toeic.test_forms f where f.version_id=target and f.score_table_version_id is not null and not exists(
          select from toeic.score_table_versions st where st.version_id=f.score_table_version_id
          and st.listening_total=(select count(*) from toeic.test_items where version_id=target and section='listening')
          and st.reading_total=(select count(*) from toeic.test_items where version_id=target and section='reading')))
     ) then raise check_violation; end if;
     update toeic.content_versions set status='published',reviewer_id=auth.uid(),published_at=clock_timestamp() where id=target;
   elsif operation='reject' and coalesce(length(btrim(note)),0) between 1 and 500 then
     update toeic.content_versions set status='draft' where id=target;
   else raise invalid_parameter_value;
   end if;
 end if;
 insert into toeic.audit_logs(actor_id,action,entity_type,entity_id,reason)
 values(auth.uid(),'exam.'||operation,'revision',target,case when operation='reject' then btrim(note) end);
end
$$;

create or replace function toeic.guard_publication() returns trigger language plpgsql set search_path = '' as $$
declare
  license_mode text;
begin
  if tg_op = 'DELETE' then
    if old.status = 'published' then raise exception 'Published version cannot be deleted' using errcode = '23514'; end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then raise exception 'New revision must start as draft' using errcode = '23514'; end if;
    return new;
  end if;
  if (new.id, new.content_id, new.kind, new.revision) is distinct from
     (old.id, old.content_id, old.kind, old.revision) then
    raise exception 'Revision identity is immutable' using errcode = '23514';
  end if;
  if old.status = 'published' then
    if (to_jsonb(new) - 'withdrawn_at') is distinct from (to_jsonb(old) - 'withdrawn_at')
       or (old.withdrawn_at is not null and new.withdrawn_at is distinct from old.withdrawn_at) then
      raise exception 'Published revision is immutable' using errcode = '23514';
    end if;
    return new;
  end if;
  if new.status <> 'published' then return new; end if;
  if old.status <> 'in_review' or new.reviewer_id is null or new.author_id is null then
    raise exception 'Review by a different actor is required' using errcode = '23514';
  end if;

  perform toeic.require_current_rights(new.id);
  case new.kind
    when 'course' then
      if not exists (select from toeic.lessons where version_id = new.id) then
        raise exception 'Course requires a lesson' using errcode = '23514';
      end if;
      perform toeic.require_published(target_version_id) from toeic.lesson_activities
      where version_id = new.id and target_version_id is not null;
    when 'passage' then
      if not exists (select from toeic.passage_versions where version_id = new.id) then
        raise exception 'Missing passage payload' using errcode = '23514';
      end if;
    when 'question' then
      if (select count(*) from toeic.choices where version_id = new.id) < 2
        or not exists (select from toeic.choices where version_id = new.id and is_correct) then
        raise exception 'Question requires choices and exactly one answer' using errcode = '23514';
      end if;
      perform toeic.require_published(passage_version_id) from toeic.question_versions
      where version_id = new.id and passage_version_id is not null;
    when 'word' then
      if not exists (select from toeic.vocabulary_entries where version_id = new.id) then
        raise exception 'Missing vocabulary payload' using errcode = '23514';
      end if;
    when 'story', 'news' then
      select l.usage_mode into license_mode
      from toeic.reading_contents r join toeic.content_licenses l on l.id = r.license_id
      join toeic.content_sources s on s.id = l.source_id
      where r.version_id = new.id and (new.kind = 'story' or
        (s.original_url is not null and s.original_published_on is not null and s.reviewed_on is not null));
      if license_mode is null or (license_mode = 'link_only') =
        exists (select from toeic.reading_sections where version_id = new.id) then
        raise exception 'Reading payload or source does not match its rights' using errcode = '23514';
      end if;
      perform toeic.require_published(question_version_id) from toeic.reading_questions where version_id = new.id;
      perform toeic.require_published(word_version_id) from toeic.reading_words where version_id = new.id;
    when 'score_table' then
      if not exists(select from toeic.score_table_versions st where st.version_id=new.id
        and (select count(*) from toeic.score_bands where version_id=new.id and section='listening' and raw_correct<=st.listening_total)=st.listening_total+1
        and (select count(*) from toeic.score_bands where version_id=new.id and section='reading' and raw_correct<=st.reading_total)=st.reading_total+1
        and (select count(*) from toeic.score_bands where version_id=new.id)=st.listening_total+st.reading_total+2) then
        raise exception 'Score table requires both complete section mappings' using errcode = '23514';
      end if;
    when 'test' then
      if not exists (select from toeic.test_items where version_id = new.id) then
        raise exception 'Test requires items' using errcode = '23514';
      end if;
      if exists (
        select from toeic.test_items i join toeic.question_versions q on q.version_id = i.question_version_id
        where i.version_id = new.id and (i.section = 'listening') <> (q.part <= 4)
      ) then raise exception 'Item Part and section disagree' using errcode = '23514'; end if;
      if exists (select from toeic.test_forms where version_id = new.id and mode = 'mock') and (
        (select count(*) from toeic.test_items where version_id = new.id and section = 'listening') <> 100
        or (select count(*) from toeic.test_items where version_id = new.id and section = 'reading') <> 100
        or (select count(distinct q.part) from toeic.test_items i join toeic.question_versions q on q.version_id = i.question_version_id where i.version_id = new.id) <> 7
        or not exists (select from toeic.test_sections where version_id = new.id and section = 'listening' and duration_seconds = 2700)
        or not exists (select from toeic.test_sections where version_id = new.id and section = 'reading' and duration_seconds = 4500)
      ) then raise exception 'Invalid full mock blueprint' using errcode = '23514'; end if;
      perform toeic.require_published(question_version_id) from toeic.test_items where version_id = new.id;
      perform toeic.require_published(score_table_version_id) from toeic.test_forms
      where version_id = new.id and score_table_version_id is not null;
  end case;
  return new;
end;
$$;

create or replace function public.transition_revision(target uuid,publish boolean) returns void
language plpgsql security definer set search_path='' as $$
declare v toeic.content_versions;
begin
 select * into v from toeic.content_versions where id=target for update;
 if not found or v.kind in ('score_table','news','story','course','question','test') or not toeic.visible_version(target) or publish is null then raise insufficient_privilege; end if;
 if publish then
   if not toeic.scoped(v.kind,'reviewer') or v.author_id is not distinct from auth.uid() or v.status<>'in_review' then raise insufficient_privilege; end if;
   update toeic.content_versions set status='published',reviewer_id=auth.uid(),published_at=now() where id=target;
 else
   if not toeic.scoped(v.kind,'editor') or v.author_id is distinct from auth.uid() or v.status<>'draft' then raise insufficient_privilege; end if;
   update toeic.content_versions set status='in_review' where id=target;
 end if;
 insert into toeic.audit_logs(actor_id,action,entity_type,entity_id) values(auth.uid(),case when publish then 'publish' else 'submit_review' end,'revision',target);
end $$;


revoke all on function toeic.exam_visible(uuid),toeic.exam_expired(uuid,timestamptz),
 toeic.exam_section_open(uuid,text,timestamptz),toeic.available_exam_question(uuid),toeic.finalize_exam(uuid,boolean),
 toeic.exam_editor_allowed(uuid) from public,anon,authenticated;
revoke all on function public.exam_catalog(),public.start_exam(uuid,uuid),public.finish_exam(uuid,boolean),
 public.save_exam_choice(uuid,integer,uuid,integer),public.exam_snapshot(uuid,boolean),public.exam_image(uuid,integer),
 public.exam_history(),public.hide_exam_attempt(uuid,text),public.exam_editorial(),public.exam_draft(uuid),
 public.save_exam_draft(uuid,text,text,text,uuid,jsonb),public.exam_transition(uuid,text,text) from public,anon,authenticated;
grant execute on function public.exam_catalog(),public.start_exam(uuid,uuid),public.finish_exam(uuid,boolean),
 public.save_exam_choice(uuid,integer,uuid,integer),public.exam_snapshot(uuid,boolean),public.exam_image(uuid,integer),
 public.exam_history(),public.hide_exam_attempt(uuid,text),public.exam_editorial(),public.exam_draft(uuid),
 public.save_exam_draft(uuid,text,text,text,uuid,jsonb),public.exam_transition(uuid,text,text) to authenticated;
commit;
