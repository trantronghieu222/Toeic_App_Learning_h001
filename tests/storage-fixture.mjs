// Local stand-in for Supabase-managed tables, including an unrelated permissive policy.
export const storageFixture = `
create schema storage;
create table storage.buckets(id text primary key, public boolean not null default false, name text, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects(bucket_id text references storage.buckets(id),name text);
alter table storage.buckets enable row level security;
alter table storage.objects enable row level security;
grant usage on schema storage to authenticated,anon;
grant select,insert,update,delete on storage.objects,storage.buckets to anon,authenticated;
create policy fixture_objects on storage.objects for all using(true) with check(true);
create policy fixture_buckets on storage.buckets for all using(true) with check(true);
`;
