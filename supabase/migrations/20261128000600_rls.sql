begin;

-- Scopes are additive to an active editorial role. No implicit global scope.
create table toeic.editorial_scopes (
  profile_id uuid references toeic.profiles(id),
  kind toeic.content_kind,
  primary key (profile_id, kind)
);

do $$
declare t regclass;
begin
  for t in select oid::regclass from pg_class
    where relnamespace='toeic'::regnamespace and relkind in ('r','p')
  loop execute format('alter table %s enable row level security',t); end loop;
end $$;

grant usage on schema toeic to authenticated, anon;
create function toeic.active_owner(owner_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from toeic.profiles where id=auth.uid() and id=owner_id and suspended_at is null)
$$;
create function toeic.scoped(k toeic.content_kind, wanted toeic.app_role) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select from toeic.editorial_scopes s join toeic.role_assignments r using(profile_id)
   where s.profile_id=auth.uid() and toeic.active_owner(s.profile_id) and s.kind=k and r.role=wanted)
$$;
create function toeic.visible_version(target uuid) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare v toeic.content_versions;
begin
  select cv.* into v from toeic.content_versions cv join toeic.content c on c.id=cv.content_id
    where cv.id=target and c.archived_at is null and cv.withdrawn_at is null;
  if not found then return false; end if;
  if v.status <> 'published' then
    return toeic.scoped(v.kind,'editor') or toeic.scoped(v.kind,'reviewer');
  end if;
  if v.published_at > statement_timestamp() then return false; end if;
  perform toeic.require_current_rights(v.id);
  return true;
exception when check_violation then return false;
end $$;
revoke all on function toeic.active_owner(uuid),toeic.scoped(toeic.content_kind,toeic.app_role),toeic.visible_version(uuid) from public;
grant execute on function toeic.active_owner(uuid) to authenticated;
grant execute on function toeic.visible_version(uuid) to anon,authenticated;

-- Only the safe catalog columns and content payloads have grants.
create policy visible_revision on toeic.content_versions for select to anon,authenticated using(toeic.visible_version(id));
grant select(id,content_id,kind,revision,title,status,published_at) on toeic.content_versions to anon,authenticated;
create view public.content_catalog with (security_invoker=true) as
 select id,content_id,kind,revision,title,status,published_at from toeic.content_versions;
revoke all on public.content_catalog from public,anon,authenticated;
grant select on public.content_catalog to anon,authenticated;

do $$
declare t text;
begin
 foreach t in array array['course_versions','course_modules','lessons','vocabulary_entries','vocabulary_examples','reading_contents','reading_sections'] loop
   execute format('create policy visible_payload on toeic.%I for select to anon,authenticated using(toeic.visible_version(version_id))',t);
   execute format('grant select on toeic.%I to anon,authenticated',t);
 end loop;
 foreach t in array array['attempts','enrollments','lesson_progress','reading_progress','reading_responses','review_items','study_plans','notification_preferences','notification_events'] loop
   execute format('create policy owner_read on toeic.%I for select to authenticated using(toeic.active_owner(profile_id))',t);
   execute format('grant select on toeic.%I to authenticated',t);
 end loop;
 foreach t in array array['responses','attempt_results'] loop
   execute format('create policy attempt_owner on toeic.%I for select to authenticated using(exists(select from toeic.attempts a where a.id=attempt_id))',t);
   execute format('grant select on toeic.%I to authenticated',t);
 end loop;
end $$;

create policy plan_owner on toeic.study_tasks for select to authenticated using(exists(select from toeic.study_plans p where p.id=plan_id));
create policy item_owner on toeic.review_events for select to authenticated using(exists(select from toeic.review_items i where i.id=review_item_id));
grant select on toeic.study_tasks,toeic.review_events to authenticated;

