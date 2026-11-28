begin;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('toeic-listening','toeic-listening',false,20971520,array['audio/mpeg','audio/wav'])
on conflict(id) do update set file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types
where not storage.buckets.public;
do $$ begin
  if exists(select from storage.buckets where id='toeic-listening' and public) then
    raise exception 'TOEIC Listening bucket must be private';
  end if;
end $$;
create function toeic.keep_listening_private() returns trigger language plpgsql set search_path='' as $$
begin
  if new.id='toeic-listening' and new.public is distinct from false then raise check_violation; end if;
  return new;
end
$$;
create trigger keep_toeic_listening_private before insert or update on storage.buckets
  for each row execute function toeic.keep_listening_private();

create table toeic.audio_revisions (
  asset_id uuid primary key references toeic.media_assets(id),
  series_id uuid not null,
  revision integer not null check(revision>0),
  previous_asset_id uuid unique references toeic.audio_revisions(asset_id),
  uploaded_by uuid not null references toeic.profiles(id),
  created_at timestamptz not null default statement_timestamp(),
  unique(series_id,revision),
  check((revision=1)=(previous_asset_id is null))
);
create trigger immutable_audio_revision before update or delete on toeic.audio_revisions
  for each row execute function toeic.reject_mutation();
alter table toeic.audio_revisions enable row level security;

alter table toeic.test_sections add column allow_seek boolean not null default true,
  add column allow_pause boolean not null default true;

create table toeic.exam_audio_claims (
  attempt_id uuid references toeic.attempts(id),
  asset_id uuid references toeic.media_assets(id),
  claimed_at timestamptz not null default statement_timestamp(),
  primary key(attempt_id,asset_id)
);
create trigger immutable_exam_audio_claim before update or delete on toeic.exam_audio_claims
  for each row execute function toeic.reject_mutation();
alter table toeic.exam_audio_claims enable row level security;

create function toeic.is_audio_admin(actor uuid) returns boolean
language sql stable set search_path='' as $$
  select exists(select from toeic.profiles p join toeic.role_assignments r on r.profile_id=p.id
    where p.id=actor and p.suspended_at is null and r.role='admin')
$$;

create function public.register_listening_audio(actor uuid,target uuid,previous uuid,mime text,
  bytes bigint,digest text,duration integer,publisher text,rights text,credit text)
returns uuid language plpgsql security definer set search_path='' as $$
declare source_key uuid; license_key uuid; series uuid:=target; number integer:=1;
  object_path text:='tracks/'||target::text||case when mime='audio/mpeg' then '.mp3' else '.wav' end;
begin
  if not toeic.is_audio_admin(actor) then raise insufficient_privilege; end if;
  if target is null or mime is null or mime not in ('audio/mpeg','audio/wav')
    or bytes is null or bytes not between 1 and 20971520 or duration is null or duration not between 1 and 2700000
    or digest is null or digest !~ '^[a-f0-9]{64}$'
    or coalesce(length(btrim(publisher)),0) not between 1 and 180
    or coalesce(length(btrim(rights)),0) not between 1 and 180
    or coalesce(length(btrim(credit)),0) not between 1 and 500
    then raise invalid_parameter_value; end if;
  if not exists(select from storage.objects o join storage.buckets b on b.id=o.bucket_id
    where b.id='toeic-listening' and not b.public and o.name=object_path) then raise no_data_found; end if;
  if previous is not null then
    select r.series_id,r.revision+1 into series,number from toeic.audio_revisions r where r.asset_id=previous;
    if not found then raise no_data_found; end if;
    perform pg_advisory_xact_lock(hashtextextended(series::text,0));
    if exists(select from toeic.audio_revisions r where r.previous_asset_id=previous) then raise unique_violation; end if;
  end if;
  insert into toeic.content_sources(publisher,source_label)
    values(btrim(publisher),'Listening audio') returning id into source_key;
  insert into toeic.content_licenses(source_id,rights_code,attribution,usage_mode)
    values(source_key,btrim(rights),btrim(credit),'full') returning id into license_key;
  insert into toeic.media_assets(id,license_id,bucket,object_key,mime_type,size_bytes,sha256,duration_ms)
    values(target,license_key,'toeic-listening',object_path,mime,bytes,digest,duration);
  insert into toeic.audio_revisions(asset_id,series_id,revision,previous_asset_id,uploaded_by)
    values(target,series,number,previous,actor);
  insert into toeic.audit_logs(actor_id,action,entity_type,entity_id,changes)
    values(actor,'listening.upload','media',target,jsonb_build_object('revision',number,'previous',previous));
  return target;
