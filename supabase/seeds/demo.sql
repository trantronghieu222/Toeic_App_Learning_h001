-- Run explicitly against a local/test database after migrations.
begin;
insert into toeic.content (id, kind, slug, is_demo) values
  ('ee000000-0000-4000-8000-000000000001', 'word', 'demo-appointment', true),
  ('ee000000-0000-4000-8000-000000000002', 'story', 'demo-the-office-key', true)
on conflict (id) do nothing;

insert into toeic.content_versions (id, content_id, kind, revision, title) values
  ('ee000000-0000-4000-8000-000000000011', 'ee000000-0000-4000-8000-000000000001', 'word', 1, '[DEMO] appointment'),
  ('ee000000-0000-4000-8000-000000000012', 'ee000000-0000-4000-8000-000000000002', 'story', 1, '[DEMO] The Office Key')
on conflict (id) do nothing;

insert into toeic.content_sources (id, publisher, author)
values ('ee000000-0000-4000-8000-000000000021', 'TOEIC Flow Demo', 'TOEIC Flow')
on conflict (id) do nothing;

insert into toeic.content_licenses (id, source_id, rights_code, attribution, usage_mode)
values ('ee000000-0000-4000-8000-000000000022', 'ee000000-0000-4000-8000-000000000021',
  'demo-original', 'TOEIC Flow — ví dụ cục bộ', 'full')
on conflict (id) do nothing;

insert into toeic.vocabulary_entries (version_id, lemma, meaning_vi, part_of_speech, topic)
select id, 'appointment', 'cuộc hẹn', 'noun', 'office'
from toeic.content_versions where id = 'ee000000-0000-4000-8000-000000000011' and status = 'draft'
on conflict (version_id) do nothing;

insert into toeic.vocabulary_examples (version_id, position, sentence_en, translation_vi)
select id, 1, 'I have an appointment at nine.', 'Tôi có cuộc hẹn lúc chín giờ.'
from toeic.content_versions where id = 'ee000000-0000-4000-8000-000000000011' and status = 'draft'
on conflict (version_id, position) do nothing;

insert into toeic.reading_contents (version_id, kind, level, topic, reading_minutes, license_id)
select id, kind, 'A2', 'office', 1, 'ee000000-0000-4000-8000-000000000022'
from toeic.content_versions where id = 'ee000000-0000-4000-8000-000000000012' and status = 'draft'
on conflict (version_id) do nothing;

insert into toeic.reading_sections (version_id, position, body)
select id, 1, 'Mia found the office key beside a note about her next appointment.'
from toeic.content_versions where id = 'ee000000-0000-4000-8000-000000000012' and status = 'draft'
on conflict (version_id, position) do nothing;

insert into toeic.reading_words (version_id, word_version_id)
select id, 'ee000000-0000-4000-8000-000000000011'
from toeic.content_versions where id = 'ee000000-0000-4000-8000-000000000012' and status = 'draft'
on conflict do nothing;
insert into toeic.reading_marks (id, version_id, section_position, word_version_id, sentence, term)
select 'ee000000-0000-4000-8000-000000000031', id, 1, 'ee000000-0000-4000-8000-000000000011',
  'Mia found the office key beside a note about her next appointment.', 'appointment'
from toeic.content_versions where id = 'ee000000-0000-4000-8000-000000000012' and status = 'draft'
on conflict (id) do nothing;
-- Course data remains a draft until local editor and reviewer accounts publish it.
insert into toeic.content(id,kind,slug,is_demo)
values('ee000000-0000-4000-8000-000000000041','course','demo-office-toeic',true) on conflict(id) do nothing;
insert into toeic.content_versions(id,content_id,kind,revision,title)
select 'ee000000-0000-4000-8000-000000000042',id,'course',1,'[DEMO] TOEIC Office English'
from toeic.content where id='ee000000-0000-4000-8000-000000000041' on conflict(id) do nothing;
insert into toeic.course_versions(version_id,summary,level,goal_score,duration_minutes)
select id,'Luyện đọc thông báo văn phòng và xác nhận lịch hẹn. Nội dung tự biên soạn.','A2',450,12
from toeic.content_versions where id='ee000000-0000-4000-8000-000000000042' and status='draft' on conflict do nothing;
insert into toeic.course_modules(id,version_id,position,title)
select 'ee000000-0000-4000-8000-000000000043',version_id,1,'Office routines'
from toeic.course_versions join toeic.content_versions on id=version_id
where version_id='ee000000-0000-4000-8000-000000000042' and status='draft' on conflict do nothing;
insert into toeic.lessons(id,version_id,module_id,position,title,body)
select lessons.id,m.version_id,m.id,lessons.position,lessons.title,lessons.body
from toeic.course_modules m join toeic.content_versions v on v.id=m.version_id
cross join (values
  ('ee000000-0000-4000-8000-000000000044'::uuid,1,'Read an office notice','Read the time and location in an office announcement.'),
  ('ee000000-0000-4000-8000-000000000045'::uuid,2,'Confirm an appointment','Practice identifying the purpose of a short office message.')
) lessons(id,position,title,body)
where m.id='ee000000-0000-4000-8000-000000000043' and v.status='draft' on conflict do nothing;
insert into toeic.lesson_activities(id,version_id,lesson_id,position,activity_kind,body)
select 'ee000000-0000-4000-8000-000000000046',l.version_id,l.id,1,'text',
  'The office will close at 3 p.m. on Friday. Please collect any packages before 2:30 p.m.'
from toeic.lessons l join toeic.content_versions v on v.id=l.version_id
where l.id='ee000000-0000-4000-8000-000000000044' and v.status='draft' on conflict do nothing;
commit;
