begin;

alter table toeic.question_versions add column skill text, add column question_type text,
  add column tags text[] not null default '{}',
  add column stimulus text, add column image_alt text, add column transcript text;
alter table toeic.content_sources add column source_label text;

create table toeic.practice_sessions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references toeic.profiles(id),
  request_id uuid not null,
  part smallint not null check(part between 1 and 7),
  topic text not null,
  difficulty smallint check(difficulty between 1 and 5),
  requested_count smallint not null check(requested_count between 1 and 30),
  started_at timestamptz not null default statement_timestamp(),
  unique(profile_id,request_id)
);
create index practice_session_history on toeic.practice_sessions(profile_id,started_at desc);
create table toeic.practice_items (
  session_id uuid references toeic.practice_sessions(id),
  position smallint check(position between 1 and 30),
  version_id uuid not null references toeic.question_versions(version_id),
  primary key(session_id,position),
  unique(session_id,version_id),
  unique(session_id,position,version_id)
);
create table toeic.practice_answers (
  session_id uuid,
  position smallint,
  version_id uuid not null,
  choice_id uuid not null,
  is_correct boolean not null,
  answered_at timestamptz not null default statement_timestamp(),
  primary key(session_id,position),
  foreign key(session_id,position,version_id) references toeic.practice_items(session_id,position,version_id),
  foreign key(version_id,choice_id) references toeic.choices(version_id,id)
);
create index practice_answers_review_history on toeic.practice_answers(version_id,answered_at desc);
create trigger practice_items_immutable before update or delete on toeic.practice_items
  for each row execute function toeic.reject_mutation();
create trigger practice_answers_immutable before update or delete on toeic.practice_answers
  for each row execute function toeic.reject_mutation();
alter table toeic.practice_sessions enable row level security;
alter table toeic.practice_items enable row level security;
alter table toeic.practice_answers enable row level security;

create function toeic.practice_assets(target uuid, purpose text)
returns table(id uuid,bucket text,object_key text)
language sql stable set search_path='' as $$
  select m.id,m.bucket,m.object_key from toeic.version_media vm
  join toeic.media_assets m on m.id=vm.asset_id join toeic.content_licenses l on l.id=m.license_id
  join storage.buckets b on b.id=m.bucket and not b.public
  where vm.version_id=target and vm.usage=purpose and purpose in ('audio','image')
    and split_part(m.mime_type,'/',1)=purpose
    and (purpose<>'image' or lower(m.mime_type) in ('image/jpeg','image/png','image/webp','image/gif','image/avif'))
    and l.usage_mode='full' and (l.valid_until is null or l.valid_until>statement_timestamp())
    and exists(select from storage.objects o where o.bucket_id=m.bucket and o.name=m.object_key)
  order by m.id
$$;

create function toeic.practice_issues(target uuid) returns text[]
language sql stable set search_path='' as $$
  select array_remove(array[
    case when btrim(q.stem)='' or btrim(q.explanation)='' or btrim(q.topic)=''
      or nullif(btrim(q.skill),'') is null or nullif(btrim(q.question_type),'') is null then 'Thiếu đề bài, giải thích, chủ đề, kỹ năng hoặc loại câu' end,
    case when (select count(*) from toeic.choices c where c.version_id=target)<>case when q.part=2 then 3 else 4 end
      or (select count(*) from toeic.choices c where c.version_id=target and c.is_correct)<>1
      or exists(select from toeic.choices c where c.version_id=target and btrim(c.body)='')
      then 'Số lựa chọn hoặc đáp án đúng không hợp lệ' end,
    case when l.usage_mode<>'full' or l.valid_until<=statement_timestamp()
      or btrim(l.attribution)='' or btrim(l.rights_code)='' or btrim(s.publisher)=''
      or (s.original_url is null and nullif(btrim(s.source_label),'') is null)
      then 'Thiếu nguồn hoặc quyền sử dụng câu hỏi' end,
    case when q.part<=4 and not exists(select from toeic.practice_assets(target,'audio'))
      then 'Listening cần tệp audio riêng tư còn quyền sử dụng' end,
    case when exists(select from toeic.version_media where version_id=target and usage='audio')
      and not exists(select from toeic.practice_assets(target,'audio'))
      then 'Tệp audio liên kết không khả dụng' end,
    case when q.part=1 and not exists(select from toeic.practice_assets(target,'image'))
      then 'Part 1 cần ảnh riêng tư còn quyền sử dụng' end,
    case when exists(select from toeic.version_media where version_id=target and usage='image')
      and (nullif(btrim(q.image_alt),'') is null or not exists(select from toeic.practice_assets(target,'image')))
      then 'Ảnh liên kết cần tệp hợp lệ và văn bản thay thế' end,
    case when q.part in (6,7) and nullif(btrim(q.stimulus),'') is null
      and not exists(select from toeic.passage_versions p join toeic.content_versions v on v.id=p.version_id
        join toeic.content_licenses pl on pl.id=p.license_id
        where p.version_id=q.passage_version_id and v.status='published' and toeic.visible_version(v.id)
        and pl.usage_mode='full' and btrim(p.body)<>'')
      then 'Part 6–7 cần đoạn đọc' end
  ], null)
  from toeic.question_versions q join toeic.content_licenses l on l.id=q.license_id
    join toeic.content_sources s on s.id=l.source_id where q.version_id=target
