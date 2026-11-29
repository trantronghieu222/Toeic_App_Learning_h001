begin;
-- Fold Vietnamese accents before tokenization. NFC makes combining and
-- precomposed input equivalent without requiring a database extension.
create function toeic.search_vector(body text) returns tsvector
language sql immutable strict parallel safe set search_path='' as $$
 select to_tsvector('pg_catalog.simple',translate(lower(normalize(body)),
   'àáảãạăằắẳẵặâầấẩẫậ'||'èéẻẽẹêềếểễệ'||'ìíỉĩị'||'òóỏõọôồốổỗộơờớởỡợ'||'ùúủũụưừứửữự'||'ỳýỷỹỵ'||'đ',
   repeat('a',17)||repeat('e',11)||repeat('i',5)||repeat('o',17)||repeat('u',11)||repeat('y',5)||repeat('d',1)))
$$;

create index search_title on toeic.content_versions using gin (toeic.search_vector(title))
 where status='published' and withdrawn_at is null;
create index search_word on toeic.vocabulary_entries using gin
 (toeic.search_vector(lemma||' '||meaning_vi||' '||topic));
create index search_course on toeic.course_versions using gin (toeic.search_vector(summary));
create index search_lesson on toeic.lessons using gin (toeic.search_vector(title));
create index search_reader on toeic.reading_contents using gin (toeic.search_vector(topic));
create index search_reading_section on toeic.reading_sections using gin (toeic.search_vector(body));
create index search_practice_topic on toeic.question_versions using gin (toeic.search_vector(topic));

create function toeic.search_visible(target uuid) returns boolean
language plpgsql stable set search_path='' as $$
begin
 return toeic.visible_version(target);
exception when check_violation then
 return false;
end$$;

