begin;

-- Managed attempts must use the revision-aware RPC; retain the old RPC for
-- legacy attempts, which still use their original Listening controls.
alter function public.save_response(uuid,smallint,uuid,boolean,integer) rename to write_response_internal;
revoke all on function public.write_response_internal(uuid,smallint,uuid,boolean,integer) from public,anon,authenticated;
create function public.save_response(target uuid,item smallint,choice uuid,marked boolean,rev integer)
returns void language plpgsql security definer set search_path='' as $$
begin
 if exists(select from toeic.exam_runtime where attempt_id=target) then raise insufficient_privilege; end if;
 perform public.write_response_internal(target,item,choice,marked,rev);
end$$;
revoke all on function public.save_response(uuid,smallint,uuid,boolean,integer) from public,anon;
grant execute on function public.save_response(uuid,smallint,uuid,boolean,integer) to authenticated;

create table toeic.mutation_limits (
 owner uuid not null references toeic.profiles(id) on delete cascade,
 operation text not null check (operation in ('exam_start','practice_start','exam_submit')),
 window_start timestamptz not null,
 requests integer not null check (requests>0),
 primary key(owner,operation)
);
alter table toeic.mutation_limits enable row level security;
revoke all on toeic.mutation_limits from public,anon,authenticated;

create function toeic.consume_mutation(operation_key text, max_requests integer) returns void
language plpgsql security definer set search_path='' as $$
declare current_window timestamptz:=date_trunc('minute',clock_timestamp()); accepted integer;
begin
 if not toeic.active_owner(auth.uid()) then raise insufficient_privilege; end if;
 insert into toeic.mutation_limits as current(owner,operation,window_start,requests)
 values(auth.uid(),operation_key,current_window,1)
 on conflict(owner,operation) do update set
   window_start=greatest(current.window_start,excluded.window_start),
   requests=case when current.window_start<excluded.window_start then 1 else current.requests+1 end
 where current.window_start<excluded.window_start or current.requests<max_requests
 returning requests into accepted;
 if not found then raise sqlstate 'PT429' using message='Mutation rate limit reached'; end if;
end$$;
revoke all on function toeic.consume_mutation(text,integer) from public,anon,authenticated;

create index content_reports_owner_time on toeic.content_reports(reporter_id,created_at desc);
create index question_part_topic_difficulty on toeic.question_versions(part,lower(topic),difficulty);
create index vocabulary_topic_level_order on toeic.vocabulary_entries(lower(topic),level,lower(lemma),version_id);
create index reading_progress_completed on toeic.reading_progress(completed_at) where completed_at is not null;
create index lesson_progress_completed on toeic.lesson_progress(completed_at) where completed_at is not null;
create index enrollments_reporting_time on toeic.enrollments(enrolled_at);
create index practice_sessions_reporting_time on toeic.practice_sessions(started_at);
create index attempts_reporting_time on toeic.attempts(started_at) where mode in ('mini','mock');

create or replace function public.save_exam_choice(target uuid,item integer,choice uuid,sequence_no integer)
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
  perform public.write_response_internal(target,item::smallint,choice,coalesce(r.marked_for_review,false),sequence_no);
  update toeic.exam_runtime set last_seen=instant where attempt_id=target;
  return jsonb_build_object('accepted',true,'revision',sequence_no,'choice',choice);
exception when check_violation then
  perform toeic.finalize_exam(target,false);
  return jsonb_build_object('accepted',false,'reason','closed','revision',coalesce(r.revision,0),'choice',r.choice_id);
end
$$;

create or replace function public.finish_exam(target uuid, submit boolean default true) returns text
language plpgsql security definer set search_path='' as $$
begin
  if not toeic.exam_visible(target) then raise no_data_found; end if;
  perform 1 from toeic.attempts where id=target for update;
  if not toeic.exam_visible(target) then raise no_data_found; end if;
  if submit is true and exists(select from toeic.attempts where id=target and status='in_progress')
    then perform toeic.consume_mutation('exam_submit',12); end if;
  return toeic.finalize_exam(target,coalesce(submit,false))::text;
end
$$;

create or replace function public.start_exam(target uuid, request_key uuid) returns uuid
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
  perform toeic.consume_mutation('exam_start',12);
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