$$;

create function toeic.practice_available(target uuid) returns boolean
language sql stable set search_path='' as $$
  select exists(select from toeic.content_versions v
    where v.id=target and v.kind='question' and v.status='published' and toeic.visible_version(v.id)
      and cardinality(toeic.practice_issues(v.id))=0)
$$;

create function toeic.practice_owner(target uuid) returns boolean
language sql stable set search_path='' as $$
  select toeic.active_owner(auth.uid()) and exists(select from toeic.practice_sessions p
    where p.id=target and p.profile_id=auth.uid())
$$;

create function public.start_practice(part_filter integer, topic_filter text, difficulty_filter integer,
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

create function toeic.practice_question(target uuid, reveal boolean)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object(
    'id',q.version_id,'revision',v.revision,'part',q.part,'difficulty',q.difficulty,'skill',q.skill,'topic',q.topic,
    'tags',q.tags,'question_type',q.question_type,'stem',q.stem,'title',v.title,'stimulus',case when q.part>=5 then
      coalesce(nullif(q.stimulus,''),(select p.body from toeic.passage_versions p
        join toeic.content_versions pv on pv.id=p.version_id join toeic.content_licenses pl on pl.id=p.license_id
        where p.version_id=q.passage_version_id and pv.status='published' and toeic.visible_version(pv.id)
          and pl.usage_mode='full')) end,
    'image_alt',q.image_alt,'audio',exists(select from toeic.practice_assets(target,'audio')),
    'image',exists(select from toeic.practice_assets(target,'image')),
    'publisher',s.publisher,'source',s.source_label,'url',s.original_url,'attribution',l.attribution,'license',l.rights_code,
    'choices',(select jsonb_agg(jsonb_build_object('id',c.id,'position',c.position,'body',
      case when q.part>2 or reveal then c.body end) order by c.position) from toeic.choices c where c.version_id=target),
    'solution',case when reveal then jsonb_build_object('explanation',q.explanation,'transcript',q.transcript,
      'correct_choice',(select id from toeic.choices where version_id=target and is_correct)) end
  )
  from toeic.question_versions q join toeic.content_versions v on v.id=q.version_id
    join toeic.content_licenses l on l.id=q.license_id join toeic.content_sources s on s.id=l.source_id
  where q.version_id=target
$$;

create function public.practice_session(target uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',s.id,'part',s.part,'requested',s.requested_count,
    'items',(select jsonb_agg(jsonb_build_object('position',i.position,'available',toeic.practice_available(i.version_id),
      'question',case when toeic.practice_available(i.version_id) then toeic.practice_question(i.version_id,a.choice_id is not null) end,
      'answer',case when a.choice_id is not null then jsonb_build_object('choice',a.choice_id,'correct',a.is_correct) end,
      'words',case when a.choice_id is not null and toeic.practice_available(i.version_id) then
        (select coalesce(jsonb_agg(jsonb_build_object('id',w.version_id,'lemma',w.lemma,'meaning',w.meaning_vi) order by w.lemma,w.version_id),'[]'::jsonb)
          from toeic.question_words qw join toeic.vocabulary_entries w on w.version_id=qw.word_version_id
          where qw.version_id=i.version_id and toeic.published_word(w.version_id)) end) order by i.position)
      from toeic.practice_items i left join toeic.practice_answers a on a.session_id=i.session_id and a.position=i.position
      where i.session_id=s.id))
  from toeic.practice_sessions s where s.id=target and toeic.practice_owner(target)
$$;

create function public.practice_history()
returns table(id uuid,part smallint,started_at timestamptz,answered bigint,total bigint)
language sql stable security definer set search_path='' as $$
  select s.id,s.part,s.started_at,(select count(*) from toeic.practice_answers where session_id=s.id),
    (select count(*) from toeic.practice_items where session_id=s.id)
  from toeic.practice_sessions s where s.profile_id=auth.uid() and toeic.active_owner(auth.uid())
  order by s.started_at desc,s.id limit 12
$$;

create function public.answer_practice(target uuid, item integer, choice uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare version uuid; correct boolean; saved toeic.practice_answers%rowtype;
begin
  if not toeic.practice_owner(target) then raise no_data_found; end if;
  select i.version_id into version from toeic.practice_items i where i.session_id=target and i.position=item;
  if not found or not toeic.practice_available(version) then raise no_data_found; end if;
  select c.is_correct into correct from toeic.choices c where c.version_id=version and c.id=choice;
  if not found then raise invalid_parameter_value; end if;
  insert into toeic.practice_answers(session_id,position,version_id,choice_id,is_correct)
    values(target,item,version,choice,correct) on conflict do nothing;
  select * into strict saved from toeic.practice_answers a where a.session_id=target and a.position=item;
  return jsonb_build_object('choice',saved.choice_id,'correct',saved.is_correct,
    'question',toeic.practice_question(version,true));
end
$$;

create function public.save_practice_review(target uuid, item integer, word uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare a toeic.practice_answers%rowtype; result uuid;
begin
  if not toeic.practice_owner(target) then raise no_data_found; end if;
  select * into a from toeic.practice_answers where session_id=target and position=item;
  if not found or not toeic.practice_available(a.version_id) then raise no_data_found; end if;
  if word is not null then return public.save_vocabulary(word,'question',a.version_id); end if;
  if a.is_correct then raise invalid_parameter_value; end if;
  insert into toeic.review_items(profile_id,question_version_id) values(auth.uid(),a.version_id)
    on conflict(profile_id,question_version_id) do update set archived_at=null
    returning id into result;
  return result;
end
$$;

create function public.practice_review_list(page_offset integer default 0)
returns table(id uuid,title text,part smallint,revision integer,session_id uuid,item_position smallint,available boolean)
language sql stable security definer set search_path='' as $$
  select i.id,case when toeic.practice_available(v.id) then v.title end,q.part,v.revision,
    recent.session_id,recent.position,toeic.practice_available(v.id)
  from toeic.review_items i join toeic.content_versions v on v.id=i.question_version_id
  join toeic.question_versions q on q.version_id=v.id
  left join lateral(select a.session_id,a.position from toeic.practice_answers a
    join toeic.practice_sessions s on s.id=a.session_id and s.profile_id=i.profile_id
    where a.version_id=v.id and not a.is_correct order by a.answered_at desc,a.session_id limit 1) recent on true
  where i.profile_id=auth.uid() and i.archived_at is null and toeic.active_owner(i.profile_id)
  order by i.due_at,i.id limit 25 offset least(24000,greatest(coalesce(page_offset,0),0))
$$;

create function toeic.question_preview_allowed(target uuid)
returns boolean language sql stable set search_path='' as $$
  select exists(select from toeic.content_versions v join toeic.content c on c.id=v.content_id
    where v.id=target and v.kind='question' and c.archived_at is null and (
      toeic.scoped('question','editor') and v.author_id=auth.uid()
      or toeic.scoped('question','reviewer') and v.status in ('in_review','published')))
$$;

create function public.practice_media(target uuid, item integer, purpose text, preview boolean default false)
returns table(bucket text,object_key text)
language plpgsql stable security definer set search_path='' as $$
declare version uuid;
begin
  if preview then
    if not toeic.question_preview_allowed(target) then return; end if;
    version:=target;
  else
    if not toeic.practice_owner(target) then return; end if;
    select i.version_id into version from toeic.practice_items i where i.session_id=target and i.position=item;
    if not found or not toeic.practice_available(version) then return; end if;
  end if;
  return query select a.bucket,a.object_key from toeic.practice_assets(version,purpose) a limit 1;
end
$$;

create function public.question_queue(target uuid default null,page_offset integer default 0)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('editor',toeic.scoped('question','editor'),'reviewer',toeic.scoped('question','reviewer'),
    'entries',coalesce((select jsonb_agg(to_jsonb(entries)) from (
      select v.id,v.title,v.revision,v.status,v.author_id,q.part,q.topic
      from toeic.content_versions v join toeic.question_versions q on q.version_id=v.id
      where (target is null or v.id=target) and toeic.question_preview_allowed(v.id)
      order by (v.status='in_review') desc,v.id limit 25 offset least(24000,greatest(coalesce(page_offset,0),0))
    ) entries),'[]'::jsonb))
$$;

create function public.question_preview(target uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select toeic.practice_question(target,true)||jsonb_build_object(
    'issues',toeic.practice_issues(target),'editable_stimulus',q.stimulus,'passage',q.passage_version_id,
    'expires',l.valid_until,
    'audio_asset',(select asset_id from toeic.version_media where version_id=target and usage='audio' order by asset_id limit 1),
    'image_asset',(select asset_id from toeic.version_media where version_id=target and usage='image' order by asset_id limit 1),
    'word_ids',array(select word_version_id from toeic.question_words where version_id=target order by word_version_id),
    'rejection',(select a.reason from toeic.audit_logs a where a.entity_id=target and a.action='question.reject' order by a.id desc limit 1))
  from toeic.question_versions q join toeic.content_licenses l on l.id=q.license_id
  where q.version_id=target and toeic.question_preview_allowed(target)
$$;

create function public.save_question_draft(target uuid,payload jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare v toeic.content_versions%rowtype; root uuid; rev integer; source_id uuid; rights_id uuid;
  option_text jsonb; position_no integer:=0; correct_index integer; linked_word jsonb;
begin
  if not toeic.scoped('question','editor') then raise insufficient_privilege; end if;
  if jsonb_typeof(payload) is distinct from 'object'
    or coalesce(length(btrim(payload->>'title')),0) not between 1 and 180
    or coalesce(length(btrim(payload->>'stem')),0) not between 1 and 10000
    or coalesce(length(btrim(payload->>'explanation')),0) not between 1 and 10000
    or coalesce(length(btrim(payload->>'topic')),0) not between 1 and 100
    or coalesce(length(btrim(payload->>'skill')),0) not between 1 and 100
    or coalesce(length(btrim(payload->>'question_type')),0)>100
    or coalesce(length(btrim(payload->>'publisher')),0) not between 1 and 180
    or coalesce(length(btrim(payload->>'license')),0) not between 1 and 180
    or coalesce(length(btrim(payload->>'attribution')),0) not between 1 and 500
    or payload->>'url' is not null and (length(payload->>'url')>2048 or payload->>'url' !~* '^https?://[a-z0-9][^[:space:]\\]*$'
      or split_part(split_part(split_part(split_part(payload->>'url','://',2),'/',1),'?',1),'#',1) like '%@%')
    or payload->>'url' is null and coalesce(length(btrim(payload->>'source')),0) not between 1 and 500
    or coalesce(length(payload->>'stimulus'),0)>30000 or coalesce(length(payload->>'transcript'),0)>30000
    or coalesce(length(payload->>'image_alt'),0)>1000
    or jsonb_typeof(payload->'choices') is distinct from 'array'
    or jsonb_typeof(payload->'tags') is distinct from 'array'
    or jsonb_typeof(payload->'words') is distinct from 'array'
    then raise invalid_parameter_value; end if;
  if jsonb_array_length(payload->'choices') not between 2 and 4
    or jsonb_array_length(payload->'tags')>20 or jsonb_array_length(payload->'words')>50
    then raise invalid_parameter_value; end if;
  correct_index:=(payload->>'correct')::integer;
  if correct_index is null or correct_index not between 1 and jsonb_array_length(payload->'choices') then raise invalid_parameter_value; end if;
  if target is null then
    if payload->>'previous' is not null then
      select c.id into root from toeic.content c join toeic.content_versions old on old.content_id=c.id
      where old.id=(payload->>'previous')::uuid and old.kind='question' and old.status='published'
        and c.archived_at is null for update of c;
      if not found then raise no_data_found; end if;
      select max(revision)+1 into rev from toeic.content_versions where content_id=root;
    else
      insert into toeic.content(kind,slug) values('question',payload->>'slug') returning id into root;
      rev:=1;
    end if;
    insert into toeic.content_versions(content_id,kind,revision,title,author_id)
      values(root,'question',rev,btrim(payload->>'title'),auth.uid()) returning id into target;
  else
    select * into v from toeic.content_versions where id=target for update;
    if not found or not toeic.question_preview_allowed(target) or v.author_id is distinct from auth.uid() or v.status<>'draft'
      then raise insufficient_privilege; end if;
    update toeic.content_versions set title=btrim(payload->>'title') where id=target;
    delete from toeic.question_words where version_id=target;
    delete from toeic.choices where version_id=target;
    delete from toeic.version_media where version_id=target and usage in ('audio','image');
  end if;
  insert into toeic.content_sources(publisher,original_url,source_label)
    values(btrim(payload->>'publisher'),payload->>'url',nullif(btrim(payload->>'source'),'')) returning id into source_id;
  insert into toeic.content_licenses(source_id,rights_code,attribution,usage_mode,valid_until)
    values(source_id,btrim(payload->>'license'),btrim(payload->>'attribution'),'full',(payload->>'expires')::timestamptz) returning id into rights_id;
  insert into toeic.question_versions(version_id,part,difficulty,topic,skill,stem,explanation,passage_version_id,license_id,
    tags,stimulus,transcript,image_alt,question_type)
    values(target,(payload->>'part')::smallint,(payload->>'difficulty')::smallint,btrim(payload->>'topic'),
      btrim(payload->>'skill'),btrim(payload->>'stem'),btrim(payload->>'explanation'),(payload->>'passage')::uuid,rights_id,
      array(select distinct btrim(value) from jsonb_array_elements_text(payload->'tags') where length(btrim(value)) between 1 and 50 order by 1),
      payload->>'stimulus',payload->>'transcript',payload->>'image_alt',
      coalesce(nullif(btrim(payload->>'question_type'),''),(array['Mô tả hình ảnh','Hỏi – đáp','Hội thoại','Bài nói',
        'Hoàn thành câu','Hoàn thành đoạn văn','Đọc hiểu'])[(payload->>'part')::integer]))
    on conflict(version_id) do update set part=excluded.part,difficulty=excluded.difficulty,topic=excluded.topic,
      skill=excluded.skill,stem=excluded.stem,explanation=excluded.explanation,passage_version_id=excluded.passage_version_id,
      license_id=excluded.license_id,tags=excluded.tags,stimulus=excluded.stimulus,transcript=excluded.transcript,image_alt=excluded.image_alt,question_type=excluded.question_type;
  for option_text in select value from jsonb_array_elements(payload->'choices') loop
    if jsonb_typeof(option_text)<>'string' or length(btrim(option_text#>>'{}')) not between 1 and 4000
      then raise invalid_parameter_value; end if;
    position_no:=position_no+1;
    insert into toeic.choices(version_id,position,body,is_correct)
      values(target,position_no,btrim(option_text#>>'{}'),position_no=correct_index);
  end loop;
  insert into toeic.version_media(version_id,asset_id,usage)
    select target,(asset)::uuid,usage from (values(payload->>'audio','audio'),(payload->>'image','image')) media(asset,usage)
      where asset is not null;
  for linked_word in select value from jsonb_array_elements(payload->'words') loop
    if not toeic.published_word((linked_word#>>'{}')::uuid) then raise invalid_parameter_value; end if;
    insert into toeic.question_words values(target,(linked_word#>>'{}')::uuid) on conflict do nothing;
  end loop;
  insert into toeic.audit_logs(actor_id,action,entity_type,entity_id,changes) values(auth.uid(),
    case when v.id is null then 'question.create' else 'question.update' end,'revision',target,
    jsonb_build_object('part',payload->>'part','topic',payload->>'topic','difficulty',payload->>'difficulty'));
  return target;
end
$$;

create function public.question_transition(target uuid,operation text,note text default null)
returns void language plpgsql security definer set search_path='' as $$
declare v toeic.content_versions%rowtype; issues text[];
begin
  select * into v from toeic.content_versions where id=target for update;
  if not found or not toeic.question_preview_allowed(target) then raise insufficient_privilege; end if;
  if operation='submit' then
    if v.status<>'draft' or v.author_id is distinct from auth.uid() or not toeic.scoped('question','editor')
      then raise insufficient_privilege; end if;
    update toeic.content_versions set status='in_review' where id=target;
  else
    if v.status<>'in_review' or v.author_id is not distinct from auth.uid() or not toeic.scoped('question','reviewer')
      then raise insufficient_privilege; end if;
    if operation='publish' then
      issues:=toeic.practice_issues(target);
      if issues is null or cardinality(issues)>0 then raise check_violation; end if;
      update toeic.content_versions set status='published',reviewer_id=auth.uid(),published_at=statement_timestamp() where id=target;
    elsif operation='reject' then
      if coalesce(length(btrim(note)),0) not between 1 and 500 then raise invalid_parameter_value; end if;
      update toeic.content_versions set status='draft' where id=target;
    else raise invalid_parameter_value;
    end if;
  end if;
  insert into toeic.audit_logs(actor_id,action,entity_type,entity_id,reason)
    values(auth.uid(),'question.'||operation,'revision',target,case when operation='reject' then btrim(note) end);
end
$$;

create or replace function public.transition_revision(target uuid,publish boolean) returns void
language plpgsql security definer set search_path='' as $$
declare v toeic.content_versions;
begin
 select * into v from toeic.content_versions where id=target for update;
 if not found or v.kind in ('score_table','news','story','course','question') or not toeic.visible_version(target) or publish is null then raise insufficient_privilege; end if;
 if publish then
   if not toeic.scoped(v.kind,'reviewer') or v.author_id is not distinct from auth.uid() or v.status<>'in_review' then raise insufficient_privilege; end if;
   update toeic.content_versions set status='published',reviewer_id=auth.uid(),published_at=now() where id=target;
 else
   if not toeic.scoped(v.kind,'editor') or v.author_id is distinct from auth.uid() or v.status<>'draft' then raise insufficient_privilege; end if;
   update toeic.content_versions set status='in_review' where id=target;
 end if;
 insert into toeic.audit_logs(actor_id,action,entity_type,entity_id) values(auth.uid(),case when publish then 'publish' else 'submit_review' end,'revision',target);
end $$;


revoke all on function toeic.practice_assets(uuid,text),toeic.practice_issues(uuid),toeic.practice_available(uuid),
 toeic.practice_owner(uuid),toeic.practice_question(uuid,boolean),toeic.question_preview_allowed(uuid)
 from public,anon,authenticated;
revoke all on function public.start_practice(integer,text,integer,integer,uuid),public.practice_session(uuid),public.practice_history(),
 public.answer_practice(uuid,integer,uuid),public.save_practice_review(uuid,integer,uuid),public.practice_review_list(integer),
 public.practice_media(uuid,integer,text,boolean),public.question_queue(uuid,integer),public.question_preview(uuid),
 public.save_question_draft(uuid,jsonb),public.question_transition(uuid,text,text) from public,anon,authenticated;
grant execute on function public.start_practice(integer,text,integer,integer,uuid),public.practice_session(uuid),public.practice_history(),
 public.answer_practice(uuid,integer,uuid),public.save_practice_review(uuid,integer,uuid),public.practice_review_list(integer),
 public.practice_media(uuid,integer,text,boolean),public.question_queue(uuid,integer),public.question_preview(uuid),
 public.save_question_draft(uuid,jsonb),public.question_transition(uuid,text,text) to authenticated;
commit;
