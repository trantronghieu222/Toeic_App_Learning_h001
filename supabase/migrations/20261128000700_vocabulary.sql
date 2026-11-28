begin;
alter table toeic.vocabulary_entries
  add column level text check (level in ('A1','A2','B1','B2','C1','C2')),
  add column toeic_part smallint check (toeic_part between 1 and 7),
  add column license_id uuid references toeic.content_licenses(id);

create or replace function toeic.require_current_rights(target uuid) returns void language plpgsql set search_path = '' as $$
begin
  if exists (select from toeic.vocabulary_entries w join toeic.content_licenses l on l.id=w.license_id
    where w.version_id=target and l.usage_mode<>'full') or exists (
    select from toeic.content_licenses l
    where l.valid_until <= statement_timestamp() and l.id in (
      select license_id from toeic.vocabulary_entries where version_id = target
      union all select license_id from toeic.question_versions where version_id = target
      union all select license_id from toeic.passage_versions where version_id = target
      union all select license_id from toeic.reading_contents where version_id = target
      union all select license_id from toeic.score_table_versions where version_id = target
      union all select a.license_id from toeic.lesson_activities la join toeic.media_assets a on a.id = la.asset_id
        where la.version_id = target
      union all select a.license_id from toeic.version_media m join toeic.media_assets a on a.id = m.asset_id
        where m.version_id = target
    )
  ) then
    raise exception 'Content rights have expired' using errcode = '23514';
  end if;
end;
$$;

create table toeic.lesson_words (
  version_id uuid not null,
  lesson_id uuid not null,
  word_version_id uuid references toeic.vocabulary_entries(version_id),
  primary key (lesson_id, word_version_id),
  foreign key (lesson_id, version_id) references toeic.lessons(id, version_id)
);
create table toeic.question_words (
  version_id uuid references toeic.question_versions(version_id),
  word_version_id uuid references toeic.vocabulary_entries(version_id),
  primary key (version_id, word_version_id)
);
create trigger freeze_lesson_words before insert or update or delete on toeic.lesson_words
  for each row execute function toeic.guard_version_payload();
create trigger freeze_question_words before insert or update or delete on toeic.question_words
  for each row execute function toeic.guard_version_payload();

create table toeic.vocabulary_sources (
  item_id uuid references toeic.review_items(id),
  source_kind text check (source_kind in ('lesson','question','reading')),
  source_id uuid,
  word_version_id uuid references toeic.vocabulary_entries(version_id),
  primary key (item_id, source_kind, source_id, word_version_id)
);
create table toeic.vocabulary_schedule (
  version smallint check (version > 0),
  rating smallint check (rating between 0 and 3),
  delay_hours smallint not null check (delay_hours > 0),
  primary key (version, rating)
);
insert into toeic.vocabulary_schedule values (1,0,1),(1,1,24),(1,2,72),(1,3,168);
create trigger immutable_vocabulary_schedule before update or delete on toeic.vocabulary_schedule
  for each row execute function toeic.reject_mutation();
alter table toeic.review_events
  add column schedule_version smallint,
  add column session_id uuid,
  add column reviewed_word_version_id uuid references toeic.vocabulary_entries(version_id),
  add foreign key (schedule_version,rating) references toeic.vocabulary_schedule(version,rating);
create index vocabulary_review_latest on toeic.review_events(review_item_id, occurred_at desc, id desc);
create unique index vocabulary_session_rating on toeic.review_events(review_item_id, session_id) where session_id is not null;
alter table toeic.lesson_words enable row level security;
alter table toeic.question_words enable row level security;
alter table toeic.vocabulary_sources enable row level security;
alter table toeic.vocabulary_schedule enable row level security;

