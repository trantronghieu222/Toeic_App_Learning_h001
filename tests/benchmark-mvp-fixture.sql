-- Synthetic records for the disposable database in benchmark-mvp.sh.
begin;
insert into auth.users values
 ('42000000-0000-4000-8000-000000000001','{"display_name":"Benchmark admin"}'),
 ('42000000-0000-4000-8000-000000000002','{"display_name":"Benchmark reviewer"}');
insert into toeic.role_assignments(profile_id, role)
select '42000000-0000-4000-8000-000000000001',r::toeic.app_role from unnest(array['admin','editor']) r;
insert into toeic.editorial_scopes values ('42000000-0000-4000-8000-000000000001','question');
insert into auth.users
select ('42000000-0000-4000-8001-'||lpad(n::text,12,'0'))::uuid,'{}'
from generate_series(1,8000) n;

insert into toeic.content_sources(id,publisher) values ('42000000-0000-4000-8000-000000000003','Synthetic benchmark');
insert into toeic.content_licenses(id,source_id,rights_code,attribution,usage_mode) values
 ('42000000-0000-4000-8000-000000000004','42000000-0000-4000-8000-000000000003','Synthetic','Local test fixture','full');
insert into toeic.content(kind,slug)
select 'question'::toeic.content_kind,'benchmark-question-'||n from generate_series(1,6000) n
union all select 'word'::toeic.content_kind,'benchmark-word-'||n from generate_series(1,8000) n
union all select 'story'::toeic.content_kind,'benchmark-reading';
insert into toeic.content_versions(content_id,kind,revision,title,author_id)
select id,kind,1,slug,'42000000-0000-4000-8000-000000000001' from toeic.content;
insert into toeic.question_versions(version_id,part,difficulty,topic,stem,explanation,license_id)
select v.id,5,1+n%5,'topic-'||(n%47),'Fixture question','Fixture explanation','42000000-0000-4000-8000-000000000004'
from toeic.content_versions v cross join lateral (select split_part(v.title,'-',3)::int n) sequence
where v.kind='question';
insert into toeic.choices(version_id,position,body,is_correct)
select version_id,p,'Fixture option '||p,p=1 from toeic.question_versions cross join generate_series(1,4) p;
insert into toeic.vocabulary_entries(version_id,lemma,meaning_vi,part_of_speech,topic,level)
select v.id,v.title,'Ví dụ tổng hợp','noun','topic-'||(n%47),'B1'
from toeic.content_versions v cross join lateral (select split_part(v.title,'-',3)::int n) sequence
where v.kind='word';
insert into toeic.reading_contents(version_id,kind,level,topic,reading_minutes,license_id)
select id,kind,'A2','benchmark',1,'42000000-0000-4000-8000-000000000004'
from toeic.content_versions where kind='story';
insert into toeic.reading_sections(version_id,position,body)
select version_id,1,'This story is synthetic.' from toeic.reading_contents;
update toeic.content_versions set status='in_review';
update toeic.content_versions set status='published',published_at=now()-interval '1 year',
 reviewer_id='42000000-0000-4000-8000-000000000002';
insert into toeic.reading_progress(profile_id,version_id,completed_at)
select ('42000000-0000-4000-8001-'||lpad(n::text,12,'0'))::uuid,version_id,
  current_date - (case when n<=200 then 1 else 60+n%500 end)
from toeic.reading_contents cross join generate_series(1,8000) n;
commit;
analyze;