end
$$;

create function public.admin_listening_audio()
returns table(id uuid,version integer,prior uuid,mime_type text,size_bytes bigint,sha256 text,duration_ms integer,
  publisher text,license text,attribution text,latest boolean)
language sql stable security definer set search_path='' as $$
  select a.id,r.revision,r.previous_asset_id,a.mime_type,a.size_bytes,a.sha256,a.duration_ms,
    s.publisher,l.rights_code,l.attribution,not exists(select from toeic.audio_revisions n where n.previous_asset_id=r.asset_id)
  from toeic.audio_revisions r join toeic.media_assets a on a.id=r.asset_id
    join toeic.content_licenses l on l.id=a.license_id join toeic.content_sources s on s.id=l.source_id
  where toeic.is_audio_admin(auth.uid()) order by r.created_at desc,r.asset_id limit 100
$$;

create function public.admin_listening_asset(target uuid) returns table(bucket text,object_key text)
language sql stable security definer set search_path='' as $$
  select a.bucket,a.object_key from toeic.audio_revisions r join toeic.media_assets a on a.id=r.asset_id
    join toeic.content_licenses l on l.id=a.license_id join storage.buckets b on b.id=a.bucket and not b.public
  where toeic.is_audio_admin(auth.uid()) and r.asset_id=target and b.id='toeic-listening'
    and l.usage_mode='full' and (l.valid_until is null or l.valid_until>statement_timestamp())
    and exists(select from storage.objects o where o.bucket_id=a.bucket and o.name=a.object_key)
$$;

create function toeic.active_listening_attempt(target uuid) returns boolean
language sql stable set search_path='' as $$
  select exists(select from toeic.attempts a where a.id=target and toeic.active_owner(a.profile_id)
    and a.status='in_progress' and (a.deadline_at is null or a.deadline_at>statement_timestamp()))
$$;

create function public.exam_audio(target uuid,item integer)
returns table(asset_id uuid,bucket text,object_key text,mime_type text,size_bytes bigint,duration_ms integer,
  allow_replay boolean,allow_seek boolean,allow_pause boolean,claimed boolean)
language sql stable security definer set search_path='' as $$
  select a.id,a.bucket,a.object_key,a.mime_type,a.size_bytes,a.duration_ms,
    s.allow_replay,s.allow_replay and s.allow_seek,s.allow_replay and s.allow_pause,
    exists(select from toeic.exam_audio_claims c where c.attempt_id=target and c.asset_id=a.id)
  from toeic.attempts t join toeic.test_items i on i.version_id=t.test_version_id
    join toeic.test_sections s on s.version_id=i.version_id and s.section=i.section
    join lateral(select m.id from toeic.practice_assets(i.question_version_id,'audio') m limit 1) asset on true
    join toeic.media_assets a on a.id=asset.id
  where t.id=target and i.position=item and i.section='listening'
    and toeic.active_listening_attempt(t.id) and a.mime_type in ('audio/mpeg','audio/wav')
    and a.size_bytes<=20971520
$$;