create function toeic.published_word(target uuid) returns boolean
language sql stable set search_path='' as $$
  select exists(select from toeic.content_versions v
    left join toeic.vocabulary_entries w on w.version_id=v.id
    left join toeic.content_licenses l on l.id=w.license_id
    where v.id=target and v.kind='word' and v.status='published' and toeic.visible_version(v.id)
      and (w.license_id is null or l.usage_mode='full' and (l.valid_until is null or l.valid_until>statement_timestamp())))
$$;

create function toeic.word_source(word uuid, source_type text, source_id uuid) returns boolean
language sql stable set search_path='' as $$
  select case source_type
    when 'lesson' then exists(select from toeic.lesson_words x join toeic.content_versions v on v.id=x.version_id
      where x.lesson_id=source_id and x.word_version_id=word and v.status='published' and toeic.visible_version(v.id))
    when 'question' then exists(select from toeic.question_words x join toeic.content_versions v on v.id=x.version_id
      where x.version_id=source_id and x.word_version_id=word and v.status='published' and toeic.visible_version(v.id))
    when 'reading' then exists(select from toeic.reading_words x join toeic.content_versions v on v.id=x.version_id
      where x.version_id=source_id and x.word_version_id=word and v.status='published' and toeic.visible_version(v.id))
    else false end
$$;

create function public.vocabulary_audio_asset(target uuid) returns table(bucket text, object_key text)
language sql stable security definer set search_path='' as $$
  select a.bucket,a.object_key from toeic.version_media m
  join toeic.media_assets a on a.id=m.asset_id
  join toeic.content_licenses l on l.id=a.license_id
  where toeic.active_owner(auth.uid()) and toeic.published_word(target)
    and m.version_id=target and m.usage='pronunciation' and a.mime_type like 'audio/%'
    and l.usage_mode='full' and (l.valid_until is null or l.valid_until>statement_timestamp())
  order by a.id limit 1
$$;

create function public.vocabulary_catalog(term text default '', topic_filter text default '',
  level_filter text default '', part_filter integer default null, page_offset integer default 0,
  word_id uuid default null, source_type text default null, source_id uuid default null)
returns table(version_id uuid, lemma text, meaning_vi text, part_of_speech text, ipa text,
  topic text, level text, toeic_part smallint, revision integer, attribution text, original_url text,
  has_audio boolean)
language sql stable security definer set search_path='' as $$
  select w.version_id,w.lemma,w.meaning_vi,w.part_of_speech,w.ipa,w.topic,w.level,w.toeic_part,
    v.revision,l.attribution,s.original_url,exists(select from public.vocabulary_audio_asset(w.version_id))
  from toeic.vocabulary_entries w
  join toeic.content_versions v on v.id=w.version_id
  left join toeic.content_licenses l on l.id=w.license_id
  left join toeic.content_sources s on s.id=l.source_id
  where toeic.active_owner(auth.uid()) and toeic.published_word(w.version_id)
    and (word_id is null or w.version_id=word_id)
    and (word_id is not null or vocabulary_catalog.source_id is not null or not exists (
      select from toeic.content_versions newer where newer.content_id=v.content_id and newer.revision>v.revision
        and toeic.published_word(newer.id)))
    and (coalesce(term,'')='' or strpos(lower(w.lemma),lower(left(term,100)))>0 or strpos(lower(w.meaning_vi),lower(left(term,100)))>0)
    and (coalesce(topic_filter,'')='' or lower(w.topic)=lower(topic_filter))
    and (coalesce(level_filter,'')='' or w.level=level_filter)
    and (part_filter is null or w.toeic_part=part_filter)
    and (vocabulary_catalog.source_id is null and source_type is null or toeic.word_source(w.version_id,source_type,vocabulary_catalog.source_id))
  order by lower(w.lemma),w.version_id limit 25 offset greatest(coalesce(page_offset,0),0)
$$;

