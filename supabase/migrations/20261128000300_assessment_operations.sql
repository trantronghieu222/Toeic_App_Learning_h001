begin;
create table toeic.score_table_versions (
  version_id uuid primary key,
  kind toeic.content_kind generated always as ('score_table'::toeic.content_kind) stored,
  license_id uuid not null references toeic.content_licenses(id),
  effective_on date not null,
  foreign key(version_id, kind) references toeic.content_versions(id, kind)
);
create table toeic.score_bands (
  version_id uuid references toeic.score_table_versions(version_id),
  section text check (section in ('listening', 'reading')),
  raw_correct smallint check (raw_correct between 0 and 100),
  scaled_score smallint not null check (scaled_score between 5 and 495 and scaled_score % 5 = 0),
  primary key(version_id, section, raw_correct)
);
create table toeic.test_forms (
  version_id uuid primary key,
  kind toeic.content_kind generated always as ('test'::toeic.content_kind) stored,
  mode toeic.attempt_mode not null,
  duration_seconds integer check (duration_seconds > 0),
  score_table_version_id uuid references toeic.score_table_versions(version_id),
  foreign key(version_id, kind) references toeic.content_versions(id, kind),
  check (mode <> 'mock' or duration_seconds = 7200 and duration_seconds is not null),
  unique(version_id, mode)
);
create table toeic.test_sections (
  version_id uuid references toeic.test_forms(version_id),
  section text check (section in ('listening', 'reading')),
  duration_seconds integer check (duration_seconds > 0),
  allow_replay boolean not null default true,
  primary key(version_id, section)
);
create table toeic.test_items (
  version_id uuid,
  position smallint check (position > 0),
  section text not null,
  question_version_id uuid not null references toeic.question_versions(version_id),
  primary key(version_id, position),
  foreign key(version_id, section) references toeic.test_sections(version_id, section),
  unique(version_id, question_version_id),
  unique(version_id, position, question_version_id)
);
create table toeic.attempts (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references toeic.profiles(id),
  test_version_id uuid not null,
  mode toeic.attempt_mode not null,
  status toeic.attempt_status not null default 'in_progress',
  started_at timestamptz not null default now(),
  deadline_at timestamptz,
  closed_at timestamptz,
  start_key uuid not null,
  foreign key(test_version_id, mode) references toeic.test_forms(version_id, mode),
  unique(id, test_version_id),
  unique(profile_id, start_key),
  check (deadline_at is null or deadline_at > started_at),
  check ((status = 'in_progress') = (closed_at is null)),
  check (closed_at is null or closed_at >= started_at),
  check (mode <> 'mock' or deadline_at is not null)
);
create index attempt_history on toeic.attempts(profile_id, started_at desc);
create index attempt_due on toeic.attempts(deadline_at) where status = 'in_progress';
create table toeic.responses (
  attempt_id uuid,
  test_version_id uuid not null,
  position smallint,
  question_version_id uuid not null,
  choice_id uuid,
  marked_for_review boolean not null default false,
  revision integer not null check (revision > 0),
  saved_at timestamptz not null default now(),
  primary key(attempt_id, position),
  foreign key(attempt_id, test_version_id) references toeic.attempts(id, test_version_id),
  foreign key(test_version_id, position, question_version_id) references toeic.test_items(version_id, position, question_version_id),
  foreign key(question_version_id, choice_id) references toeic.choices(version_id, id)
);
create table toeic.attempt_results (
  attempt_id uuid primary key references toeic.attempts(id),
  correct_count smallint not null check (correct_count >= 0),
  incorrect_count smallint not null check (incorrect_count >= 0),
  omitted_count smallint not null check (omitted_count >= 0),
  estimated_listening smallint check (estimated_listening between 5 and 495 and estimated_listening % 5 = 0),
  estimated_reading smallint check (estimated_reading between 5 and 495 and estimated_reading % 5 = 0),
  scored_at timestamptz not null default now()
);
create trigger immutable_result before update or delete on toeic.attempt_results
for each row execute function toeic.reject_mutation();

create table toeic.study_plans (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references toeic.profiles(id),
  revision integer not null check (revision > 0),
  created_at timestamptz not null default now(),
  archived_at timestamptz,
  unique(profile_id, revision)
);
create unique index one_active_plan on toeic.study_plans(profile_id) where archived_at is null;
create table toeic.study_tasks (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references toeic.study_plans(id),
  content_version_id uuid references toeic.content_versions(id),
  title text not null,
  reason text not null,
  due_on date not null,
  minutes smallint not null check (minutes > 0),
  status toeic.task_status not null default 'pending',
  completed_at timestamptz,
  check ((status = 'done') = (completed_at is not null))
);
create index tasks_by_date on toeic.study_tasks(plan_id, due_on, status);
create table toeic.notification_preferences (
  profile_id uuid references toeic.profiles(id),
  channel text check (channel in ('in_app','email','push')),
  enabled boolean not null default false,
  reminder_time time,
  quiet_start time,
  quiet_end time,
  updated_at timestamptz not null default now(),
  primary key(profile_id, channel),
  check ((quiet_start is null) = (quiet_end is null))
);
create table toeic.notification_events (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null,
  channel text not null,
  dedupe_key text not null,
  scheduled_at timestamptz not null,
  status toeic.delivery_status not null default 'pending',
  delivery_attempts integer not null default 0 check (delivery_attempts >= 0),
  sent_at timestamptz,
  read_at timestamptz,
  foreign key(profile_id, channel) references toeic.notification_preferences(profile_id, channel),
  unique(profile_id, channel, dedupe_key),
  check ((status = 'sent') = (sent_at is not null))
);
create index notification_queue on toeic.notification_events(scheduled_at) where status = 'pending';
create table toeic.content_reports (
  id uuid primary key default gen_random_uuid(),
  version_id uuid references toeic.content_versions(id),
  asset_id uuid references toeic.media_assets(id),
  reporter_id uuid references toeic.profiles(id),
  assigned_to uuid references toeic.profiles(id),
  category text not null,
  details text not null,
  status toeic.report_status not null default 'open',
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  check (num_nonnulls(version_id, asset_id) = 1),
  check ((status in ('resolved','dismissed')) = (resolved_at is not null))
);
create index reports_queue on toeic.content_reports(status, created_at);
commit;
