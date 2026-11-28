begin;
alter table toeic.content_sources add column original_updated_on date
  check (original_updated_on is null or original_updated_on >= original_published_on);
alter table toeic.reading_questions add column skill text not null default 'detail'
  check (skill in ('main_idea','detail'));
alter table toeic.reading_responses add column is_correct boolean;
update toeic.reading_responses r set is_correct=c.is_correct from toeic.choices c
  where c.version_id=r.question_version_id and c.id=r.choice_id;
alter table toeic.reading_responses alter column is_correct set not null;

create table toeic.reading_marks (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null,
  section_position smallint not null,
  word_version_id uuid not null,
  sentence text not null check (length(sentence) between 1 and 1000),
  term text not null check (length(term) between 1 and 100),
  foreign key (version_id,section_position) references toeic.reading_sections(version_id,position),
  foreign key (version_id,word_version_id) references toeic.reading_words(version_id,word_version_id),
  unique (version_id,section_position,sentence,term)
);
create trigger freeze_reading_marks before insert or update or delete on toeic.reading_marks
  for each row execute function toeic.guard_version_payload();
create table toeic.saved_reading_marks (
  item_id uuid references toeic.review_items(id),
  mark_id uuid references toeic.reading_marks(id),
  primary key (item_id,mark_id)
);
create table toeic.reading_approvals (
  version_id uuid primary key references toeic.reading_contents(version_id),
  reviewer_id uuid not null references toeic.profiles(id),
  reviewed_at timestamptz not null default statement_timestamp()
);
alter table toeic.reading_marks enable row level security;
alter table toeic.saved_reading_marks enable row level security;
alter table toeic.reading_approvals enable row level security;

-- Reading progress is written only through the checked RPC.
revoke update on public.reading_progress,toeic.reading_progress from authenticated;
revoke update(last_section,completed_at) on public.reading_progress,toeic.reading_progress from authenticated;

create policy reading_sections_scope on toeic.reading_sections as restrictive for select to anon,authenticated
  using(exists(select from toeic.content_versions v where v.id=version_id and v.status='published'
    and toeic.visible_version(v.id)));

create function public.reading_library(kind_filter text default '', level_filter text default '',
  topic_filter text default '', max_minutes integer default null, state_filter text default '',
  page_offset integer default 0, target uuid default null)
returns table(version_id uuid,title text,kind toeic.content_kind,revision integer,level text,topic text,
  reading_minutes smallint,is_demo boolean,usage_mode text,rights_code text,attribution text,
  publisher text,author text,original_url text,original_published_on date,original_updated_on date,
  rights_expired boolean,body_available boolean,last_section smallint,completed_at timestamptz)
language sql stable security definer set search_path='' as $$
  select r.version_id,v.title,r.kind,v.revision,r.level,r.topic,r.reading_minutes,c.is_demo,l.usage_mode,
    l.rights_code,l.attribution,s.publisher,s.author,s.original_url,s.original_published_on,s.original_updated_on,
    coalesce(l.valid_until<=statement_timestamp(),false),
    l.usage_mode<>'link_only' and toeic.visible_version(v.id),p.last_section,p.completed_at
  from toeic.reading_contents r join toeic.content_versions v on v.id=r.version_id
  join toeic.content c on c.id=v.content_id
  join toeic.content_licenses l on l.id=r.license_id join toeic.content_sources s on s.id=l.source_id
  left join toeic.reading_progress p on p.profile_id=auth.uid() and p.version_id=r.version_id
  where toeic.active_owner(auth.uid()) and v.status='published' and v.published_at<=statement_timestamp()
    and v.withdrawn_at is null and c.archived_at is null
    and (target is not null and r.version_id=target or target is null and not exists (
      select from toeic.content_versions n where n.content_id=v.content_id and n.revision>v.revision
        and n.status='published' and n.published_at<=statement_timestamp() and n.withdrawn_at is null))
    and (kind_filter='' or r.kind::text=kind_filter) and (level_filter='' or r.level=level_filter)
    and (topic_filter='' or lower(r.topic)=lower(topic_filter))
    and (max_minutes is null or r.reading_minutes<=max_minutes)
    and (state_filter='' or state_filter='read' and p.completed_at is not null or state_filter='unread' and p.completed_at is null
      or state_filter='recent' and not c.is_demo and coalesce(l.valid_until>statement_timestamp(),true)
        and case when r.kind='news' then s.original_published_on between statement_timestamp()::date-6 and statement_timestamp()::date
          else v.published_at>=statement_timestamp()-interval '7 days' end)
  order by v.published_at desc,v.id limit 25 offset least(24000,greatest(coalesce(page_offset,0),0))
