begin;

alter table toeic.profiles add column self_assessment text check (length(self_assessment) <= 120);
alter table toeic.profiles enable row level security;
alter table toeic.role_assignments enable row level security;
alter table toeic.audit_logs enable row level security;

create function toeic.initialize_account() returns trigger language plpgsql security definer
set search_path = '' as $$
begin
  insert into toeic.profiles(id,display_name) values(new.id,coalesce(nullif(left(trim(new.raw_user_meta_data->>'display_name'),80),''),'Học viên'));
  insert into toeic.role_assignments(profile_id,role) values(new.id,'learner');
  return new;
end $$;
create trigger initialize_account after insert on auth.users for each row execute function toeic.initialize_account();
insert into toeic.profiles(id,display_name) select id,'Học viên' from auth.users on conflict do nothing;
insert into toeic.role_assignments(profile_id,role) select id,'learner' from toeic.profiles on conflict do nothing;

create function public.my_account() returns jsonb language sql stable security definer set search_path = '' as $$
  select to_jsonb(p) || jsonb_build_object('roles',array(select role from toeic.role_assignments where profile_id=p.id))
  from toeic.profiles p where id=auth.uid() and suspended_at is null
$$;

create function public.save_my_profile(name text, score smallint, exam date, minutes smallint, zone text, lang text, assessment text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if length(trim(name)) not between 1 and 80 or length(lang) not between 1 and 20
    or not exists(select from pg_catalog.pg_timezone_names tz where tz.name=zone)
    or exam < (now() at time zone zone)::date then raise exception 'Invalid profile' using errcode='22023'; end if;
  update toeic.profiles set display_name=trim(save_my_profile.name),target_score=score, exam_date=exam,
    daily_minutes=minutes,timezone=zone,locale=lang,self_assessment=assessment where id=auth.uid() and suspended_at is null;
  if not found then raise insufficient_privilege; end if;
end $$;

create function public.manage_account_role(actor uuid,target uuid,assigned text,enabled boolean,reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists(select from toeic.role_assignments r join toeic.profiles p on p.id=r.profile_id
    where p.id=actor and p.suspended_at is null and r.role='admin') then raise insufficient_privilege; end if;
  if actor=target or assigned not in ('editor','reviewer','admin') or enabled is null or coalesce(length(trim(reason)),0) not between 1 and 500
    then raise exception 'Invalid role change' using errcode='22023'; end if;
  if enabled then
    insert into toeic.role_assignments(profile_id,role,granted_by) values(target,assigned::toeic.app_role,actor) on conflict do nothing;
  else
    delete from toeic.role_assignments where profile_id=target and role=assigned::toeic.app_role;
  end if;
  if found then
    insert into toeic.audit_logs(actor_id,action,entity_type,entity_id,reason,changes)
    values(actor,'role.change','profile',target,reason,jsonb_build_object('role',assigned,'enabled',enabled));
  end if;
end $$;

revoke all on function public.my_account(), public.save_my_profile(text,smallint,date,smallint,text,text,text),
 public.manage_account_role(uuid,uuid,text,boolean,text) from public,anon,authenticated,service_role;
grant execute on function public.my_account(),public.save_my_profile(text,smallint,date,smallint,text,text,text) to authenticated;
grant execute on function public.manage_account_role(uuid,uuid,text,boolean,text) to service_role;
commit;