create function public.claim_exam_audio(target uuid,item integer,wanted uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare track record;
begin
  perform 1 from toeic.attempts where id=target and toeic.active_owner(profile_id) for update;
  if not found then return false; end if;
  select * into track from public.exam_audio(target,item);
  if not found or track.asset_id is distinct from wanted or track.allow_replay or track.claimed then return false; end if;
  insert into toeic.exam_audio_claims values(target,wanted,statement_timestamp()) on conflict do nothing;
  return found;
end
$$;

create function public.listening_attempts()
returns table(id uuid,title text,started_at timestamptz,deadline_at timestamptz)
language sql stable security definer set search_path='' as $$
  select a.id,v.title,a.started_at,a.deadline_at from toeic.attempts a
    join toeic.content_versions v on v.id=a.test_version_id
  where a.profile_id=auth.uid() and a.status='in_progress' and toeic.active_listening_attempt(a.id)
    and exists(select from toeic.test_sections s where s.version_id=a.test_version_id and s.section='listening')
  order by a.started_at desc,a.id limit 20
$$;

create function public.listening_attempt(target uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('id',a.id,'title',v.title,'deadline',a.deadline_at,
    'items',coalesce((select jsonb_agg(jsonb_build_object(
      'position',i.position,'stem',q.stem,'part',q.part,'choice',r.choice_id,
      'revision',coalesce(r.revision,0),'marked',coalesce(r.marked_for_review,false),
      'options',(select jsonb_agg(jsonb_build_object('id',ch.id,'position',ch.position,
        'body',case when q.part>2 then ch.body end) order by ch.position) from toeic.choices ch where ch.version_id=q.version_id),
      'audio',case when media.asset_id is not null then jsonb_build_object('id',media.asset_id,'duration',media.duration_ms,
        'replay',media.allow_replay,'seek',media.allow_seek,'pause',media.allow_pause,'claimed',media.claimed) end)
      order by i.position)
    from toeic.test_items i join toeic.question_versions q on q.version_id=i.question_version_id
      left join toeic.responses r on r.attempt_id=a.id and r.position=i.position
      left join lateral public.exam_audio(a.id,i.position) media on true
    where i.version_id=a.test_version_id and i.section='listening'),'[]'::jsonb))
  from toeic.attempts a join toeic.content_versions v on v.id=a.test_version_id
  where a.id=target and toeic.active_listening_attempt(a.id)
$$;

create function public.save_listening_choice(target uuid,item smallint,choice uuid,known_revision integer)
returns integer language plpgsql security definer set search_path='' as $$
declare current_row toeic.responses%rowtype; test uuid;
begin
  select test_version_id into test from toeic.attempts where id=target and toeic.active_owner(profile_id) for update;
  if not found or not toeic.active_listening_attempt(target) then raise no_data_found; end if;
  if not exists(select from toeic.test_items i join toeic.choices c on c.version_id=i.question_version_id
    where i.version_id=test and i.position=item and i.section='listening' and c.id=choice)
    then raise invalid_parameter_value; end if;
  select * into current_row from toeic.responses r where r.attempt_id=target and r.position=item;
  if current_row.choice_id=choice then return current_row.revision; end if;
  if coalesce(current_row.revision,0) is distinct from known_revision then raise unique_violation; end if;
  perform public.save_response(target,item,choice,coalesce(current_row.marked_for_review,false),known_revision+1);
  return known_revision+1;
end
$$;

revoke all on function toeic.is_audio_admin(uuid),toeic.active_listening_attempt(uuid) from public,anon,authenticated;
revoke all on function public.register_listening_audio(uuid,uuid,uuid,text,bigint,text,integer,text,text,text)
  from public,anon,authenticated;
grant execute on function public.register_listening_audio(uuid,uuid,uuid,text,bigint,text,integer,text,text,text) to service_role;
revoke all on function public.admin_listening_audio(),public.admin_listening_asset(uuid),public.exam_audio(uuid,integer),
 public.claim_exam_audio(uuid,integer,uuid),public.listening_attempts(),public.listening_attempt(uuid),
 public.save_listening_choice(uuid,smallint,uuid,integer) from public,anon,authenticated;
grant execute on function public.admin_listening_audio(),public.admin_listening_asset(uuid),public.exam_audio(uuid,integer),
 public.claim_exam_audio(uuid,integer,uuid),public.listening_attempts(),public.listening_attempt(uuid),
 public.save_listening_choice(uuid,smallint,uuid,integer) to authenticated;
commit;