create function public.global_search(term text, kind_filter text default '', page_offset integer default 0)
returns table(id uuid, version_id uuid, kind text, title text, description text, part smallint, demo boolean)
language plpgsql stable security definer set search_path='' as $$
declare tokens text[]; query tsquery;
begin
 if not toeic.active_owner(auth.uid()) then raise insufficient_privilege; end if;
 if term is null or char_length(btrim(term)) not between 2 and 100
   or kind_filter is null or kind_filter not in ('','word','course','lesson','story','news','question','test')
   or page_offset is null or page_offset not between 0 and 12000 then raise invalid_parameter_value; end if;
 tokens:=tsvector_to_array(toeic.search_vector(term));
 if cardinality(tokens)=0 then return; end if;
 -- Lexemes come from PostgreSQL's tokenizer and are quoted before prefix matching.
 select string_agg(quote_literal(lexeme)||':*',' & ')::tsquery into query
 from unnest(tokens) lexeme;
 return query with matches as (
   select v.id ref,v.id version,ts_rank(toeic.search_vector(v.title),query)*3 score
   from toeic.content_versions v where v.status='published' and v.withdrawn_at is null
   and v.kind in ('course','story','news','test') and kind_filter in ('',v.kind::text)
   and toeic.search_vector(v.title) @@ query
   union all select w.version_id,w.version_id,ts_rank(toeic.search_vector(w.lemma||' '||w.meaning_vi||' '||w.topic),query)*3
     from toeic.vocabulary_entries w where kind_filter in ('','word')
       and toeic.search_vector(w.lemma||' '||w.meaning_vi||' '||w.topic) @@ query
   union all select c.version_id,c.version_id,ts_rank(toeic.search_vector(c.summary),query)
     from toeic.course_versions c where kind_filter in ('','course') and toeic.search_vector(c.summary) @@ query
   union all select l.id,l.version_id,ts_rank(toeic.search_vector(l.title),query)*3
     from toeic.lessons l where kind_filter in ('','lesson') and toeic.search_vector(l.title) @@ query
   union all select r.version_id,r.version_id,ts_rank(toeic.search_vector(r.topic),query)
     from toeic.reading_contents r where kind_filter in ('',r.kind::text) and toeic.search_vector(r.topic) @@ query
   union all select r.version_id,r.version_id,ts_rank(toeic.search_vector(r.body),query)
     from toeic.reading_sections r join toeic.reading_contents rc on rc.version_id=r.version_id
     join toeic.content_licenses rl on rl.id=rc.license_id
     where kind_filter in ('',rc.kind::text) and rl.usage_mode in ('full','excerpt')
       and toeic.search_vector(r.body) @@ query
   union all select q.version_id,q.version_id,ts_rank(toeic.search_vector(q.topic),query)
     from toeic.question_versions q where kind_filter in ('','question') and toeic.search_vector(q.topic) @@ query
 ), ranked as (
   select m.ref,m.version,max(m.score) score from matches m group by m.ref,m.version
 ), visible as (
   select r.ref,r.version,r.score,case when lesson.id is not null then 'lesson' else v.kind::text end category,
     coalesce(lesson.title,w.lemma,
       case when q.part is not null then 'Luyện Part '||q.part||' · '||q.topic end,v.title) caption,
     coalesce(left(w.meaning_vi,180),left(cv.summary,180),reading.topic,q.topic,'') detail,
     q.part number,c.is_demo sample
   from ranked r join toeic.content_versions v on v.id=r.version
   join toeic.content c on c.id=v.content_id and c.archived_at is null
   left join toeic.lessons lesson on lesson.id=r.ref and lesson.version_id=r.version
   left join toeic.course_versions cv on cv.version_id=v.id
   left join toeic.vocabulary_entries w on w.version_id=v.id
   left join toeic.reading_contents reading on reading.version_id=v.id
   left join toeic.content_licenses license on license.id=reading.license_id
   left join toeic.question_versions q on q.version_id=v.id
   left join toeic.test_forms f on f.version_id=v.id
   where v.status='published' and v.withdrawn_at is null and v.published_at<=statement_timestamp()
   and kind_filter in ('',case when lesson.id is not null then 'lesson' else v.kind::text end)
   and toeic.search_visible(v.id)
   and case v.kind
     when 'word' then w.version_id is not null and toeic.published_word(v.id)
     when 'course' then cv.version_id is not null and toeic.course_access(v.id,false,lesson.id is not null)
     when 'story' then reading.version_id is not null and license.id is not null
     when 'news' then reading.version_id is not null and license.id is not null
     when 'question' then q.version_id is not null and toeic.practice_available(v.id)
     when 'test' then f.mode in ('mini','mock') and f.duration_seconds is not null
     else false end
   and (lesson.id is not null or not exists (
     select from toeic.content_versions newer where newer.content_id=v.content_id
       and newer.revision>v.revision and newer.status='published'
       and newer.withdrawn_at is null and newer.published_at<=statement_timestamp()))
 ), unique_destinations as (
   select distinct on (category,case when category='question' then number::text||':'||detail else ref::text end) *
   from visible order by category,case when category='question' then number::text||':'||detail else ref::text end,
     score desc,sample,ref
 )
 select u.ref,u.version,u.category,u.caption,u.detail,u.number,u.sample
 from unique_destinations u
 order by u.score desc,lower(u.caption),u.ref limit 13 offset page_offset;
end$$;

-- A targeted card keeps search links useful even for a form beyond the catalog's first page.
create function public.search_exam_card(target uuid)
returns table(id uuid,title text,revision integer,mode toeic.attempt_mode,duration_seconds integer,item_count bigint)
language sql stable security definer set search_path='' as $$
 select v.id,v.title,v.revision,f.mode,f.duration_seconds,
   (select count(*) from toeic.test_items i where i.version_id=v.id)
 from toeic.test_forms f join toeic.content_versions v on v.id=f.version_id
 where f.version_id=target and toeic.active_owner(auth.uid()) and v.status='published'
   and f.mode in ('mini','mock') and f.duration_seconds is not null and toeic.search_visible(v.id)
   and not exists(select from toeic.content_versions n where n.content_id=v.content_id and n.revision>v.revision
     and n.status='published' and n.withdrawn_at is null and n.published_at<=statement_timestamp())
$$;

revoke all on function toeic.search_vector(text),toeic.search_visible(uuid),
 public.global_search(text,text,integer),public.search_exam_card(uuid) from public,anon,authenticated;
grant execute on function public.global_search(text,text,integer),public.search_exam_card(uuid) to authenticated;
commit;