create policy preferences_insert on toeic.notification_preferences for insert to authenticated with check(toeic.active_owner(profile_id));
grant insert(profile_id,channel,enabled,reminder_time,quiet_start,quiet_end) on toeic.notification_preferences to authenticated;
do $$
declare t text;
begin
 foreach t in array array['notification_preferences','lesson_progress','reading_progress','review_items'] loop
   execute format('create policy owner_edit on toeic.%I for update to authenticated using(toeic.active_owner(profile_id)) with check(toeic.active_owner(profile_id))',t);
 end loop;
end $$;
grant update(enabled,reminder_time,quiet_start,quiet_end) on toeic.notification_preferences to authenticated;
grant update(progress_percent,completed_at) on toeic.lesson_progress to authenticated;
grant update(last_section,completed_at) on toeic.reading_progress to authenticated;
grant update(note,archived_at) on toeic.review_items to authenticated;

-- Expose only selected RLS-backed resources through PostgREST.
create view public.my_attempts with (security_invoker=true) as select * from toeic.attempts;
revoke all on public.my_attempts from public,anon,authenticated;
grant select on public.my_attempts to authenticated;

-- Explicit invoker views preserve the private base schema and column allowlists.
do $$
declare t text;
begin
 foreach t in array array['course_versions','course_modules','lessons','vocabulary_entries','vocabulary_examples','reading_contents','reading_sections','enrollments','lesson_progress','reading_progress','reading_responses','review_items','review_events','study_plans','study_tasks','notification_preferences','notification_events','responses','attempt_results'] loop
   execute format('create view public.%I with (security_invoker=true) as select * from toeic.%I',t,t);
   execute format('revoke all on public.%I from public,anon,authenticated',t);
   execute format('grant select on public.%I to authenticated',t);
 end loop;
end $$;
grant select on public.course_versions,public.course_modules,public.lessons,public.vocabulary_entries,public.vocabulary_examples,public.reading_contents,public.reading_sections to anon;
grant update(enabled,reminder_time,quiet_start,quiet_end),insert(profile_id,channel,enabled,reminder_time,quiet_start,quiet_end) on public.notification_preferences to authenticated;
grant update(progress_percent,completed_at) on public.lesson_progress to authenticated;
grant update(last_section,completed_at) on public.reading_progress to authenticated;
grant update(note,archived_at) on public.review_items to authenticated;

-- Response trigger locks the parent; do not grant the caller UPDATE on attempts.
create function public.save_response(target uuid,item smallint,choice uuid,marked boolean,rev integer)
returns void language plpgsql security definer set search_path='' as $$
declare attempt toeic.attempts; question uuid;
begin
 select * into attempt from toeic.attempts where id=target and toeic.active_owner(profile_id) for update;
 if not found then raise insufficient_privilege; end if;
 select question_version_id into strict question from toeic.test_items where version_id=attempt.test_version_id and position=item;
 insert into toeic.responses(attempt_id,test_version_id,position,question_version_id,choice_id,marked_for_review,revision)
 values(target,attempt.test_version_id,item,question,choice,marked,rev)
 on conflict(attempt_id,position) do update set choice_id=excluded.choice_id,marked_for_review=excluded.marked_for_review,revision=excluded.revision;
end $$;

-- One complete, scoped authoring workflow. Bind author and reviewer to auth.uid().
create function public.save_word(target uuid,slug text,title text,lemma text,meaning text,pos text,topic text)
returns uuid language plpgsql security definer set search_path='' as $$
declare root uuid;
begin
 if not toeic.scoped('word','editor') then raise insufficient_privilege; end if;
 if target is null then
  insert into toeic.content(kind,slug) values('word',slug) returning id into root;
  insert into toeic.content_versions(content_id,kind,revision,title,author_id)
    values(root,'word',1,title,auth.uid()) returning id into target;
 else
  update toeic.content_versions v set title=save_word.title where v.id=target and kind='word'
    and status='draft' and author_id=auth.uid() and toeic.visible_version(v.id);
  if not found then raise insufficient_privilege; end if;
 end if;
 insert into toeic.vocabulary_entries(version_id,lemma,meaning_vi,part_of_speech,topic)
 values(target,lemma,meaning,pos,topic) on conflict(version_id) do update set
 lemma=excluded.lemma,meaning_vi=excluded.meaning_vi,part_of_speech=excluded.part_of_speech,topic=excluded.topic;
 return target;
