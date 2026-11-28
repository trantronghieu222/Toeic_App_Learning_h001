begin;
create schema toeic;
revoke all on schema toeic from public, anon, authenticated;
alter default privileges in schema toeic revoke execute on functions from public;

create type toeic.app_role as enum ('learner', 'editor', 'reviewer', 'admin');
create type toeic.revision_status as enum ('draft', 'in_review', 'published');
create type toeic.content_kind as enum ('course', 'question', 'passage', 'test', 'score_table', 'word', 'story', 'news');
create type toeic.attempt_mode as enum ('placement', 'practice', 'mini', 'mock');
create type toeic.attempt_status as enum ('in_progress', 'submitted', 'timed_out', 'abandoned');
create type toeic.task_status as enum ('pending', 'done', 'skipped');
create type toeic.delivery_status as enum ('pending', 'sent', 'failed', 'cancelled');
create type toeic.report_status as enum ('open', 'in_review', 'resolved', 'dismissed');

create table toeic.profiles (
  id uuid primary key references auth.users(id),
  display_name text not null check (btrim(display_name) <> ''),
  target_score smallint check (target_score between 10 and 990 and target_score % 5 = 0),
  exam_date date,
  daily_minutes smallint check (daily_minutes between 5 and 300),
  timezone text not null default 'Asia/Ho_Chi_Minh',
  locale text not null default 'vi',
  suspended_at timestamptz,
  created_at timestamptz not null default now()
);
create table toeic.role_assignments (
  profile_id uuid references toeic.profiles(id),
  role toeic.app_role,
  granted_by uuid references toeic.profiles(id),
  granted_at timestamptz not null default now(),
  primary key (profile_id, role)
);
create table toeic.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references toeic.profiles(id),
  action text not null,
  entity_type text not null,
  entity_id uuid not null,
  reason text,
  changes jsonb not null default '{}' check (jsonb_typeof(changes) = 'object'),
  created_at timestamptz not null default now()
);
create index audit_entity on toeic.audit_logs(entity_type, entity_id, created_at desc);

create table toeic.content (
  id uuid primary key default gen_random_uuid(),
  kind toeic.content_kind not null,
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  archived_at timestamptz,
  is_demo boolean not null default false,
  unique(kind, slug),
  unique(id, kind)
);
create table toeic.content_versions (
  id uuid primary key default gen_random_uuid(),
  content_id uuid not null,
  kind toeic.content_kind not null,
  revision integer not null check (revision > 0),
  title text not null check (btrim(title) <> ''),
  status toeic.revision_status not null default 'draft',
  author_id uuid references toeic.profiles(id),
  reviewer_id uuid references toeic.profiles(id),
  published_at timestamptz,
  withdrawn_at timestamptz,
  foreign key(content_id, kind) references toeic.content(id, kind),
  unique(content_id, revision),
  unique(id, content_id),
  unique(id, kind),
  check ((status = 'published') = (published_at is not null)),
  check (withdrawn_at is null or withdrawn_at >= published_at and status = 'published'),
  check (reviewer_id is null or reviewer_id is distinct from author_id)
);
create index content_live on toeic.content_versions(kind, published_at desc)
where status = 'published' and withdrawn_at is null;

create table toeic.content_sources (
  id uuid primary key default gen_random_uuid(),
  publisher text not null,
  author text,
  original_url text check (original_url ~ '^https?://[^[:space:]]+$'),
  original_published_on date,
  reviewed_on date
);
create table toeic.content_licenses (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references toeic.content_sources(id),
  rights_code text not null,
  attribution text not null,
  usage_mode text not null check (usage_mode in ('full', 'excerpt', 'link_only')),
  valid_until timestamptz
);
create table toeic.media_assets (
  id uuid primary key default gen_random_uuid(),
  license_id uuid not null references toeic.content_licenses(id),
  bucket text not null,
  object_key text not null,
  mime_type text not null check (mime_type ~ '^(image|audio|video)/'),
  size_bytes bigint not null check (size_bytes > 0),
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  duration_ms integer check (duration_ms > 0),
  unique(bucket, object_key)
);
create table toeic.version_media (
  version_id uuid references toeic.content_versions(id),
  asset_id uuid references toeic.media_assets(id),
  usage text,
  primary key(version_id, asset_id, usage)
);

create function toeic.reject_mutation() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception '% records are append-only', tg_table_name using errcode = '23514';
end;
$$;
create trigger immutable_source before update or delete on toeic.content_sources for each row execute function toeic.reject_mutation();
create trigger immutable_license before update or delete on toeic.content_licenses for each row execute function toeic.reject_mutation();
create trigger immutable_media before update or delete on toeic.media_assets for each row execute function toeic.reject_mutation();
create trigger append_only_audit before update or delete on toeic.audit_logs for each row execute function toeic.reject_mutation();

create function toeic.guard_version_payload() returns trigger language plpgsql set search_path = '' as $$
declare
  parent_id uuid;
  parent_status toeic.revision_status;
begin
  if tg_op = 'UPDATE' and new.version_id is distinct from old.version_id then
    raise exception 'Version payload cannot be moved' using errcode = '23514';
  end if;
  parent_id := case when tg_op = 'DELETE' then old.version_id else new.version_id end;
  select status into strict parent_status from toeic.content_versions where id = parent_id for update;
  if parent_status = 'published' then
    raise exception 'Published payload is immutable' using errcode = '23514';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
commit;
