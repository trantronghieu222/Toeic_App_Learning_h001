begin;
create table toeic.course_versions (
  version_id uuid primary key,
  kind toeic.content_kind generated always as ('course'::toeic.content_kind) stored,
  summary text not null,
  level text not null,
  foreign key(version_id, kind) references toeic.content_versions(id, kind)
);
create table toeic.course_modules (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references toeic.course_versions(version_id),
  position smallint not null check (position > 0),
  title text not null,
  unique(version_id, position),
  unique(id, version_id)
);
create table toeic.lessons (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null,
  module_id uuid not null,
  position smallint not null check (position > 0),
  title text not null,
  body text not null,
  foreign key(module_id, version_id) references toeic.course_modules(id, version_id),
  unique(module_id, position),
  unique(id, version_id)
);
create table toeic.lesson_activities (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null,
  lesson_id uuid not null,
  position smallint not null check (position > 0),
  activity_kind text not null check (activity_kind in ('text', 'media', 'content')),
  body text,
  asset_id uuid references toeic.media_assets(id),
  target_version_id uuid references toeic.content_versions(id),
  required boolean not null default true,
  foreign key(lesson_id, version_id) references toeic.lessons(id, version_id),
  unique(lesson_id, position),
  check (num_nonnulls(body, asset_id, target_version_id) = 1),
  check ((activity_kind = 'text' and body is not null)
    or (activity_kind = 'media' and asset_id is not null)
    or (activity_kind = 'content' and target_version_id is not null))
);
create table toeic.enrollments (
  profile_id uuid references toeic.profiles(id),
  version_id uuid references toeic.course_versions(version_id),
  enrolled_at timestamptz not null default now(),
  withdrawn_at timestamptz check (withdrawn_at >= enrolled_at),
  primary key(profile_id, version_id)
);
create table toeic.lesson_progress (
  profile_id uuid,
  version_id uuid,
  lesson_id uuid,
  progress_percent smallint not null default 0 check (progress_percent between 0 and 100),
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key(profile_id, version_id, lesson_id),
  foreign key(profile_id, version_id) references toeic.enrollments(profile_id, version_id),
  foreign key(lesson_id, version_id) references toeic.lessons(id, version_id),
  check ((progress_percent = 100) = (completed_at is not null))
);

create table toeic.passage_versions (
  version_id uuid primary key,
  kind toeic.content_kind generated always as ('passage'::toeic.content_kind) stored,
  body text not null,
  license_id uuid not null references toeic.content_licenses(id),
  foreign key(version_id, kind) references toeic.content_versions(id, kind)
);
create table toeic.question_versions (
  version_id uuid primary key,
  kind toeic.content_kind generated always as ('question'::toeic.content_kind) stored,
  part smallint not null check (part between 1 and 7),
  difficulty smallint not null check (difficulty between 1 and 5),
  topic text not null,
  stem text not null,
  explanation text not null check (btrim(explanation) <> ''),
  passage_version_id uuid references toeic.passage_versions(version_id),
  license_id uuid not null references toeic.content_licenses(id),
  foreign key(version_id, kind) references toeic.content_versions(id, kind)
);
create index question_filters on toeic.question_versions(part, difficulty, topic);
create table toeic.choices (
  id uuid primary key default gen_random_uuid(),
  version_id uuid not null references toeic.question_versions(version_id),
  position smallint not null check (position > 0),
  body text not null,
  is_correct boolean not null default false,
  unique(version_id, position),
  unique(version_id, id)
);
create unique index one_correct_choice on toeic.choices(version_id) where is_correct;

create table toeic.vocabulary_entries (
  version_id uuid primary key,
  kind toeic.content_kind generated always as ('word'::toeic.content_kind) stored,
  lemma text not null,
  meaning_vi text not null,
  part_of_speech text not null,
  ipa text,
  topic text not null,
  foreign key(version_id, kind) references toeic.content_versions(id, kind)
);
create index vocabulary_lookup on toeic.vocabulary_entries(lower(lemma));
create table toeic.vocabulary_examples (
  version_id uuid references toeic.vocabulary_entries(version_id),
  position smallint check (position > 0),
  sentence_en text not null,
  translation_vi text,
  primary key(version_id, position)
);
create table toeic.reading_contents (
  version_id uuid primary key,
  kind toeic.content_kind not null check (kind in ('story', 'news')),
  level text not null check (level in ('A1','A2','B1','B2','C1','C2')),
  topic text not null,
  reading_minutes smallint not null check (reading_minutes > 0),
  language_code text not null default 'en',
  license_id uuid not null references toeic.content_licenses(id),
  foreign key(version_id, kind) references toeic.content_versions(id, kind)
);
create index reading_filters on toeic.reading_contents(kind, level, topic);
create table toeic.reading_sections (
  version_id uuid references toeic.reading_contents(version_id),
  position smallint check (position > 0),
  body text not null,
  primary key(version_id, position)
);
create table toeic.reading_questions (
  version_id uuid references toeic.reading_contents(version_id),
  question_version_id uuid references toeic.question_versions(version_id),
  position smallint not null check (position > 0),
  primary key(version_id, question_version_id),
  unique(version_id, position)
);
create table toeic.reading_words (
  version_id uuid references toeic.reading_contents(version_id),
  word_version_id uuid references toeic.vocabulary_entries(version_id),
  primary key(version_id, word_version_id)
);
create table toeic.reading_progress (
  profile_id uuid references toeic.profiles(id),
  version_id uuid references toeic.reading_contents(version_id),
  last_section smallint,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key(profile_id, version_id),
  foreign key(version_id, last_section) references toeic.reading_sections(version_id, position)
);
create table toeic.reading_responses (
  profile_id uuid,
  version_id uuid,
  question_version_id uuid,
  choice_id uuid not null,
  answered_at timestamptz not null default now(),
  primary key(profile_id, version_id, question_version_id),
  foreign key(profile_id, version_id) references toeic.reading_progress(profile_id, version_id),
  foreign key(version_id, question_version_id) references toeic.reading_questions(version_id, question_version_id),
  foreign key(question_version_id, choice_id) references toeic.choices(version_id, id)
);
create table toeic.review_items (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references toeic.profiles(id),
  word_version_id uuid references toeic.vocabulary_entries(version_id),
  question_version_id uuid references toeic.question_versions(version_id),
  source_reading_version_id uuid,
  due_at timestamptz not null default now(),
  note text,
  archived_at timestamptz,
  check (num_nonnulls(word_version_id, question_version_id) = 1),
  check (source_reading_version_id is null or word_version_id is not null),
  foreign key(source_reading_version_id, word_version_id) references toeic.reading_words(version_id, word_version_id),
  unique(profile_id, word_version_id),
  unique(profile_id, question_version_id)
);
create index review_due on toeic.review_items(profile_id, due_at) where archived_at is null;
create table toeic.review_events (
  id bigint generated always as identity primary key,
  review_item_id uuid not null references toeic.review_items(id),
  rating smallint not null check (rating between 0 and 3),
  occurred_at timestamptz not null default now(),
  next_due_at timestamptz not null check (next_due_at >= occurred_at),
  idempotency_key uuid not null,
  unique(review_item_id, idempotency_key)
);
create trigger immutable_review_event before update or delete on toeic.review_events for each row execute function toeic.reject_mutation();
commit;