create function public.save_vocabulary(target uuid, source_type text default null, source_id uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare owner uuid := auth.uid(); root uuid; item uuid;
begin
  if not toeic.active_owner(owner) then raise insufficient_privilege; end if;
  if not toeic.published_word(target) or
     ((source_type is not null or source_id is not null) and not toeic.word_source(target,source_type,source_id))
  then raise no_data_found; end if;
  select content_id into strict root from toeic.content_versions where id=target;
  perform pg_advisory_xact_lock(hashtextextended(owner::text || root::text,0));
  select i.id into item from toeic.review_items i join toeic.content_versions v on v.id=i.word_version_id
    where i.profile_id=owner and v.content_id=root
    order by (i.archived_at is null) desc,(i.word_version_id=target) desc,i.id limit 1 for update of i;
  if item is null then
    insert into toeic.review_items(profile_id,word_version_id) values(owner,target) returning id into item;
  else
    update toeic.review_items set archived_at=null, word_version_id=target,
      source_reading_version_id=case when word_version_id=target then source_reading_version_id end
    where id=item and (word_version_id=target or (not toeic.published_word(word_version_id) or
      (select revision from toeic.content_versions where id=target) >
      (select revision from toeic.content_versions where id=word_version_id)) and not exists (
      select from toeic.review_items other where other.profile_id=owner and other.word_version_id=target));
    update toeic.review_items set archived_at=null where id=item and archived_at is not null;
  end if;
  if source_type is not null then
    insert into toeic.vocabulary_sources values(item,source_type,source_id,target) on conflict do nothing;
  end if;
  return item;
end
$$;

create function public.update_vocabulary_item(target uuid, new_note text default null, remove_item boolean default false)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not toeic.active_owner(auth.uid()) then raise insufficient_privilege; end if;
  if not coalesce(remove_item,false) and length(new_note)>1000 then raise invalid_parameter_value; end if;
  update toeic.review_items set
    note=case when remove_item then note else nullif(btrim(new_note),'') end,
    archived_at=case when remove_item then coalesce(archived_at,statement_timestamp()) else archived_at end
    where id=target and profile_id=auth.uid() and word_version_id is not null
      and (remove_item or archived_at is null);
  if not found then raise no_data_found; end if;
end
$$;

create function public.rate_vocabulary(target uuid, word_version uuid, grade integer, request_id uuid, session_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  item toeic.review_items%rowtype; prior toeic.review_events%rowtype;
  rated_at timestamptz; due timestamptz; config_version smallint; hours smallint;
begin
  if not toeic.active_owner(auth.uid()) then raise insufficient_privilege; end if;
  if grade is null or grade not between 0 and 3 or request_id is null or session_id is null
    then raise invalid_parameter_value; end if;
  select * into item from toeic.review_items where id=target and profile_id=auth.uid() and word_version_id is not null for update;
  if not found then raise no_data_found; end if;
  select e.* into prior from toeic.review_events e where e.review_item_id=target
    and (e.idempotency_key=request_id or e.session_id=rate_vocabulary.session_id)
    order by (e.idempotency_key=request_id) desc limit 1;
  if found then
    if prior.rating<>grade or prior.session_id is distinct from session_id or prior.reviewed_word_version_id is distinct from word_version then raise unique_violation; end if;
    return jsonb_build_object('rating',prior.rating,'due_at',prior.next_due_at,'schedule_version',prior.schedule_version);
  end if;
  rated_at := clock_timestamp();
  if item.archived_at is not null or not toeic.published_word(item.word_version_id) then raise no_data_found; end if;
  if item.word_version_id is distinct from word_version or item.due_at>rated_at then raise unique_violation; end if;
  select version,delay_hours into strict config_version,hours from toeic.vocabulary_schedule
    where rating=grade and version=(select max(ready.version) from (
      select version from toeic.vocabulary_schedule group by version having count(*)=4) ready);
  due := rated_at + make_interval(hours=>hours);
  insert into toeic.review_events(review_item_id,rating,occurred_at,next_due_at,idempotency_key,schedule_version,session_id,reviewed_word_version_id)
    values(target,grade,rated_at,due,request_id,config_version,session_id,item.word_version_id);
  update toeic.review_items set due_at=due where id=target;
  return jsonb_build_object('rating',grade,'due_at',due,'schedule_version',config_version);
end
$$;

create function toeic.vocabulary_day_start(instant timestamptz, zone text) returns timestamptz
language sql stable set search_path='' as $$
  select date_trunc('day',instant at time zone zone) at time zone zone
$$;

create function public.vocabulary_notebook(mode text default 'all', page_offset integer default 0)
returns table(id uuid, version_id uuid, lemma text, meaning_vi text, note text,
  due_at timestamptz, last_rating smallint, due_status text)
language sql stable security definer set search_path='' as $$
  select i.id,i.word_version_id,w.lemma,w.meaning_vi,i.note,i.due_at,e.rating,
    case when i.due_at < toeic.vocabulary_day_start(statement_timestamp(),p.timezone) then 'overdue'
         when i.due_at <= statement_timestamp() then 'due' else 'upcoming' end
  from toeic.review_items i join toeic.profiles p on p.id=i.profile_id
  left join toeic.vocabulary_entries w on w.version_id=i.word_version_id and toeic.published_word(i.word_version_id)
  left join lateral (select rating from toeic.review_events where review_item_id=i.id order by occurred_at desc,id desc limit 1) e on true
  where i.profile_id=auth.uid() and toeic.active_owner(i.profile_id) and i.word_version_id is not null and i.archived_at is null
    and (mode='all' or mode='forgotten' and e.rating<=1 or mode='due' and w.version_id is not null and i.due_at<=statement_timestamp()
      or mode='overdue' and w.version_id is not null and i.due_at < toeic.vocabulary_day_start(statement_timestamp(),p.timezone))
  order by i.due_at,i.id limit 25 offset greatest(coalesce(page_offset,0),0)
$$;

create function public.vocabulary_stats() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'saved',(select count(*) from toeic.review_items i where i.profile_id=p.id and i.word_version_id is not null and i.archived_at is null),
    'due',(select count(*) from toeic.review_items i where i.profile_id=p.id and i.word_version_id is not null and i.archived_at is null
      and i.due_at<=statement_timestamp() and toeic.published_word(i.word_version_id)),
    'reviewed_today',(select count(distinct i.id) from toeic.review_items i join toeic.review_events e on e.review_item_id=i.id
      where i.profile_id=p.id and i.word_version_id is not null
        and e.occurred_at >= toeic.vocabulary_day_start(statement_timestamp(),p.timezone)),
    'remembered',(select count(*) from toeic.review_items i
      join lateral (select rating from toeic.review_events where review_item_id=i.id order by occurred_at desc,id desc limit 1) e on true
      where i.profile_id=p.id and i.word_version_id is not null and i.archived_at is null and e.rating>=2))
  from toeic.profiles p where p.id=auth.uid() and toeic.active_owner(p.id)
$$;

revoke all on function toeic.published_word(uuid),toeic.word_source(uuid,text,uuid) from public,anon,authenticated;
revoke all on function public.vocabulary_catalog(text,text,text,integer,integer,uuid,text,uuid),
 public.vocabulary_audio_asset(uuid),public.save_vocabulary(uuid,text,uuid),public.update_vocabulary_item(uuid,text,boolean),
 public.rate_vocabulary(uuid,uuid,integer,uuid,uuid),public.vocabulary_notebook(text,integer),public.vocabulary_stats() from public,anon,authenticated;
grant execute on function public.vocabulary_catalog(text,text,text,integer,integer,uuid,text,uuid),
 public.vocabulary_audio_asset(uuid),public.save_vocabulary(uuid,text,uuid),public.update_vocabulary_item(uuid,text,boolean),
 public.rate_vocabulary(uuid,uuid,integer,uuid,uuid),public.vocabulary_notebook(text,integer),public.vocabulary_stats() to authenticated;
commit;