$$;

create function public.reading_payload(target uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'sections',coalesce((select jsonb_agg(jsonb_build_object('position',s.position,'body',s.body) order by s.position)
      from toeic.reading_sections s where s.version_id=target),'[]'::jsonb),
    'marks',coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'position',m.section_position,
      'word',m.word_version_id,'sentence',m.sentence,'term',m.term,'lemma',w.lemma,'meaning',w.meaning_vi,
      'ipa',w.ipa,'audio',exists(select from public.vocabulary_audio_asset(m.word_version_id)),
      'examples',coalesce((select jsonb_agg(jsonb_build_object('english',e.sentence_en,'translation',e.translation_vi) order by e.position)
        from toeic.vocabulary_examples e where e.version_id=w.version_id),'[]'::jsonb)) order by m.id)
      from toeic.reading_marks m join toeic.vocabulary_entries w on w.version_id=m.word_version_id
      where m.version_id=target and toeic.published_word(m.word_version_id)),'[]'::jsonb),
    'questions',coalesce((select jsonb_agg(jsonb_build_object('id',q.version_id,'stem',q.stem,'skill',rq.skill,
      'choices',(select jsonb_agg(jsonb_build_object('id',c.id,'body',c.body) order by c.position)
        from toeic.choices c where c.version_id=q.version_id),
      'answer',case when a.choice_id is not null then jsonb_build_object('choice',a.choice_id,'correct',a.is_correct,
        'explanation',q.explanation) end) order by rq.position)
      from toeic.reading_questions rq join toeic.question_versions q on q.version_id=rq.question_version_id
      join toeic.content_versions v on v.id=q.version_id and v.status='published' and toeic.visible_version(v.id)
      left join toeic.reading_responses a on a.profile_id=auth.uid() and a.version_id=target and a.question_version_id=q.version_id
      where rq.version_id=target),'[]'::jsonb))
  from public.reading_library(target=>target) r where r.body_available
$$;

create function public.record_reading(target uuid, section integer, finish boolean default false)
returns void language plpgsql security definer set search_path='' as $$
declare final_section integer;
begin
  if not toeic.active_owner(auth.uid()) then raise insufficient_privilege; end if;
  if not exists(select from public.reading_library(target=>target) r where r.body_available) then raise no_data_found; end if;
  select max(position) into final_section from toeic.reading_sections where version_id=target;
  if not exists(select from toeic.reading_sections where version_id=target and position=section)
    or coalesce(finish,false) and final_section<>section then raise invalid_parameter_value; end if;
  insert into toeic.reading_progress as p(profile_id,version_id,last_section,completed_at)
    values(auth.uid(),target,section,case when finish then statement_timestamp() end)
    on conflict(profile_id,version_id) do update set last_section=greatest(p.last_section,excluded.last_section),
      completed_at=coalesce(p.completed_at,excluded.completed_at),updated_at=statement_timestamp();
end
$$;

