import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { storageFixture } from './storage-fixture.mjs';

test('thi: phiên bản, section, autosave đảo thứ tự, timeout, nộp lặp và ẩn', async () => {
  const db = new PGlite();
  const editor = '98000000-0000-4000-8000-000000000001';
  const reviewer = '98000000-0000-4000-8000-000000000002';
  const learner = '98000000-0000-4000-8000-000000000003';
  const stranger = '98000000-0000-4000-8000-000000000004';
  const key = (n) => '98100000-0000-4000-8000-' + String(n).padStart(12, '0');
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const as = async (id) => {
    await db.exec('reset role');
    await q("select set_config('request.jwt.claim.sub',$1,false)", [id]);
    await db.exec('set role authenticated');
  };
  const rpc = async (name, args) => {
    const vars = args.map((_, i) => '$' + (i + 1)).join(',');
    return (await q(`select public.${name}(${vars}) data`, args))[0].data;
  };
  try {
    await db.exec(`create role authenticated;create role anon;create role service_role;create schema auth;
      create table auth.users(id uuid primary key,raw_user_meta_data jsonb);
      create function auth.uid() returns uuid language sql as
        $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
    await db.exec(storageFixture);
    for (const name of (await readdir('supabase/migrations')).sort())
      await db.exec(await readFile('supabase/migrations/' + name, 'utf8'));
    await q(
      "insert into auth.users values($1,'{}'),($2,'{}'),($3,'{}'),($4,'{}')",
      [editor, reviewer, learner, stranger],
    );
    await q(
      "insert into toeic.role_assignments(profile_id,role) values($1,'editor'),($2,'reviewer'),($2,'admin')",
      [editor, reviewer],
    );
    await q(
      "insert into toeic.editorial_scopes values($1,'question'),($2,'question'),($1,'test'),($2,'test'),($1,'score_table'),($2,'score_table')",
      [editor, reviewer],
    );
    await db.exec(await readFile('supabase/seeds/demo.sql', 'utf8'));
    const [{ id: audio }] =
      await q(`insert into toeic.media_assets(license_id,bucket,object_key,mime_type,size_bytes,sha256,duration_ms)
      values ('ee000000-0000-4000-8000-000000000022','toeic-listening','fixture.mp3','audio/mpeg',10,repeat('a',64),1000) returning id`);
    await db.exec(
      "insert into storage.objects(bucket_id,name) values('toeic-listening','fixture.mp3')",
    );
    const question = (part) => ({
      title: 'Practice Part ' + part,
      slug: 'exam-fixture-' + part,
      part,
      difficulty: 3,
      skill: 'Fixture',
      topic: 'office',
      stem: 'Choose one.',
      explanation: 'Only visible after completion.',
      transcript: 'Transcript fixture for feedback.',
      choices: ['A', 'B', 'C', 'D'],
      correct: 1,
      publisher: 'Fixture',
      source: 'Original',
      license: 'test-original',
      attribution: 'TOEIC Flow',
      tags: [],
      words: [],
      audio: part < 5 ? audio : null,
    });
    await as(editor);
    const reading = await rpc('save_question_draft', [null, question(5)]);
    const listening = await rpc('save_question_draft', [null, question(3)]);
    for (const id of [reading, listening])
      await rpc('question_transition', [id, 'submit', null]);
    await as(reviewer);
    for (const id of [reading, listening])
      await rpc('question_transition', [id, 'publish', 'Reviewed fixture']);
    await db.exec('reset role');
    const [right, wrong] = await q(
      'select id from toeic.choices where version_id=$1 order by position limit 2',
      [reading],
    );
    const [listenRight] = await q(
      'select id from toeic.choices where version_id=$1 order by position limit 1',
      [listening],
    );

    const draft = (kind, title, slug, config, previous = null) =>
      rpc('save_exam_draft', [null, kind, title, slug, previous, config]);
    const transition = (id, action) =>
      rpc('exam_transition', [id, action, 'Reviewed fixture']);
    const scaleConfig = {
      effective: '2000-01-01',
      publisher: 'Fixture',
      source: 'Original scale fixture',
      license: 'test-original',
      attribution: 'TOEIC Flow',
      listening: [5, 10],
      reading: [5, 15],
    };
    const mixedConfig = {
      mode: 'mini',
      explain: false,
      sections: [
        { section: 'listening', duration_seconds: 3, allow_replay: false },
        { section: 'reading', duration_seconds: 90 },
      ],
      items: [
        { section: 'listening', question: listening },
        { section: 'reading', question: reading },
      ],
    };
    await as(editor);
    const scale = await draft(
      'score_table',
      'Fixture scale',
      'exam-scale',
      scaleConfig,
    );
    await transition(scale, 'submit');
    await assert.rejects(transition(scale, 'publish'), { code: '42501' });
    await as(reviewer);
    await transition(scale, 'publish');
    await as(editor);
    const mini = await draft('test', 'Mini reading', 'exam-mini', {
      mode: 'mini',
      explain: true,
      resumeGrace: 60,
      sections: [{ section: 'reading', duration_seconds: 120 }],
      items: [{ section: 'reading', question: reading }],
    });
    const mixed = await draft('test', 'Mini both', 'exam-mixed', {
      ...mixedConfig,
      score: scale,
    });
    const invalidMock = await draft('test', 'Invalid mock', 'invalid-mock', {
      mode: 'mock',
      sections: [
        { section: 'listening', duration_seconds: 2700 },
        { section: 'reading', duration_seconds: 4500 },
      ],
      items: mixedConfig.items,
    });
    for (const id of [mini, mixed, invalidMock]) await transition(id, 'submit');
    await as(reviewer);
    await assert.rejects(transition(invalidMock, 'publish'), { code: '23514' });
    await transition(mini, 'publish');
    await transition(mixed, 'publish');

    await as(learner);
    assert.equal(
      (await q('select id from public.search_exam_card($1)', [mini]))[0].id,
      mini,
    );
    assert.deepEqual(
      await q('select id from public.search_exam_card($1)', [invalidMock]),
      [],
    );
    assert.equal(
      (await q("select id from public.global_search('mini reading','test')"))[0]
        .id,
      mini,
    );
    const topics = await q(
      "select * from public.global_search('office','question')",
    );
    assert.equal(topics.length, 2);
    assert.doesNotMatch(
      JSON.stringify(topics),
      /Choose one|Only visible|Transcript fixture/,
    );
    const start = (id, index) => rpc('start_exam', [id, key(index)]);
    const read = (id) => rpc('exam_snapshot', [id]);
    const save = (id, position, choice, sequence) =>
      rpc('save_exam_choice', [id, position, choice, sequence]);
    const finish = (id, submit = true) => rpc('finish_exam', [id, submit]);
    const id = await start(mini, 1);
    await assert.rejects(
      q('select public.save_response($1,1::smallint,$2,false,100)', [
        id,
        right.id,
      ]),
      { code: '42501' },
    );
    await assert.rejects(
      q('select public.write_response_internal($1,1::smallint,$2,false,100)', [
        id,
        right.id,
      ]),
      { code: '42501' },
    );
    assert.equal(await start(mini, 1), id);
    await assert.rejects(start(mixed, 1), { code: '23505' });
    const startSnapshot = await read(id);
    assert.equal(
      Date.parse(startSnapshot.deadline) - Date.parse(startSnapshot.started),
      120000,
    );
    assert.equal(startSnapshot.items[0].feedback, null);
    assert.equal(
      Object.hasOwn(startSnapshot.items[0].options[0], 'is_correct'),
      false,
    );
    assert.deepEqual(await save(id, 1, right.id, 2), {
      accepted: true,
      revision: 2,
      choice: right.id,
    });
    assert.deepEqual(await save(id, 1, wrong.id, 1), {
      accepted: false,
      reason: 'stale',
      revision: 2,
      choice: right.id,
    });
    assert.deepEqual(await save(id, 1, right.id, 2), {
      accepted: true,
      revision: 2,
      choice: right.id,
    });
    await assert.rejects(save(id, 1, key(99), 3), { code: '22023' });
    assert.equal((await read(id)).items[0].choice, right.id);
    await db.exec("set timezone to 'Asia/Ho_Chi_Minh'");
    assert.equal(
      Date.parse((await read(id)).deadline),
      Date.parse(startSnapshot.deadline),
    );
    await db.exec("set timezone to 'America/New_York'");
    assert.equal(
      Date.parse((await read(id)).deadline),
      Date.parse(startSnapshot.deadline),
    );
    await as(stranger);
    await assert.rejects(read(id), { code: 'P0002' });
    await assert.rejects(finish(id), { code: 'P0002' });
    await as(learner);
    const finishRace = await Promise.all([
      finish(id),
      finish(id),
      save(id, 1, wrong.id, 3),
    ]);
    assert.deepEqual(finishRace.slice(0, 2), ['submitted', 'submitted']);
    assert.equal(finishRace[2].accepted, false);
    const final = await read(id);
    assert.equal(final.result.correct, 1);
    assert.equal(final.result.listening, null);
    assert.equal(final.items[0].feedback.correctChoice, right.id);
    assert.equal(
      final.items[0].feedback.transcript,
      'Transcript fixture for feedback.',
    );
    assert.equal(final.result.breakdown.length, 2);
    await as(reviewer);
    await rpc('hide_exam_attempt', [id, 'Fixture hidden']);
    await as(learner);
    await assert.rejects(read(id), { code: 'P0002' });
    assert.equal(
      (await q('select * from public.my_attempts where id=$1', [id])).length,
      0,
    );

    const mixedId = await start(mixed, 2);
    assert.equal((await read(mixedId)).items[1].stem, null);
    assert.equal((await save(mixedId, 2, right.id, 1)).reason, 'closed');
    assert.equal((await save(mixedId, 1, listenRight.id, 1)).accepted, true);

    await as(editor);
    const scale2 = await draft(
      'score_table',
      'Fixture scale v2',
      'unused',
      { ...scaleConfig, reading: [20, 25] },
      scale,
    );
    await transition(scale2, 'submit');
    await as(reviewer);
    await transition(scale2, 'publish');
    const insertAttempt = async (
      form,
      startOffset,
      deadlineOffset,
      lastSeen,
    ) => {
      await db.exec('reset role');
      const [{ id }] = await q(
        `insert into toeic.attempts(profile_id,test_version_id,mode,started_at,deadline_at,start_key)
        values($1,$2,'mini',clock_timestamp()+make_interval(secs=>$3),clock_timestamp()+make_interval(secs=>$4),gen_random_uuid()) returning id`,
        [learner, form, startOffset, deadlineOffset],
      );
      await q(
        'insert into toeic.exam_runtime values($1,clock_timestamp()+make_interval(secs=>$2),null)',
        [id, lastSeen],
      );
      await as(learner);
      return id;
    };
    await db.exec('select pg_sleep(4)');
    const readingWindow = await insertAttempt(mixed, -4, 80, -1);
    assert.equal(
      (await read(readingWindow)).sections.find((s) => s.active).name,
      'reading',
    );
    assert.equal(
      (await save(readingWindow, 1, listenRight.id, 1)).reason,
      'closed',
    );
    assert.equal((await save(readingWindow, 2, right.id, 1)).accepted, true);
    await finish(readingWindow);
    const scored = await read(readingWindow);
    assert.equal(scored.result.reading, 15);
    assert.equal(scored.result.scaleRevision, 1);
    assert.equal(scored.items[1].feedback, null);
    const expired = await insertAttempt(mini, -180, -1, -2);
    const expiryRace = await Promise.all([
      finish(expired),
      finish(expired, false),
      save(expired, 1, right.id, 1),
    ]);
    assert.deepEqual(expiryRace.slice(0, 2), ['timed_out', 'timed_out']);
    assert.equal(expiryRace[2].accepted, false);
    assert.equal((await read(expired)).result.omitted, 1);
    const grace = await insertAttempt(mini, -90, 30, -61);
    assert.equal((await read(grace)).status, 'timed_out');

    await db.exec('reset role');
    assert.equal(
      (
        await q(
          'select count(*)::int count from toeic.attempt_results where attempt_id=$1',
          [id],
        )
      )[0].count,
      1,
    );
    assert.deepEqual(
      await q(
        'select applied_score_version from toeic.attempt_results where attempt_id=$1',
        [readingWindow],
      ),
      [{ applied_score_version: scale }],
    );
    const [{ id: fixtureLicense }] = await q(`with source as (
      insert into toeic.content_sources(publisher,source_label) values('Fixture','Mock fixture') returning id)
      insert into toeic.content_licenses(source_id,rights_code,attribution,usage_mode)
      select id,'fixture-original','TOEIC Flow','full' from source returning id`);
    const [{ id: image }] = await q(
      `insert into toeic.media_assets(license_id,bucket,object_key,mime_type,size_bytes,sha256)
      values($1,'toeic-listening','mock-fixture.png','image/png',10,repeat('b',64)) returning id`,
      [fixtureLicense],
    );
    await db.exec(
      "insert into storage.objects(bucket_id,name) values('toeic-listening','mock-fixture.png')",
    );
    await q(
      `with roots as (insert into toeic.content(kind,slug) select 'question','mock-fixture-'||n from generate_series(1,200) n returning id)
      insert into toeic.content_versions(content_id,kind,revision,title,author_id) select id,'question',1,'Mock fixture',$1 from roots`,
      [editor],
    );
    const mockItems =
      await q(`select v.id as question,split_part(c.slug,'-',3)::int as n
      from toeic.content c join toeic.content_versions v on v.content_id=c.id where c.slug like 'mock-fixture-%' order by n`);
    await q(
      `with ids as (select v.id,split_part(c.slug,'-',3)::int n from toeic.content c join toeic.content_versions v on v.content_id=c.id where c.slug like 'mock-fixture-%')
      insert into toeic.question_versions(version_id,part,difficulty,topic,skill,question_type,stimulus,image_alt,stem,explanation,license_id)
      select id,case when n<=6 then 1 when n<=31 then 2 when n<=70 then 3 when n<=100 then 4
        when n<=130 then 5 when n<=146 then 6 else 7 end,2,'office','Fixture','Fixture','Mock passage','Fixture image',
        'Choose','Fixture explanation',$1 from ids`,
      [fixtureLicense],
    );
    await q(`insert into toeic.choices(version_id,position,body,is_correct)
      select q.version_id,n,n::text,n=1 from toeic.question_versions q join toeic.content_versions v on v.id=q.version_id
      cross join lateral generate_series(1,case when q.part=2 then 3 else 4 end) n where v.title='Mock fixture'`);
    await q(
      `insert into toeic.version_media
      select q.version_id,$1::uuid,'audio' from toeic.question_versions q join toeic.content_versions v on v.id=q.version_id
      where v.title='Mock fixture' and q.part<=4
      union all select q.version_id,$2::uuid,'image' from toeic.question_versions q join toeic.content_versions v on v.id=q.version_id
      where v.title='Mock fixture' and q.part=1`,
      [audio, image],
    );
    await q(
      "update toeic.content_versions set status='in_review' where title='Mock fixture'",
    );
    await q(
      "update toeic.content_versions set status='published',published_at=clock_timestamp(),reviewer_id=$1 where title='Mock fixture'",
      [reviewer],
    );
    await as(editor);
    const mock = await draft('test', 'Full mock', 'full-mock', {
      mode: 'mock',
      sections: [
        { section: 'listening', duration_seconds: 2700 },
        { section: 'reading', duration_seconds: 4500 },
      ],
      items: mockItems.map(({ question, n }) => ({
        question,
        section: n <= 100 ? 'listening' : 'reading',
      })),
    });
    await transition(mock, 'submit');
    await as(reviewer);
    await transition(mock, 'publish');
    await as(learner);
    const expiredLicenseAttempt = await insertAttempt(mixed, -4, 80, -1);
    assert.equal(
      (await save(expiredLicenseAttempt, 2, right.id, 1)).accepted,
      true,
    );
    await db.exec(
      'reset role; alter table toeic.content_licenses disable trigger immutable_license',
    );
    await q(
      `update toeic.content_licenses set valid_until=now()-interval '1 second'
      where id=(select license_id from toeic.score_table_versions where version_id=$1)`,
      [scale],
    );
    await db.exec(
      'alter table toeic.content_licenses enable trigger immutable_license',
    );
    await as(learner);
    assert.equal(await finish(expiredLicenseAttempt), 'submitted');
    const raw = await read(expiredLicenseAttempt);
    assert.equal(raw.result.correct, 1);
    assert.equal(raw.result.scaleRevision, null);
    assert.equal(raw.result.reading, null);
    const full = await read(await start(mock, 77));
    assert.equal(full.items.length, 200);
    assert.equal(full.sections[0].active, true);
    assert.equal(full.items[100].stem, null);
    assert.equal(full.items[0].audio.replay, false);
    assert.equal(Date.parse(full.deadline) - Date.parse(full.started), 7200000);
    await db.exec('reset role');
    const [{ content_id: miniRoot }] = await q(
      'select content_id from toeic.content_versions where id=$1',
      [mini],
    );
    await as(reviewer);
    await rpc('archive_content', [miniRoot, 'Retired form fixture']);
    await as(learner);
    await assert.rejects(read(grace), { code: 'P0002' });
    await assert.rejects(start(mini, 78), { code: 'P0002' });
    assert.equal(
      (await q('select id from public.exam_catalog() where id=$1', [mini]))
        .length,
      0,
    );
  } finally {
    await db.close();
  }
});