end $$;

create function public.transition_revision(target uuid,publish boolean) returns void
language plpgsql security definer set search_path='' as $$
declare v toeic.content_versions;
begin
 select * into v from toeic.content_versions where id=target for update;
 if not found or v.kind='score_table' or not toeic.visible_version(target) or publish is null then raise insufficient_privilege; end if;
 if publish then
   if not toeic.scoped(v.kind,'reviewer') or v.author_id is not distinct from auth.uid() or v.status<>'in_review' then raise insufficient_privilege; end if;
   update toeic.content_versions set status='published',reviewer_id=auth.uid(),published_at=now() where id=target;
 else
   if not toeic.scoped(v.kind,'editor') or v.author_id is distinct from auth.uid() or v.status<>'draft' then raise insufficient_privilege; end if;
   update toeic.content_versions set status='in_review' where id=target;
 end if;
 insert into toeic.audit_logs(actor_id,action,entity_type,entity_id) values(auth.uid(),case when publish then 'publish' else 'submit_review' end,'revision',target);
end $$;

create function public.archive_content(target uuid,reason text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not toeic.active_owner(auth.uid()) or not exists(select from toeic.role_assignments where profile_id=auth.uid() and role='admin') then raise insufficient_privilege; end if;
 if coalesce(length(trim(reason)),0) not between 1 and 500 then raise invalid_parameter_value; end if;
 update toeic.content set archived_at=now() where id=target and archived_at is null;
 if found then insert into toeic.audit_logs(actor_id,action,entity_type,entity_id,reason) values(auth.uid(),'archive','content',target,reason); end if;
end $$;
revoke all on function public.save_response(uuid,smallint,uuid,boolean,integer),public.save_word(uuid,text,text,text,text,text,text),public.transition_revision(uuid,boolean),public.archive_content(uuid,text) from public,anon,authenticated;
grant execute on function public.save_response(uuid,smallint,uuid,boolean,integer),public.save_word(uuid,text,text,text,text,text,text),public.transition_revision(uuid,boolean),public.archive_content(uuid,text) to authenticated;

create function public.set_editorial_scope(target uuid,kind toeic.content_kind,enabled boolean,reason text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not toeic.active_owner(auth.uid()) or not exists(select from toeic.role_assignments where profile_id=auth.uid() and role='admin') then raise insufficient_privilege; end if;
 if target=auth.uid() or enabled is null or coalesce(length(trim(reason)),0) not between 1 and 500 then raise invalid_parameter_value; end if;
 if enabled then insert into toeic.editorial_scopes values(target,kind) on conflict do nothing;
 else delete from toeic.editorial_scopes s where s.profile_id=target and s.kind=set_editorial_scope.kind; end if;
 if found then insert into toeic.audit_logs(actor_id,action,entity_type,entity_id,reason,changes)
 values(auth.uid(),'scope.change','profile',target,reason,jsonb_build_object('kind',kind,'enabled',enabled)); end if;
end $$;
revoke all on function public.set_editorial_scope(uuid,toeic.content_kind,boolean,text) from public,anon,authenticated;
grant execute on function public.set_editorial_scope(uuid,toeic.content_kind,boolean,text) to authenticated;

-- Dedicated TOEIC project: fail rather than silently leave public download URLs open.
do $$ begin
 if exists(select from storage.buckets where public) then raise exception 'Review public buckets before enabling TOEIC storage isolation'; end if;
 if (select count(*) from pg_class where oid in ('storage.objects'::regclass,'storage.buckets'::regclass) and relrowsecurity) <> 2 then raise exception 'Storage RLS required'; end if;
end $$;
create policy toeic_closed_objects on storage.objects as restrictive for all to anon,authenticated using(false) with check(false);
create policy toeic_closed_buckets on storage.buckets as restrictive for all to anon,authenticated using(false) with check(false);
commit;
