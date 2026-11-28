begin;
create function toeic.require_published(target uuid) returns void language plpgsql set search_path = '' as $$
begin
  if not exists (select from toeic.content_versions where id = target and status = 'published') then
    raise exception 'Referenced version must be published' using errcode = '23514';
  end if;
end;
$$;

create function toeic.require_available(target uuid) returns void language plpgsql set search_path = '' as $$
begin
  if not exists (
    select from toeic.content_versions v join toeic.content c on c.id = v.content_id
    where v.id = target and v.status = 'published' and v.withdrawn_at is null
      and v.published_at <= statement_timestamp() and c.archived_at is null
  ) then
    raise exception 'Referenced version is unavailable' using errcode = '23514';
  end if;
end;
$$;

create function toeic.require_current_rights(target uuid) returns void language plpgsql set search_path = '' as $$
begin
  if exists (
    select from toeic.content_licenses l
    where l.valid_until <= statement_timestamp() and l.id in (
      select license_id from toeic.question_versions where version_id = target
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

create function toeic.guard_publication() returns trigger language plpgsql set search_path = '' as $$
declare
  license_mode text;
begin
  if tg_op = 'DELETE' then
    if old.status = 'published' then raise exception 'Published version cannot be deleted' using errcode = '23514'; end if;
    return old;
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then raise exception 'New revision must start as draft' using errcode = '23514'; end if;
    return new;
  end if;
  if (new.id, new.content_id, new.kind, new.revision) is distinct from
     (old.id, old.content_id, old.kind, old.revision) then
    raise exception 'Revision identity is immutable' using errcode = '23514';
  end if;
  if old.status = 'published' then
    if (to_jsonb(new) - 'withdrawn_at') is distinct from (to_jsonb(old) - 'withdrawn_at')
       or (old.withdrawn_at is not null and new.withdrawn_at is distinct from old.withdrawn_at) then
      raise exception 'Published revision is immutable' using errcode = '23514';
    end if;
    return new;
  end if;
  if new.status <> 'published' then return new; end if;
  if old.status <> 'in_review' or new.reviewer_id is null or new.author_id is null then
    raise exception 'Review by a different actor is required' using errcode = '23514';
  end if;

  perform toeic.require_current_rights(new.id);
  case new.kind
    when 'course' then
      if not exists (select from toeic.lessons where version_id = new.id) then
        raise exception 'Course requires a lesson' using errcode = '23514';
      end if;
      perform toeic.require_published(target_version_id) from toeic.lesson_activities
      where version_id = new.id and target_version_id is not null;
    when 'passage' then
      if not exists (select from toeic.passage_versions where version_id = new.id) then
        raise exception 'Missing passage payload' using errcode = '23514';
      end if;
    when 'question' then
      if (select count(*) from toeic.choices where version_id = new.id) < 2
        or not exists (select from toeic.choices where version_id = new.id and is_correct) then
        raise exception 'Question requires choices and exactly one answer' using errcode = '23514';
      end if;
      perform toeic.require_published(passage_version_id) from toeic.question_versions
      where version_id = new.id and passage_version_id is not null;
    when 'word' then
      if not exists (select from toeic.vocabulary_entries where version_id = new.id) then
        raise exception 'Missing vocabulary payload' using errcode = '23514';
      end if;
    when 'story', 'news' then
      select l.usage_mode into license_mode
      from toeic.reading_contents r join toeic.content_licenses l on l.id = r.license_id
      join toeic.content_sources s on s.id = l.source_id
      where r.version_id = new.id and (new.kind = 'story' or
        (s.original_url is not null and s.original_published_on is not null and s.reviewed_on is not null));
      if license_mode is null or (license_mode = 'link_only') =
        exists (select from toeic.reading_sections where version_id = new.id) then
        raise exception 'Reading payload or source does not match its rights' using errcode = '23514';
      end if;
      perform toeic.require_published(question_version_id) from toeic.reading_questions where version_id = new.id;
      perform toeic.require_published(word_version_id) from toeic.reading_words where version_id = new.id;
    when 'score_table' then
      if (select count(*) from toeic.score_bands where version_id = new.id) <> 202 then
        raise exception 'Score table requires both complete section mappings' using errcode = '23514';
      end if;
    when 'test' then
      if not exists (select from toeic.test_items where version_id = new.id) then
        raise exception 'Test requires items' using errcode = '23514';
      end if;
      if exists (
        select from toeic.test_items i join toeic.question_versions q on q.version_id = i.question_version_id
        where i.version_id = new.id and (i.section = 'listening') <> (q.part <= 4)
      ) then raise exception 'Item Part and section disagree' using errcode = '23514'; end if;
      if exists (select from toeic.test_forms where version_id = new.id and mode = 'mock') and (
        (select count(*) from toeic.test_items where version_id = new.id and section = 'listening') <> 100
        or (select count(*) from toeic.test_items where version_id = new.id and section = 'reading') <> 100
        or (select count(distinct q.part) from toeic.test_items i join toeic.question_versions q on q.version_id = i.question_version_id where i.version_id = new.id) <> 7
        or not exists (select from toeic.test_sections where version_id = new.id and section = 'listening' and duration_seconds = 2700)
        or not exists (select from toeic.test_sections where version_id = new.id and section = 'reading' and duration_seconds = 4500)
      ) then raise exception 'Invalid full mock blueprint' using errcode = '23514'; end if;
      perform toeic.require_published(question_version_id) from toeic.test_items where version_id = new.id;
      perform toeic.require_published(score_table_version_id) from toeic.test_forms
      where version_id = new.id and score_table_version_id is not null;
  end case;
  return new;
end;
$$;
create trigger content_publication before insert or update or delete on toeic.content_versions
for each row execute function toeic.guard_publication();

do $$
declare
  relation text;
begin
  foreach relation in array array[
    'version_media', 'course_versions', 'course_modules', 'lessons', 'lesson_activities',
    'passage_versions', 'question_versions', 'choices', 'vocabulary_entries',
    'vocabulary_examples', 'reading_contents', 'reading_sections', 'reading_questions',
    'reading_words', 'score_table_versions', 'score_bands', 'test_forms', 'test_sections', 'test_items'
  ] loop
    execute format('create trigger protect_revision before insert or update or delete on toeic.%I
      for each row execute function toeic.guard_version_payload()', relation);
  end loop;
end;
$$;

create function toeic.guard_attempt() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'in_progress' then raise exception 'New attempt must be open' using errcode = '23514'; end if;
    perform toeic.require_available(new.test_version_id);
    perform toeic.require_current_rights(new.test_version_id);
    perform toeic.require_available(i.question_version_id), toeic.require_current_rights(i.question_version_id)
      from toeic.test_items i where i.version_id = new.test_version_id;
    perform toeic.require_available(q.passage_version_id), toeic.require_current_rights(q.passage_version_id)
      from toeic.test_items i join toeic.question_versions q on q.version_id = i.question_version_id
      where i.version_id = new.test_version_id and q.passage_version_id is not null;
  elsif old.status <> 'in_progress' or
    (to_jsonb(new) - 'status' - 'closed_at') is distinct from (to_jsonb(old) - 'status' - 'closed_at') then
    raise exception 'Attempt identity or final state is immutable' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger attempt_lifecycle before insert or update on toeic.attempts
for each row execute function toeic.guard_attempt();

create function toeic.guard_response() returns trigger language plpgsql set search_path = '' as $$
declare
  parent toeic.attempts%rowtype;
begin
  if tg_op = 'UPDATE' and ((new.attempt_id, new.position) is distinct from (old.attempt_id, old.position)
    or new.revision <= old.revision) then
    raise exception 'Response identity changed or revision is stale' using errcode = '23514';
  end if;
  select * into strict parent from toeic.attempts
  where id = case when tg_op = 'DELETE' then old.attempt_id else new.attempt_id end for update;
  if parent.status <> 'in_progress' or parent.deadline_at <= clock_timestamp() then
    raise exception 'Attempt no longer accepts responses' using errcode = '23514';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  new.saved_at := clock_timestamp();
  return new;
end;
$$;
create trigger response_lifecycle before insert or update or delete on toeic.responses
for each row execute function toeic.guard_response();

create function toeic.guard_result() returns trigger language plpgsql set search_path = '' as $$
declare
  parent toeic.attempts%rowtype;
  item_count integer;
begin
  select * into strict parent from toeic.attempts where id = new.attempt_id for update;
  if parent.status not in ('submitted', 'timed_out') then
    raise exception 'Only a completed attempt can be scored' using errcode = '23514';
  end if;
  select count(*) into item_count from toeic.test_items where version_id = parent.test_version_id;
  if new.correct_count + new.incorrect_count + new.omitted_count <> item_count then
    raise exception 'Result totals must match the test form' using errcode = '23514';
  end if;
  if (new.estimated_listening is null) <> (new.estimated_reading is null)
    or (new.estimated_listening is not null and not exists (
      select from toeic.test_forms where version_id = parent.test_version_id and score_table_version_id is not null
    )) then
    raise exception 'Estimated scores require a linked conversion table' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger result_guard before insert on toeic.attempt_results
for each row execute function toeic.guard_result();

revoke all on all tables in schema toeic from public, anon, authenticated;
revoke all on all sequences in schema toeic from public, anon, authenticated;
revoke execute on all functions in schema toeic from public, anon, authenticated;
commit;
