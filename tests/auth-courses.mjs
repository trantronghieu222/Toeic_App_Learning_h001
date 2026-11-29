import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { storageFixture } from './storage-fixture.mjs';

test('khóa học: duyệt, media, ghi danh, tiến độ, resume và lưu trữ theo phiên bản', async () => {
  const db = new PGlite();
  const editor = '80000000-0000-4000-8000-000000000001';
  const reviewer = '80000000-0000-4000-8000-000000000002';
  const learner = '80000000-0000-4000-8000-000000000003';
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const as = async (id) => {
    await db.exec('reset role');
    await q("select set_config('request.jwt.claim.sub',$1,false)", [id]);
    await db.exec('set role authenticated');
  };
  const publish = async (id) => {
    await q(
      "update toeic.content_versions set status='in_review' where id=$1",
      [id],
    );
    await q(
      "update toeic.content_versions set status='published',reviewer_id=$2,published_at=statement_timestamp() where id=$1",
      [id, reviewer],
    );
  };
  try {
    await db.exec(`create role authenticated;create role anon;create role service_role;create schema auth;
      create table auth.users(id uuid primary key,raw_user_meta_data jsonb);
      create function auth.uid() returns uuid language sql as
        $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
    await db.exec(storageFixture);
    for (const name of (await readdir('supabase/migrations')).sort())
      await db.exec(await readFile('supabase/migrations/' + name, 'utf8'));
    const seed = await readFile('supabase/seeds/demo.sql', 'utf8');
    await db.exec(seed);
    await db.exec(seed);
    await q("insert into auth.users values($1,'{}'),($2,'{}'),($3,'{}')", [
      editor,
      reviewer,
      learner,
    ]);
    await q(
      "insert into toeic.role_assignments(profile_id,role) values($1,'editor'),($1,'reviewer'),($2,'reviewer'),($2,'admin')",
      [editor, reviewer],
    );
    await q(
      "insert into toeic.editorial_scopes values($1,'course'),($2,'course')",
      [editor, reviewer],
    );
    const license = 'ee000000-0000-4000-8000-000000000022';
    const [{ id: asset }] = await q(
      `insert into toeic.media_assets(license_id,bucket,object_key,mime_type,size_bytes,sha256)
      values($1,'private','lesson.mp3','audio/mpeg',8,repeat('a',64)) returning id`,
      [license],
    );
    await db.exec("insert into storage.buckets values('private',false)");
    const word = 'ee000000-0000-4000-8000-000000000011';
    await q('update toeic.content_versions set author_id=$2 where id=$1', [
      word,
      editor,
    ]);
    await publish(word);
    const [{ id: question }] = await q(
      `with root as (insert into toeic.content(kind,slug) values('question','course-quiz-fixture') returning id)
      insert into toeic.content_versions(content_id,kind,revision,title,author_id) select id,'question',1,'Quiz',$1 from root returning id`,
      [editor],
    );
    await q(
      "insert into toeic.question_versions(version_id,part,difficulty,topic,stem,explanation,license_id) values($1,5,1,'office','Choose.','Explanation',$2)",
      [question, license],
    );
    const [correct, wrong] = await q(
      "insert into toeic.choices(version_id,position,body,is_correct) values($1,1,'Correct',true),($1,2,'Wrong',false) returning id",
      [question],
    );
    await publish(question);

    const payload = {
      title: 'TOEIC course',
      slug: 'course-fixture',
      summary: 'Fixture summary',
      level: 'B1',
      goal: 650,
      minutes: 30,
      modules: [
        {
          title: 'Module',
          lessons: [
            {
              title: 'First',
              body: 'Introduction',
              activities: [
                { kind: 'text', body: 'Read this.', required: true },
                { kind: 'media', asset, required: true },
                { kind: 'content', target: question, required: true },
                { kind: 'content', target: word, required: false },
              ],
            },
            {
              title: 'Second',
              body: 'Read the second lesson.',
              activities: [],
            },
          ],
        },
      ],
    };
    const save = async (input, target = null) =>
      (await q('select public.save_course_draft($1,$2) id', [target, input]))[0]
        .id;
    const outline = async (id, preview = false) =>
      (await q('select public.course_outline($1,$2) data', [id, preview]))[0]
        .data;
    const lesson = async (id, lessonId, preview = false) =>
      (
        await q('select public.course_lesson($1,$2,$3) data', [
          id,
          lessonId,
          preview,
        ])
      )[0].data;
    const transition = (id, op, note = 'Reviewed fixture') =>
      q('select public.course_transition($1,$2,$3)', [id, op, note]);
    const enroll = (id) => q('select public.enroll_course($1)', [id]);
    const record = async (id, lessonId, activity = null, choice = null) =>
      (
        await q('select public.record_course_lesson($1,$2,$3,$4) data', [
          id,
          lessonId,
          activity,
          choice,
        ])
      )[0].data;
    await as(editor);
    const id = await save(payload);
    assert.equal(await save(payload, id), id);
    const preview = await outline(id, true);
    const [first, second] = preview.modules[0].lessons;
    assert.equal(
      (await lesson(id, first.id, true)).activities[1].available,
      false,
    );
    assert.match(
      (await q('select public.course_checks($1) data', [id]))[0].data.join(),
      /Thiếu tệp/,
    );
    await as(learner);
    assert.equal(await outline(id), null);
    assert.equal(await lesson(id, first.id, true), null);
    await assert.rejects(enroll(id), { code: 'P0002' });
    await assert.rejects(q('select body from public.lessons'), {
      code: '42501',
    });
    await assert.rejects(save(payload, id), { code: '42501' });
    await as(editor);
    await transition(id, 'submit');
    await assert.rejects(transition(id, 'approve_publish'), { code: '42501' });
    await as(reviewer);
    await assert.rejects(
      q('select public.transition_revision($1,true)', [id]),
      { code: '42501' },
    );
    await assert.rejects(transition(id, 'approve_publish'), { code: '23514' });
    await transition(id, 'reject', 'Upload the media');
    await as(editor);
    assert.equal(
      (await q('select public.course_draft($1) data', [id]))[0].data.rejection,
      'Upload the media',
    );
    await transition(id, 'submit');
    await db.exec(
      "reset role; insert into storage.objects values('private','lesson.mp3')",
    );
    await as(reviewer);
    await transition(id, 'approve_publish');

    await db.exec('reset role');
    const captions = 'WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nOffice notice.';
    await q(
      "insert into toeic.media_accessibility values($1,'en','Office notice.',$2)",
      [asset, captions],
    );
    await as(learner);
    assert.equal(
      (await q("select id from public.course_catalog('b1',650)"))[0].id,
      id,
    );
    assert.equal(await lesson(id, first.id), null);
    await assert.rejects(record(id, first.id), { code: '42501' });
    assert.deepEqual(
      await q("select id from public.global_search('first','lesson')"),
      [],
    );
    await as(editor);
    const previewMedia = (await lesson(id, first.id, true)).activities[1];
    await as(learner);
    assert.equal(
      (
        await q('select public.course_media_captions($1,$2) caption', [
          id,
          previewMedia.id,
        ])
      )[0].caption,
      null,
    );
    await enroll(id);
    await enroll(id);
    assert.equal(
      (await q('select * from public.enrollments where version_id=$1', [id]))
        .length,
      1,
    );
    assert.equal((await outline(id)).resume, first.id);
    const [text, media, quiz, vocab] = (await lesson(id, first.id)).activities;
    assert.equal(
      (await q("select id from public.global_search('first','lesson')"))[0].id,
      first.id,
    );
    assert.equal(media.transcript, 'Office notice.');
    assert.equal(media.captionLanguage, 'en');
    assert.equal(
      (
        await q('select public.course_media_captions($1,$2) caption', [
          id,
          media.id,
        ])
      )[0].caption,
      captions,
    );
    assert.equal(Object.hasOwn(quiz.choices[0], 'is_correct'), false);
    assert.equal((await record(id, first.id, text.id)).percent, 33);
    assert.equal((await record(id, first.id, text.id)).percent, 33);
    await assert.rejects(record(id, first.id, vocab.id), { code: '23514' });
    await q('select public.save_vocabulary($1)', [word]);
    assert.equal((await record(id, first.id, vocab.id)).percent, 33);
    assert.deepEqual(await record(id, first.id, quiz.id, wrong.id), {
      correct: false,
    });
    assert.equal((await record(id, first.id, quiz.id, correct.id)).percent, 66);
    assert.deepEqual(
      await q('select * from public.course_media_asset($1,$2)', [id, media.id]),
      [{ bucket: 'private', object_key: 'lesson.mp3' }],
    );
    await db.exec(
      "reset role; delete from storage.objects where name='lesson.mp3'",
    );
    await as(learner);
    assert.equal((await lesson(id, first.id)).activities[1].available, false);
    assert.equal(
      (
        await q('select * from public.course_media_asset($1,$2)', [
          id,
          media.id,
        ])
      ).length,
      0,
    );
    await assert.rejects(record(id, first.id, media.id), { code: 'P0002' });
    await db.exec(
      "reset role; insert into storage.objects values('private','lesson.mp3')",
    );
    await as(learner);
    assert.equal((await record(id, first.id, media.id)).percent, 100);
    assert.equal((await outline(id)).resume, second.id);
    await assert.rejects(
      q('update public.lesson_progress set progress_percent=1'),
      { code: '42501' },
    );

    await as(editor);
    const next = await save({
      ...payload,
      previous: id,
      title: 'Updated course',
    });
    await transition(next, 'submit');
    await as(reviewer);
    await transition(next, 'approve_publish');
    const root = (await q('select public.course_editorial($1) data', [id]))[0]
      .data.entries[0].root;
    assert.equal(await lesson(id, first.id), null);
    await as(learner);
    assert.deepEqual(
      await q("select id from public.course_catalog('B1',650)"),
      [{ id: next }],
    );
    assert.equal((await outline(id)).resume, second.id);
    assert.equal((await lesson(id, first.id)).percent, 100);
    await as(reviewer);
    await q("select public.archive_content($1,'Archive test')", [root]);
    await assert.rejects(enroll(next), { code: 'P0002' });
    await as(learner);
    assert.equal(
      (await q("select id from public.course_catalog('B1',650)")).length,
      0,
    );
    assert.deepEqual(
      await q('select id,archived from public.course_catalog(mine=>true)'),
      [{ id, archived: true }],
    );
    assert.equal((await record(id, second.id)).percent, 100);
    assert.equal((await outline(id)).resume, null);

    await db.exec('reset role');
    assert.ok(
      (
        await q(
          "select changes from toeic.audit_logs where entity_id=$1 and action='course.update'",
          [id],
        )
      )[0].changes.snapshot,
    );
    assert.equal(
      (
        await q(
          "select to_regclass('toeic.activity_progress') is not null present",
        )
      )[0].present,
      true,
    );
  } finally {
    await db.close();
  }
});