create or replace function public.start_practice(part_filter integer, topic_filter text, difficulty_filter integer,
  question_count integer, request_key uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid; filter_topic text := lower(btrim(coalesce(topic_filter,'')));
  selection uuid[]; prior toeic.practice_sessions%rowtype;
begin
  if not toeic.active_owner(auth.uid()) then raise insufficient_privilege; end if;
  if part_filter is null or part_filter not between 1 and 7 or question_count is null or question_count not between 1 and 30
    or difficulty_filter is not null and difficulty_filter not between 1 and 5
    or length(filter_topic)>100 or request_key is null then raise invalid_parameter_value; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||request_key::text,0));
  select * into prior from toeic.practice_sessions where profile_id=auth.uid() and request_id=request_key;
  if found then
    if (prior.part,prior.topic,prior.difficulty,prior.requested_count)
      is distinct from (part_filter,filter_topic,difficulty_filter,question_count) then raise unique_violation; end if;
    return prior.id;
  end if;
  perform toeic.consume_mutation('practice_start',15);
  select array_agg(pick.version_id order by pick.version_id) into selection from (
    select q.version_id from toeic.question_versions q join toeic.content_versions v on v.id=q.version_id
    where q.part=part_filter and (filter_topic='' or lower(q.topic)=filter_topic)
      and (difficulty_filter is null or q.difficulty=difficulty_filter)
      and toeic.practice_available(q.version_id)
      and not exists(select from toeic.content_versions newer where newer.content_id=v.content_id
        and newer.revision>v.revision and newer.status='published' and newer.withdrawn_at is null
        and newer.published_at<=statement_timestamp())
    order by random() limit question_count
  ) pick;
  if selection is null then raise no_data_found; end if;
  insert into toeic.practice_sessions(profile_id,request_id,part,topic,difficulty,requested_count)
    values(auth.uid(),request_key,part_filter,filter_topic,difficulty_filter,question_count) returning id into result;
  insert into toeic.practice_items(session_id,position,version_id)
    select result,ordinal,version_id from unnest(selection) with ordinality as picked(version_id,ordinal);
  return result;
end
$$;

create or replace function toeic.finalize_exam(target uuid, request_submit boolean) returns toeic.attempt_status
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
    and v.withdrawn_at is null and toeic.search_visible(v.id) and l.usage_mode='full'
    and st.effective_on<=(a.started_at at time zone 'UTC')::date
    and st.listening_total=(select count(*) from toeic.test_items where version_id=f.version_id and section='listening')
    and st.reading_total=(select count(*) from toeic.test_items where version_id=f.version_id and section='reading');
  update toeic.attempts set status=a.status,closed_at=instant where id=target;
  insert into toeic.attempt_results(attempt_id,correct_count,incorrect_count,omitted_count,estimated_listening,estimated_reading,applied_score_version)
    values(target,good,bad,blank,ls,rs,applied) on conflict do nothing;
  return a.status;
end
$$;

create or replace function public.report_content(target uuid,category_text text,details_text text) returns uuid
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
   then raise sqlstate 'PT429' using message='Report rate limit reached'; end if;
 insert into toeic.content_reports(version_id,reporter_id,category,details)
 values(target,auth.uid(),category_text,btrim(details_text)) returning id into result;
 return result;
end$$;

-- Evaluate scoped permissions once and page versions before fetching payload fields.
create or replace function public.question_queue(target uuid default null,page_offset integer default 0)
returns jsonb language sql stable security definer set search_path='' as $$
  with permission as materialized (
    select auth.uid() actor,toeic.scoped('question','editor') editor,toeic.scoped('question','reviewer') reviewer
  )
  select jsonb_build_object('editor',p.editor,'reviewer',p.reviewer,
    'entries',coalesce((select jsonb_agg(to_jsonb(entries) order by (entries.status='in_review') desc,entries.id) from (
      select v.id,v.title,v.revision,v.status,v.author_id,q.part,q.topic
      from (
        select cv.id,cv.title,cv.revision,cv.status,cv.author_id
        from toeic.content_versions cv join toeic.content c on c.id=cv.content_id
        where cv.kind='question' and c.archived_at is null and (target is null or cv.id=target)
          and (p.editor and cv.author_id=p.actor or p.reviewer and cv.status in ('in_review','published'))
          and exists(select from toeic.question_versions present where present.version_id=cv.id)
        order by (cv.status='in_review') desc,cv.id
        limit 25 offset least(24000,greatest(coalesce(page_offset,0),0))
      ) v join toeic.question_versions q on q.version_id=v.id
    ) entries),'[]'::jsonb))
  from permission p
$$;

create index question_editor_queue on toeic.content_versions(author_id,(status='in_review') desc,id)
  where kind='question';
create index question_reviewer_queue on toeic.content_versions((status='in_review') desc,id)
  where kind='question' and status in ('in_review','published');


commit;
