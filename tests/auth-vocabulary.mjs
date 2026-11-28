import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { storageFixture } from './storage-fixture.mjs';

test('từ vựng: danh mục, lưu lặp, quyền sở hữu, lịch và múi giờ', async () => {
  const db = new PGlite();
  const owner = '10000000-0000-4000-8000-000000000001';
  const stranger = '10000000-0000-4000-8000-000000000002';
  const request = '20000000-0000-4000-8000-000000000001';
  const session = '20000000-0000-4000-8000-000000000002';
  const rows = async (sql, args = []) => (await db.query(sql, args)).rows;
  const assume = async (user) => {
    await db.exec('reset role');
    await rows("select set_config('request.jwt.claim.sub',$1,false)", [user]);
    await db.exec('set role authenticated');
  };

  try {
    await db.exec(`
      create role authenticated; create role anon; create role service_role; create schema auth;
      create table auth.users(id uuid primary key,raw_user_meta_data jsonb);
      create function auth.uid() returns uuid language sql as
        $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    `);
    await db.exec(storageFixture);
    for (const file of (await readdir('supabase/migrations')).sort())
      await db.exec(await readFile('supabase/migrations/' + file, 'utf8'));
    await rows("insert into auth.users values($1,'{}'),($2,'{}')", [
      owner,
      stranger,
    ]);

    const [{ id: root }] = await rows(
      "insert into toeic.content(kind,slug) values('word','meeting') returning id",
    );
    const [{ id: word }] = await rows(
      "insert into toeic.content_versions(content_id,kind,revision,title) values($1,'word',1,'Meeting') returning id",
      [root],
    );
    const [{ id: nextWord }] = await rows(
      "insert into toeic.content_versions(content_id,kind,revision,title) values($1,'word',2,'Meeting') returning id",
      [root],
    );
    await rows(
      "insert into toeic.vocabulary_entries(version_id,lemma,meaning_vi,part_of_speech,topic,level,toeic_part) values($1,'meeting','cuộc họp','noun','office','B1',5),($2,'meeting','buổi họp','noun','office','B1',5)",
      [word, nextWord],
    );
    const publish = async (version) => {
      await rows(
        "update toeic.content_versions set status='in_review',author_id=$2 where id=$1",
        [version, owner],
      );
      await rows(
        "update toeic.content_versions set status='published',reviewer_id=$2,published_at=statement_timestamp() where id=$1",
        [version, stranger],
      );
    };
    const [{ id: license }] = await rows(`with source as (
      insert into toeic.content_sources(publisher,original_url) values('Fixture','https://example.com') returning id)
      insert into toeic.content_licenses(source_id,rights_code,attribution,usage_mode)
      select id,'fixture','Fixture attribution','full' from source returning id`);
    const [{ id: audio }] = await rows(
      `insert into toeic.media_assets(license_id,bucket,object_key,mime_type,size_bytes,sha256)
      values($1,'vocabulary','meeting.mp3','audio/mpeg',8,repeat('a',64)) returning id`,
      [license],
    );
    await rows(
      'update toeic.vocabulary_entries set license_id=$2 where version_id=$1',
      [word, license],
    );
    await rows(
      "insert into toeic.version_media values($1,$2,'pronunciation')",
      [word, audio],
    );
    await publish(word);

    const [{ id: course }] = await rows(`with root as (
      insert into toeic.content(kind,slug) values('course','course-fixture') returning id)
      insert into toeic.content_versions(content_id,kind,revision,title) select id,'course',1,'Fixture course' from root returning id`);
    await rows(
      "insert into toeic.course_versions(version_id,summary,level) values($1,'Fixture','B1')",
      [course],
    );
    const [{ id: module }] = await rows(
      "insert into toeic.course_modules(version_id,position,title) values($1,1,'Fixture') returning id",
      [course],
    );
    const [{ id: lesson }] = await rows(
      "insert into toeic.lessons(version_id,module_id,position,title,body) values($1,$2,1,'Fixture','English') returning id",
      [course, module],
    );
    await rows(
      'insert into toeic.lesson_words(version_id,lesson_id,word_version_id) values($1,$2,$3)',
      [course, lesson, word],
    );
    await publish(course);
    const [{ id: question }] = await rows(`with root as (
      insert into toeic.content(kind,slug) values('question','question-fixture') returning id)
      insert into toeic.content_versions(content_id,kind,revision,title)
      select id,'question',1,'Fixture question' from root returning id`);
    await rows(
      "insert into toeic.question_versions(version_id,part,difficulty,topic,stem,explanation,license_id) values($1,5,1,'office','Stem','Explanation',$2)",
      [question, license],
    );
    await rows(
      "insert into toeic.choices(version_id,position,body,is_correct) values($1,1,'One',true),($1,2,'Two',false)",
      [question],
    );
    await rows('insert into toeic.question_words values($1,$2)', [
      question,
      word,
    ]);
    await publish(question);

    const [{ id: story }] = await rows(`with root as (
      insert into toeic.content(kind,slug) values('story','story-fixture') returning id)
      insert into toeic.content_versions(content_id,kind,revision,title)
      select id,'story',1,'Fixture story' from root returning id`);
    await rows(
      "insert into toeic.reading_contents(version_id,kind,level,topic,reading_minutes,license_id) values($1,'story','B1','office',2,$2)",
      [story, license],
    );
    await rows(
      "insert into toeic.reading_sections(version_id,position,body) values($1,1,'English fixture')",
      [story],
    );
    await rows('insert into toeic.reading_words values($1,$2)', [story, word]);
    await publish(story);

    const [{ vn, nyShort, nyLong }] = await rows(`select
      toeic.vocabulary_day_start('2026-11-28 17:00Z','Asia/Ho_Chi_Minh')::text vn,
      (toeic.vocabulary_day_start('2026-03-09 16:00Z','America/New_York')-
       toeic.vocabulary_day_start('2026-03-08 16:00Z','America/New_York'))::text "nyShort",
      (toeic.vocabulary_day_start('2026-11-02 16:00Z','America/New_York')-
       toeic.vocabulary_day_start('2026-11-01 16:00Z','America/New_York'))::text "nyLong"`);
    assert.equal(vn, '2026-11-28 17:00:00+00');
    assert.equal(nyShort, '23:00:00');
    assert.equal(nyLong, '1 day 01:00:00');

    await assume(owner);
    assert.deepEqual(
      (
        await rows(
          "select version_id from public.vocabulary_catalog('cuộc','office','B1',5)",
        )
      ).map((row) => row.version_id),
      [word],
    );
    assert.equal(
      (await rows("select from public.vocabulary_catalog('','office','B2',5)"))
        .length,
      0,
    );
    await assert.rejects(
      rows('select public.save_vocabulary($1)', [nextWord]),
      { code: 'P0002' },
    );
    await assert.rejects(
      rows("select public.save_vocabulary($1,'lesson',$2)", [word, request]),
      { code: 'P0002' },
    );
    assert.deepEqual(
      await rows(
        "select version_id from public.vocabulary_catalog(source_type=>'lesson',source_id=>$1)",
        [lesson],
      ),
      [{ version_id: word }],
    );
    const [{ id }] = await rows(
      "select public.save_vocabulary($1,'lesson',$2) id",
      [word, lesson],
    );
    assert.deepEqual(
      await rows("select public.save_vocabulary($1,'lesson',$2) id", [
        word,
        lesson,
      ]),
      [{ id }],
    );
    assert.deepEqual(
      await rows('select public.save_vocabulary($1) id', [word]),
      [{ id }],
    );
    for (const [kind, source] of [
      ['question', question],
      ['reading', story],
    ]) {
      assert.deepEqual(
        await rows('select public.save_vocabulary($1,$2,$3) id', [
          word,
          kind,
          source,
        ]),
        [{ id }],
      );
    }
    assert.deepEqual(
      await rows('select * from public.vocabulary_audio_asset($1)', [word]),
      [{ bucket: 'vocabulary', object_key: 'meeting.mp3' }],
    );
    assert.deepEqual(
      await rows('select * from public.vocabulary_audio_asset($1)', [nextWord]),
      [],
    );
    assert.equal(
      (await rows("select from public.vocabulary_notebook('due')")).length,
      1,
    );
    await rows("select public.update_vocabulary_item($1,'Bản ghi riêng')", [
      id,
    ]);

    await assume(stranger);
    assert.equal(
      (await rows('select from public.vocabulary_notebook()')).length,
      0,
    );
    await assert.rejects(
      rows("select public.update_vocabulary_item($1,'khác')", [id]),
      { code: 'P0002' },
    );
    const rate = 'select public.rate_vocabulary($1,$2,0,$3,$4) result';
    const args = [id, word, request, session];
    await assert.rejects(rows(rate, args), { code: 'P0002' });

    await assume(owner);
    const first = await rows(rate, args);
    assert.equal(first[0].result.schedule_version, 1);
    assert.deepEqual(await rows(rate, args), first);
    assert.deepEqual(await rows(rate, [id, word, stranger, session]), first);
    await assert.rejects(rows(rate.replace(',0,', ',3,'), args), {
      code: '23505',
    });
    await assert.rejects(rows(rate, [id, word, stranger, stranger]), {
      code: '23505',
    });
    assert.equal(
      (await rows("select from public.vocabulary_notebook('forgotten')"))
        .length,
      1,
    );
    assert.equal(
      (await rows("select from public.vocabulary_notebook('due')")).length,
      0,
    );
    assert.deepEqual(
      (await rows('select public.vocabulary_stats() stats'))[0].stats,
      { due: 0, saved: 1, remembered: 0, reviewed_today: 1 },
    );

    await db.exec('reset role');
    const [event] =
      await rows(`select schedule_version,reviewed_word_version_id,
      extract(epoch from next_due_at-occurred_at)::int delay from toeic.review_events`);
    assert.deepEqual(event, {
      schedule_version: 1,
      reviewed_word_version_id: word,
      delay: 3600,
    });
    await db.exec(`update toeic.profiles set timezone='Asia/Ho_Chi_Minh';
      update toeic.review_items set due_at=toeic.vocabulary_day_start(statement_timestamp(),'Asia/Ho_Chi_Minh')-interval '1 microsecond'`);
    await publish(nextWord);

    await assume(owner);
    assert.equal(
      (await rows("select from public.vocabulary_notebook('overdue')")).length,
      1,
    );
    assert.deepEqual(
      await rows('select version_id from public.vocabulary_catalog()'),
      [{ version_id: nextWord }],
    );
    assert.deepEqual(
      await rows('select public.save_vocabulary($1) id', [nextWord]),
      [{ id }],
    );
    await assert.rejects(rows(rate, [id, word, stranger, stranger]), {
      code: '23505',
    });
    await rows('select public.update_vocabulary_item($1,null,true)', [id]);
    assert.equal(
      (await rows('select from public.vocabulary_notebook()')).length,
      0,
    );
    assert.deepEqual(
      await rows('select public.save_vocabulary($1) id', [nextWord]),
      [{ id }],
    );
    assert.deepEqual(
      await rows('select version_id,note from public.vocabulary_notebook()'),
      [{ version_id: nextWord, note: 'Bản ghi riêng' }],
    );
    await db.exec('reset role; set role anon');
    await assert.rejects(rows('select public.vocabulary_stats()'), {
      code: '42501',
    });
  } finally {
    await db.close();
  }
});
