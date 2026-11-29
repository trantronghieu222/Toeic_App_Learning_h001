begin;

-- A constant release marker proves PostgREST can reach the migrated database.
-- It accepts no arguments and inspects no account or content.
create function public.mvp_readiness() returns text
language sql stable set search_path='' as $$select 'mvp-17'::text$$;
revoke all on function public.mvp_readiness() from public,anon,authenticated;
grant execute on function public.mvp_readiness() to anon,authenticated;

commit;
