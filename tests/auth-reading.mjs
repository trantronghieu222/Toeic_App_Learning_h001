import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { storageFixture } from './storage-fixture.mjs';

test('đọc: bản nháp, duyệt độc lập, giới hạn giấy phép, quiz và sổ từ', async () => {
  const db = new PGlite();
  const editor = '50000000-0000-4000-8000-000000000001';
  const reviewer = '50000000-0000-4000-8000-000000000002';
  const learner = '50000000-0000-4000-8000-000000000003';
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const assume = async (id) => {
    await db.exec('reset role');
    await q("select set_config('request.jwt.claim.sub',$1,false)", [id]);
    await db.exec('set role authenticated');
  };
  try {
    await db.exec(`create role authenticated; create role anon; create role service_role; create schema auth;
      create table auth.users(id uuid primary key,raw_user_meta_data jsonb);
      create function auth.uid() returns uuid language sql as
        $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
    await db.exec(storageFixture);
    for (const file of (await readdir('supabase/migrations')).sort()) {
      await db.exec(await readFile('supabase/migrations/' + file, 'utf8'));
    }
    const seed = await readFile('supabase/seeds/demo.sql', 'utf8');
    await db.exec(seed);
    await db.exec(seed);
    await q("insert into auth.users values($1,'{}'),($2,'{}'),($3,'{}')", [
      editor,
      reviewer,
      learner,
    ]);
    await q(
      "insert into toeic.role_assignments(profile_id,role) values($1,'editor'),($1,'reviewer'),($2,'reviewer')",
      [editor, reviewer],
    );
    await q(
      "insert into toeic.editorial_scopes values($1,'story'),($2,'story'),($1,'news'),($2,'news')",
      [editor, reviewer],
    );

    const word = 'ee000000-0000-4000-8000-000000000011';
    const license = 'ee000000-0000-4000-8000-000000000022';
    await q(
      "update toeic.content_versions set author_id=$2,status='in_review' where id=$1",
      [word, editor],
    );
    await q(
      "update toeic.content_versions set reviewer_id=$2,status='published',published_at=now() where id=$1",
      [word, reviewer],
    );
    const [{ id: question }] = await q(
      `with root as (
      insert into toeic.content(kind,slug) values('question','reading-quiz-fixture') returning id)
      insert into toeic.content_versions(content_id,kind,revision,title,author_id)
      select id,'question',1,'Reading quiz',$1 from root returning id`,
      [editor],
    );
    await q(
      "insert into toeic.question_versions(version_id,part,difficulty,topic,stem,explanation,license_id) values($1,7,1,'office','What is the main idea?','Saved explanation',$2)",
      [question, license],
    );
    const [right, wrong] = await q(
      "insert into toeic.choices(version_id,position,body,is_correct) values($1,1,'One',true),($1,2,'Two',false) returning id",
      [question],
    );
    await q(
      "update toeic.content_versions set status='in_review' where id=$1",
      [question],
    );
    await q(
      "update toeic.content_versions set reviewer_id=$2,status='published',published_at=now() where id=$1",
      [question, reviewer],
    );

    await assume(editor);
    const payload = {
      kind: 'story',
      title: 'Office story',
      slug: 'reading-fixture',
      topic: 'office',
      level: 'B1',
      minutes: 3,
      publisher: 'Fixture',
      rights: 'Original fixture',
      attribution: 'Toeic Flow Test',
      usage: 'full',
      sections: [
        'An appointment is on the calendar.',
        '<img src=x onerror=alert(1)>',
      ],
      marks: [
        {
          word,
          section: 1,
          sentence: 'An appointment is on the calendar.',
          term: 'appointment',
        },
      ],
      questions: [{ id: question, skill: 'main_idea' }],
    };
    const save = async (input, target = null) =>
      (await q('select public.reading_edit($1,$2) id', [target, input]))[0].id;
    const transition = (id, operation, note = 'Reviewed fixture') =>
      q('select public.reading_transition($1,$2,$3)', [id, operation, note]);
    await assert.rejects(save({ ...payload, url: 'javascript:alert(1)' }), {
      code: '22023',
    });
    await assert.rejects(
      save({ ...payload, url: 'https://user@example.com' }),
      { code: '22023' },
    );
    await assert.rejects(
      save({
        ...payload,
        usage: 'excerpt',
        sections: ['x'.repeat(1201)],
        marks: [],
      }),
      { code: '22023' },
    );
    await assert.rejects(save({ ...payload, kind: 'news' }), { code: '22023' });
    const draft = await save(payload);
    const [{ data: own }] = await q(
      'select public.reading_editorial($1) data',
      [draft],
    );
    assert.equal(own.entries[0].sections[1], payload.sections[1]);
    await assume(learner);
    assert.equal(
      (await q('select * from public.reading_library(target=>$1)', [draft]))
        .length,
      0,
    );
    assert.equal(
      (await q('select * from public.reading_payload($1)', [draft]))[0]
        .reading_payload,
      null,
    );
    assert.equal(
      (await q('select * from public.reading_editorial($1)', [draft]))[0]
        .reading_editorial.entries.length,
      0,
    );
    await assert.rejects(save(payload, draft), { code: '42501' });
    await assume(editor);
    await transition(draft, 'submit');
    await assert.rejects(transition(draft, 'approve'), { code: '42501' });
    await assume(reviewer);
    await assert.rejects(
      q('select public.transition_revision($1,true)', [draft]),
      { code: '42501' },
    );
    await assert.rejects(transition(draft, 'publish'), { code: '42501' });
    await transition(draft, 'reject', 'Clarify the source');
    await assume(editor);
    assert.equal(
      (await q('select public.reading_editorial($1) data', [draft]))[0].data
        .entries[0].rejection,
      'Clarify the source',
    );
    assert.equal(await save(payload, draft), draft);
    await transition(draft, 'submit');
    await assume(reviewer);
    await transition(draft, 'approve');
    await transition(draft, 'publish');

    await assume(learner);
    const getPayload = async () =>
      (await q('select public.reading_payload($1) data', [draft]))[0].data;
    const reader = await getPayload();
    assert.equal(reader.questions[0].answer, null);
    assert.equal(
      Object.hasOwn(reader.questions[0].choices[0], 'is_correct'),
      false,
    );
    assert.equal(reader.sections[1].body, payload.sections[1]);
    await assert.rejects(
      q('select public.record_reading($1,1,true)', [draft]),
      { code: '22023' },
    );
    await q('select public.record_reading($1,2,true)', [draft]);
    await q('select public.record_reading($1,1,false)', [draft]);
    const listed = await q(
      "select last_section,completed_at from public.reading_library('story','B1','office',3,'read',0,$1)",
      [draft],
    );
    assert.equal(listed[0].last_section, 2);
    assert.ok(listed[0].completed_at);
    const reply = async (choice) =>
      (
        await q('select public.answer_reading($1,$2,$3) answer', [
          draft,
          question,
          choice,
        ])
      )[0].answer;
    assert.deepEqual(await reply(right.id), {
      choice: right.id,
      correct: true,
      explanation: 'Saved explanation',
    });
    assert.equal((await reply(wrong.id)).choice, right.id);
    assert.equal((await getPayload()).questions[0].answer.correct, true);
    const mark = reader.marks[0].id;
    const first = await q('select public.save_reading_mark($1,$2) id', [
      draft,
      mark,
    ]);
    assert.deepEqual(
      await q('select public.save_reading_mark($1,$2) id', [draft, mark]),
      first,
    );
    assert.equal(
      (
        await q('select sentence from public.my_reading_word_sources($1)', [
          [first[0].id],
        ])
      )[0].sentence,
      payload.marks[0].sentence,
    );

    await assume(editor);
    assert.equal((await getPayload()).questions[0].answer, null);
    assert.equal(
      (
        await q('select * from public.my_reading_word_sources($1)', [
          [first[0].id],
        ])
      ).length,
      0,
    );
    const news = await save({
      ...payload,
      kind: 'news',
      slug: 'old-news-fixture',
      usage: 'link_only',
      author: 'Fixture author',
      url: 'https://example.com/news',
      posted: '2001-01-01',
      updated: '2001-01-02',
      sections: [],
      marks: [],
      questions: [],
    });
    await transition(news, 'submit');
    await assume(reviewer);
    await transition(news, 'approve');
    await transition(news, 'publish');
    await assume(learner);
    assert.equal(
      (
        await q(
          'select body_available from public.reading_library(target=>$1)',
          [news],
        )
      )[0].body_available,
      false,
    );
    assert.equal(
      (
        await q(
          "select * from public.reading_library(state_filter=>'recent',target=>$1)",
          [news],
        )
      ).length,
      0,
    );
    await assert.rejects(
      q('select public.record_reading($1,1,false)', [news]),
      { code: 'P0002' },
    );

    await db.exec('reset role');
    await db.exec(
      'alter table toeic.content_licenses disable trigger immutable_license',
    );
    await q(
      `update toeic.content_licenses l set valid_until=statement_timestamp()-interval '1 day'
      from toeic.reading_contents r where r.version_id=$1 and r.license_id=l.id`,
      [draft],
    );
    await db.exec(
      'alter table toeic.content_licenses enable trigger immutable_license',
    );
    await assume(learner);
    const [expired] = await q(
      'select rights_expired,body_available from public.reading_library(target=>$1)',
      [draft],
    );
    assert.deepEqual(expired, { rights_expired: true, body_available: false });
    assert.equal(await getPayload(), null);
    assert.equal(
      (
        await q('select * from public.reading_sections where version_id=$1', [
          draft,
        ])
      ).length,
      0,
    );
    assert.equal(
      (
        await q('select * from public.my_reading_word_sources($1)', [
          [first[0].id],
        ])
      ).length,
      0,
    );
    await db.exec('reset role; set role anon');
    await assert.rejects(q('select public.reading_library()'), {
      code: '42501',
    });
  } finally {
    await db.close();
  }
});