create function public.answer_reading(target uuid, question uuid, choice uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare chosen boolean; explanation text; answer toeic.reading_responses%rowtype;
begin
  if not toeic.active_owner(auth.uid()) then raise insufficient_privilege; end if;
  if not exists(select from public.reading_library(target=>target) r where r.body_available) then raise no_data_found; end if;
  select c.is_correct,q.explanation into chosen,explanation from toeic.reading_questions r
    join toeic.question_versions q on q.version_id=r.question_version_id
    join toeic.content_versions v on v.id=q.version_id and v.status='published' and toeic.visible_version(v.id)
    join toeic.choices c on c.version_id=q.version_id and c.id=choice
    where r.version_id=target and q.version_id=question;
  if not found then raise no_data_found; end if;
  insert into toeic.reading_progress(profile_id,version_id) values(auth.uid(),target) on conflict do nothing;
  insert into toeic.reading_responses(profile_id,version_id,question_version_id,choice_id,is_correct)
    values(auth.uid(),target,question,choice,chosen) on conflict do nothing;
  select * into strict answer from toeic.reading_responses
    where profile_id=auth.uid() and version_id=target and question_version_id=question;
  return jsonb_build_object('choice',answer.choice_id,'correct',answer.is_correct,'explanation',explanation);
end
$$;

create function public.save_reading_mark(target uuid, mark uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare word uuid; item uuid;
begin
  if not toeic.active_owner(auth.uid()) then raise insufficient_privilege; end if;
  select m.word_version_id into word from toeic.reading_marks m where m.id=mark and m.version_id=target;
  if not found or not exists(select from public.reading_library(target=>target) r where r.body_available)
    then raise no_data_found; end if;
  item := public.save_vocabulary(word,'reading',target);
  insert into toeic.saved_reading_marks values(item,mark) on conflict do nothing;
  return item;
end
$$;

create function public.my_reading_word_sources(items uuid[])
returns table(item_id uuid, version_id uuid, title text, mark_id uuid, sentence text)
language sql stable security definer set search_path='' as $$
  select i.id,m.version_id,v.title,m.id,m.sentence from toeic.saved_reading_marks sm
    join toeic.review_items i on i.id=sm.item_id join toeic.reading_marks m on m.id=sm.mark_id
    join toeic.content_versions v on v.id=m.version_id
    join toeic.reading_contents r on r.version_id=v.id join toeic.content_licenses l on l.id=r.license_id
  where i.id=any(items) and i.profile_id=auth.uid() and i.archived_at is null and toeic.active_owner(i.profile_id)
    and v.status='published' and l.usage_mode<>'link_only' and toeic.visible_version(v.id)
  order by i.id,m.id
$$;

create or replace function public.transition_revision(target uuid,publish boolean) returns void
language plpgsql security definer set search_path='' as $$
declare v toeic.content_versions;
begin
 select * into v from toeic.content_versions where id=target for update;
 if not found or v.kind in ('score_table','news','story') or not toeic.visible_version(target) or publish is null then raise insufficient_privilege; end if;
 if publish then
   if not toeic.scoped(v.kind,'reviewer') or v.author_id is not distinct from auth.uid() or v.status<>'in_review' then raise insufficient_privilege; end if;
   update toeic.content_versions set status='published',reviewer_id=auth.uid(),published_at=now() where id=target;
 else
   if not toeic.scoped(v.kind,'editor') or v.author_id is distinct from auth.uid() or v.status<>'draft' then raise insufficient_privilege; end if;
   update toeic.content_versions set status='in_review' where id=target;
 end if;
 insert into toeic.audit_logs(actor_id,action,entity_type,entity_id) values(auth.uid(),case when publish then 'publish' else 'submit_review' end,'revision',target);
end $$;

create function public.reading_edit(target uuid, payload jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  k toeic.content_kind; v toeic.content_versions%rowtype; root uuid; revision_no integer;
  source_key uuid; license_key uuid; usage text; summary text; paragraph jsonb; n integer := 0;
  annotation jsonb; question jsonb; annotation_word uuid; section_no smallint; reading_title text;
begin
  if jsonb_typeof(payload) is distinct from 'object' then raise invalid_parameter_value; end if;
  k := (payload->>'kind')::toeic.content_kind;
  if k is null or k not in ('news','story') or not toeic.scoped(k,'editor') then raise insufficient_privilege; end if;
  usage := payload->>'usage';
  reading_title := btrim(payload->>'title');
  if coalesce(length(reading_title),0) not between 1 and 180
    or coalesce(length(btrim(payload->>'topic')),0) not between 1 and 100
    or coalesce(length(btrim(payload->>'publisher')),0) not between 1 and 180
    or coalesce(length(btrim(payload->>'rights')),0) not between 1 and 180
    or coalesce(length(btrim(payload->>'attribution')),0) not between 1 and 500
    or usage is null or usage not in ('full','excerpt','link_only')
    or payload->>'url' is not null and payload->>'url' !~* '^https?://[a-z0-9][^[:space:]\\]*$'
    or split_part(split_part(split_part(split_part(payload->>'url','://',2),'/',1),'?',1),'#',1) like '%@%'
    or coalesce(length(payload->>'url'),0)>2048
    or k='news' and (nullif(btrim(payload->>'author'),'') is null or payload->>'url' is null
      or payload->>'posted' is null or payload->>'updated' is null)
    or usage='link_only' and payload->>'url' is null then raise invalid_parameter_value; end if;
  if jsonb_typeof(payload->'sections') is distinct from 'array'
    or jsonb_typeof(payload->'marks') is distinct from 'array'
    or jsonb_typeof(payload->'questions') is distinct from 'array' then raise invalid_parameter_value; end if;
  select coalesce(string_agg(value,' '),'') into summary from jsonb_array_elements_text(payload->'sections');
  if (usage='link_only') <> (jsonb_array_length(payload->'sections')=0)
    or length(summary)>(case when usage='excerpt' then 1200 else 30000 end)
    or jsonb_array_length(payload->'sections')>100 or jsonb_array_length(payload->'marks')>100
    or jsonb_array_length(payload->'questions')>30
    or usage='link_only' and jsonb_array_length(payload->'questions')>0
    then raise invalid_parameter_value; end if;

  if target is null then
    if payload->>'previous' is not null then
      select c.id into root from toeic.content c join toeic.content_versions previous on previous.content_id=c.id
        where previous.id=(payload->>'previous')::uuid and previous.kind=k and previous.status='published'
          and c.archived_at is null for update of c;
      if not found then raise no_data_found; end if;
      select max(cv.revision)+1 into revision_no from toeic.content_versions cv where cv.content_id=root;
    else
      insert into toeic.content(kind,slug) values(k,payload->>'slug') returning id into root;
      revision_no := 1;
    end if;
    insert into toeic.content_versions(content_id,kind,revision,title,author_id)
      values(root,k,revision_no,reading_title,auth.uid()) returning id into target;
  else
    select * into v from toeic.content_versions where id=target for update;
    if not found or v.author_id is distinct from auth.uid() or v.status<>'draft' or v.kind<>k
      or not toeic.visible_version(target) then raise insufficient_privilege; end if;
    update toeic.content_versions set title=reading_title where id=target;
    delete from toeic.reading_marks where version_id=target;
    delete from toeic.reading_words where version_id=target;
    delete from toeic.reading_questions where version_id=target;
    delete from toeic.reading_sections where version_id=target;
  end if;
  insert into toeic.content_sources(publisher,author,original_url,original_published_on,original_updated_on,reviewed_on)
    values(btrim(payload->>'publisher'),nullif(btrim(payload->>'author'),''),payload->>'url',(payload->>'posted')::date,
      (payload->>'updated')::date,statement_timestamp()::date) returning id into source_key;
  insert into toeic.content_licenses(source_id,rights_code,attribution,usage_mode,valid_until)
    values(source_key,btrim(payload->>'rights'),btrim(payload->>'attribution'),usage,(payload->>'expires')::timestamptz)
    returning id into license_key;
  insert into toeic.reading_contents(version_id,kind,level,topic,reading_minutes,license_id)
    values(target,k,payload->>'level',btrim(payload->>'topic'),(payload->>'minutes')::smallint,license_key)
    on conflict(version_id) do update set level=excluded.level,topic=excluded.topic,
      reading_minutes=excluded.reading_minutes,license_id=excluded.license_id;
  for paragraph in select value from jsonb_array_elements(payload->'sections') loop
    if jsonb_typeof(paragraph)<>'string' or btrim(paragraph#>>'{}')='' then raise invalid_parameter_value; end if;
    n := n+1;
    insert into toeic.reading_sections values(target,n,paragraph#>>'{}');
  end loop;
  for annotation in select value from jsonb_array_elements(payload->'marks') loop
    annotation_word := (annotation->>'word')::uuid;
    section_no := (annotation->>'section')::smallint;
    if not toeic.published_word(annotation_word)
      or not exists(select from toeic.reading_sections s where s.version_id=target and s.position=section_no
        and strpos(s.body,annotation->>'sentence')>0)
      or coalesce(strpos(annotation->>'sentence',annotation->>'term'),0)<1 then raise invalid_parameter_value; end if;
    insert into toeic.reading_words values(target,annotation_word) on conflict do nothing;
    insert into toeic.reading_marks(version_id,section_position,word_version_id,sentence,term)
      values(target,section_no,annotation_word,annotation->>'sentence',annotation->>'term');
  end loop;
  n := 0;
  for question in select value from jsonb_array_elements(payload->'questions') loop
    if not exists(select from toeic.content_versions q where q.id=(question->>'id')::uuid
      and q.kind='question' and q.status='published' and toeic.visible_version(q.id)) then raise invalid_parameter_value; end if;
    n := n+1;
    insert into toeic.reading_questions(version_id,question_version_id,position,skill)
      values(target,(question->>'id')::uuid,n,question->>'skill');
  end loop;
  return target;
end
$$;

create function public.reading_transition(target uuid, operation text, note text default null) returns void
language plpgsql security definer set search_path='' as $$
declare v toeic.content_versions%rowtype; approved_by uuid;
begin
  select * into v from toeic.content_versions where id=target for update;
  if not found or v.kind not in ('story','news') or not toeic.visible_version(target) then raise insufficient_privilege; end if;
  if operation='submit' then
    if v.status<>'draft' or v.author_id is distinct from auth.uid() or not toeic.scoped(v.kind,'editor')
      then raise insufficient_privilege; end if;
    update toeic.content_versions set status='in_review' where id=target;
  else
    if v.status<>'in_review' or v.author_id is not distinct from auth.uid() or not toeic.scoped(v.kind,'reviewer')
      then raise insufficient_privilege; end if;
    select reviewer_id into approved_by from toeic.reading_approvals where version_id=target;
    case operation
      when 'approve' then
        if approved_by is not null then raise insufficient_privilege; end if;
        perform toeic.require_current_rights(target);
        insert into toeic.reading_approvals(version_id,reviewer_id) values(target,auth.uid());
      when 'reject' then
        if coalesce(length(btrim(note)),0) not between 1 and 500 then raise invalid_parameter_value; end if;
        delete from toeic.reading_approvals where version_id=target;
        update toeic.content_versions set status='draft' where id=target;
      when 'publish' then
        if approved_by is distinct from auth.uid() then raise insufficient_privilege; end if;
        update toeic.content_versions set status='published',reviewer_id=approved_by,published_at=statement_timestamp() where id=target;
      else raise invalid_parameter_value;
    end case;
  end if;
  insert into toeic.audit_logs(actor_id,action,entity_type,entity_id,reason)
    values(auth.uid(),'reading.'||operation,'revision',target,case when operation='reject' then btrim(note) end);
end
$$;

create function public.reading_editorial(target uuid default null)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'editor',array(select k from unnest(array['story','news']::toeic.content_kind[]) k where toeic.scoped(k,'editor')),
    'reviewer',array(select k from unnest(array['story','news']::toeic.content_kind[]) k where toeic.scoped(k,'reviewer')),
    'entries',coalesce((select jsonb_agg(to_jsonb(entries)) from (
      select v.id,v.kind,v.title,v.status,v.revision,v.author_id,approval.reviewer_id as approved_by,
        l.usage_mode,l.valid_until,l.rights_code,l.attribution,s.publisher,s.author,s.original_url,
        s.original_published_on,s.original_updated_on,r.topic,r.level,r.reading_minutes,
        (select a.reason from toeic.audit_logs a where a.entity_id=v.id and a.action='reading.reject'
          order by a.id desc limit 1) as rejection,
        case when target is not null then array(select body from toeic.reading_sections where version_id=v.id order by position) end as sections,
        case when target is not null then (select jsonb_agg(jsonb_build_object('word',m.word_version_id,'section',m.section_position,
          'sentence',m.sentence,'term',m.term) order by m.id) from toeic.reading_marks m where m.version_id=v.id) end as marks,
        case when target is not null then (select jsonb_agg(jsonb_build_object('id',q.question_version_id,'skill',q.skill) order by q.position)
          from toeic.reading_questions q where q.version_id=v.id) end as questions
      from toeic.content_versions v join toeic.reading_contents r on r.version_id=v.id
      join toeic.content_licenses l on l.id=r.license_id join toeic.content_sources s on s.id=l.source_id
      left join toeic.reading_approvals approval on approval.version_id=v.id
      where (target is null or target=v.id) and (toeic.scoped(v.kind,'editor') and v.author_id=auth.uid()
        or toeic.scoped(v.kind,'reviewer') and v.status in ('in_review','published'))
        and exists(select from toeic.content c where c.id=v.content_id and c.archived_at is null)
      order by (v.status='in_review') desc,v.id limit 100
    ) entries),'[]'::jsonb))
$$;

revoke all on function public.reading_library(text,text,text,integer,text,integer,uuid),
 public.reading_payload(uuid),public.record_reading(uuid,integer,boolean),public.answer_reading(uuid,uuid,uuid),
 public.save_reading_mark(uuid,uuid),public.my_reading_word_sources(uuid[]),public.reading_edit(uuid,jsonb),
 public.reading_transition(uuid,text,text),public.reading_editorial(uuid) from public,anon,authenticated;
grant execute on function public.reading_library(text,text,text,integer,text,integer,uuid),
 public.reading_payload(uuid),public.record_reading(uuid,integer,boolean),public.answer_reading(uuid,uuid,uuid),
 public.save_reading_mark(uuid,uuid),public.my_reading_word_sources(uuid[]),public.reading_edit(uuid,jsonb),
 public.reading_transition(uuid,text,text),public.reading_editorial(uuid) to authenticated;
commit;
