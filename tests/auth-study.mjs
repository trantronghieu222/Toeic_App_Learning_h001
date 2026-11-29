import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { storageFixture } from './storage-fixture.mjs';
import { studyEmailAdapter } from '../src/features/study/provider.ts';

test('email adapter remains disabled locally and retries with a stable idempotency key', async () => {
  const configured = {
    NODE_ENV: 'production',
    STUDY_EMAIL_ENV: 'production',
    STUDY_EMAIL_PROVIDER: 'resend',
    REMINDER_RESEND_API_KEY: 'fixture',
    STUDY_EMAIL_FROM: 'Study Fixture <fixture@example.test>',
    SUPABASE_URL: 'https://project.example.test',
  };
  let calls = 0;
  const keys = [];
  const transport = async (url, options) => {
    assert.equal(url, 'https://api.resend.com/emails');
    keys.push(options.headers['Idempotency-Key']);
    calls++;
    return calls === 1
      ? new Response('{}', { status: 503 })
      : Response.json({ id: 'provider-fixture' });
  };
  assert.equal(
    studyEmailAdapter({ ...configured, NODE_ENV: 'test' }, transport),
    null,
  );
  assert.equal(
    studyEmailAdapter({ ...configured, STUDY_EMAIL_ENV: '' }, transport),
    null,
  );
  assert.equal(
    studyEmailAdapter(
      { ...configured, SUPABASE_URL: 'http://127.0.0.1:54321' },
      transport,
    ),
    null,
  );
  assert.equal(calls, 0);
  const adapter = studyEmailAdapter(configured, transport);
  const job = {
    event_id: 'notice',
    token_id: 'first',
    kind: 'study_reminder',
    task_count: 2,
    recipient: 'fixture@example.test',
  };
  assert.deepEqual(await adapter.send(job), {
    delivered: false,
    retryable: true,
  });
  assert.deepEqual(await adapter.send({ ...job, token_id: 'second' }), {
    delivered: true,
    retryable: false,
  });
  assert.deepEqual(keys, ['toeic-study-notice', 'toeic-study-notice']);
  const bad = studyEmailAdapter(configured, async () => Response.json({}));
  assert.deepEqual(await bad.send(job), { delivered: false, retryable: true });
});

test('study tasks and notifications use progress, local days, retries and opt-outs', async () => {
  const db = new PGlite();
  const learner = '53000000-0000-4000-8000-000000000001';
  const outsider = '53000000-0000-4000-8000-000000000002';
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const as = async (id) => {
    await db.exec('reset role');
    await q("select set_config('request.jwt.claim.sub',$1,false)", [id]);
    await db.exec('set role authenticated');
  };
  const service = () => db.exec('reset role;set role service_role');
  const rpc = async (name, args = []) => {
    const vars = args.map((_, i) => '$' + (i + 1)).join(',');
    return (await q(`select public.${name}(${vars}) data`, args))[0].data;
  };
  try {
    await db.exec(`create role authenticated;create role anon;create role service_role;create schema auth;
      create table auth.users(id uuid primary key,raw_user_meta_data jsonb,email varchar(255),email_confirmed_at timestamptz);
      create function auth.uid() returns uuid language sql as
        $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
    await db.exec(storageFixture);
    for (const name of (await readdir('supabase/migrations')).sort())
      await db.exec(await readFile('supabase/migrations/' + name, 'utf8'));
    await q(
      "insert into auth.users values($1,'{}','learner@example.test',now()),($2,'{}','other@example.test',now())",
      [learner, outsider],
    );

    const [{ spring, fall, vietnam }] = await q(`select
      toeic.study_local_reminder('2026-03-08','02:30','America/New_York')=timestamptz '2026-03-08 07:30Z' spring,
      toeic.study_local_reminder('2026-11-01','01:30','America/New_York')=timestamptz '2026-11-01 06:30Z' fall,
      toeic.study_local_reminder('2026-11-29','00:30','Asia/Ho_Chi_Minh')=timestamptz '2026-11-28 17:30Z' vietnam`);
    assert.deepEqual(
      { spring, fall, vietnam },
      { spring: true, fall: true, vietnam: true },
    );

    await db.exec(await readFile('supabase/seeds/demo.sql', 'utf8'));
    const word = 'ee000000-0000-4000-8000-000000000011';
    const course = 'ee000000-0000-4000-8000-000000000042';
    const firstLesson = 'ee000000-0000-4000-8000-000000000044';
    const secondLesson = 'ee000000-0000-4000-8000-000000000045';
    const makeVersion = async (kind, slug) => {
      const [{ id }] = await q(
        `with root as(insert into toeic.content(kind,slug) values($1,$2) returning id)
        insert into toeic.content_versions(content_id,kind,revision,title,author_id)
        select id,$1,1,$2,$3 from root returning id`,
        [kind, slug, outsider],
      );
      return id;
    };
    const publish = async (id) => {
      await q(
        "update toeic.content_versions set status='in_review',author_id=$2 where id=$1",
        [id, outsider],
      );
      await q(
        "update toeic.content_versions set status='published',published_at=statement_timestamp(),reviewer_id=$2 where id=$1",
        [id, learner],
      );
    };
    await publish(word);
    await publish(course);
    await q(
      'insert into toeic.enrollments(profile_id,version_id) values($1,$2)',
      [learner, course],
    );
    await q(
      'insert into toeic.lesson_progress(profile_id,version_id,lesson_id,progress_percent,completed_at) values($1,$2,$3,100,now())',
      [learner, course, firstLesson],
    );
    const [{ id: license }] =
      await q(`with source as (insert into toeic.content_sources(publisher,source_label) values('Fixture','Original') returning id)
      insert into toeic.content_licenses(source_id,rights_code,attribution,usage_mode)
      select id,'fixture','Fixture','full' from source returning id`);
    const article = await makeVersion('story', 'study-story-fixture');
    await q(
      "insert into toeic.reading_contents(version_id,kind,level,topic,reading_minutes,license_id) values($1,'story','A2','office',3,$2)",
      [article, license],
    );
    await q(
      "insert into toeic.reading_sections values($1,1,'Original study fixture.')",
      [article],
    );
    await publish(article);
    const question = await makeVersion('question', 'study-question-fixture');
    await q(
      `insert into toeic.question_versions(version_id,part,difficulty,topic,skill,question_type,stem,explanation,license_id)
      values($1,5,1,'office','grammar','fixture','Choose.','Explanation.',$2)`,
      [question, license],
    );
    await q(
      `insert into toeic.choices(version_id,position,body,is_correct)
      select $1,n,'Fixture '||n,n=1 from generate_series(1,4) n`,
      [question],
    );
    await publish(question);

    await as(learner);
    await rpc('save_vocabulary', [word]);
    // Choose a zone whose local day has already started, even when the test runs near UTC midnight.
    const zone = new Date().getUTCHours() < 2 ? 'Asia/Ho_Chi_Minh' : 'UTC';
    const [{ today, reminder }] = await q(
      `select (statement_timestamp() at time zone $1)::date::text today,
      ((statement_timestamp()-interval '2 minutes') at time zone $1)::time::text reminder`,
      [zone],
    );
    const settings = [650, null, 60, [1, 2, 3, 4, 5, 6, 7], reminder, zone];
    assert.equal(
      (await rpc('save_study_settings', settings)).toISOString().slice(0, 10),
      today,
    );
    await rpc('save_study_settings', settings);
    const tasks = await q('select * from public.study_tasks order by lane');
    assert.equal(tasks.length, 4);
    assert.equal(
      tasks.find((task) => task.lane === 'lesson').lesson_id,
      secondLesson,
    );
    assert.equal(
      tasks.find((task) => task.lane === 'reading').content_version_id,
      article,
    );
    assert.equal(
      tasks.find((task) => task.lane === 'practice').practice_part,
      5,
    );
    assert.equal(
      tasks.find((task) => task.lane === 'practice').practice_difficulty,
      1,
    );
    const vocab = tasks.find((task) => task.lane === 'vocabulary');
    assert.equal(vocab.title, 'Ôn từ đến hạn');
    assert.equal(vocab.minutes, 24);

    await as(outsider);
    await assert.rejects(
      rpc('change_study_task', [vocab.id, 1, 'done', null]),
      { code: 'P0002' },
    );
    await assert.rejects(rpc('prepare_study_notices'), { code: '42501' });
    await as(learner);
    const lesson = tasks.find((task) => task.lane === 'lesson');
    const done = await rpc('change_study_task', [lesson.id, 1, 'done', null]);
    assert.deepEqual(
      await rpc('change_study_task', [lesson.id, 1, 'done', null]),
      done,
    );
    assert.equal(done.status, 'done');
    await assert.rejects(
      rpc('change_study_task', [lesson.id, 2, 'skip', null]),
      { code: '23505' },
    );
    const readingTask = tasks.find((task) => task.lane === 'reading');
    const [{ tomorrow }] = await q('select ($1::date+1)::text tomorrow', [
      today,
    ]);
    assert.equal(
      (
        await rpc('change_study_task', [
          readingTask.id,
          1,
          'reschedule',
          tomorrow,
        ])
      ).revision,
      2,
    );
    await assert.rejects(
      rpc('change_study_task', [readingTask.id, 1, 'done', null]),
      { code: '23505' },
    );
    await db.exec('reset role');
    const [{ id: skipId }] = await q(
      `insert into toeic.study_tasks(plan_id,title,reason,due_on,minutes)
      select id,'Skip fixture','Fixture',$2::date,1 from toeic.study_plans where profile_id=$1 returning id`,
      [learner, today],
    );
    await as(learner);
    const skipped = await rpc('change_study_task', [skipId, 1, 'skip', null]);
    assert.equal(skipped.status, 'skipped');
    assert.deepEqual(
      await rpc('change_study_task', [skipId, 1, 'skip', null]),
      skipped,
    );
    await rpc('set_study_notifications', ['in_app', true, true, true]);
    await rpc('set_study_notifications', ['email', true, true, true]);
    await db.exec('reset role');
    await q('update toeic.study_tasks set due_on=$2::date-1 where id=$1', [
      vocab.id,
      today,
    ]);

    await service();
    assert.equal(await rpc('prepare_study_notices'), 4);
    assert.equal(await rpc('prepare_study_notices'), 0);
    const claimed = await rpc('claim_study_email');
    const [job] = await q('select * from public.begin_study_email($1)', [
      claimed,
    ]);
    assert.equal(job.recipient, 'learner@example.test');
    assert.equal(job.task_count, 1);
    assert.deepEqual(
      await q('select * from public.begin_study_email($1)', [claimed]),
      [],
    );
    await rpc('settle_study_email', [job.token_id, false, true]);

    await db.exec('reset role');
    const retry = (
      await q(
        'select delivery_attempts, status, next_attempt_at, failure_code from toeic.notification_events where id=$1',
        [job.event_id],
      )
    )[0];
    assert.equal(retry.status, 'pending');
    assert.equal(retry.delivery_attempts, 1);
    assert.ok(retry.next_attempt_at.getTime() > Date.now());
    assert.equal(retry.failure_code, 'provider_temporary');
    // Make only the retry eligible. Its provider request key (event ID) must be preserved.
    await q(
      "update toeic.notification_events set next_attempt_at=statement_timestamp()+interval '1 hour' where channel='email' and id<>$1",
      [job.event_id],
    );
    await q(
      'update toeic.notification_events set next_attempt_at=statement_timestamp() where id=$1',
      [job.event_id],
    );
    await service();
    const token = await rpc('claim_study_email');
    const [again] = await q('select * from public.begin_study_email($1)', [
      token,
    ]);
    assert.equal(again.event_id, job.event_id);
    assert.notEqual(again.token_id, job.token_id);
    await rpc('settle_study_email', [job.token_id, true, false]);
    await rpc('settle_study_email', [again.token_id, true, false]);
    await db.exec('reset role');
    await q(
      "update toeic.notification_events set next_attempt_at=statement_timestamp() where channel='email' and status='pending'",
    );
    await service();
    const reserved = await rpc('claim_study_email');
    assert.ok(reserved);
    await as(learner);
    await rpc('set_study_notifications', ['email', false, true, true]);
    await service();
    assert.deepEqual(
      await q('select * from public.begin_study_email($1)', [reserved]),
      [],
    );
    assert.equal(await rpc('claim_study_email'), null);
    await as(learner);
    const events = await q(
      'select channel,status,delivery_attempts,lease_token from public.notification_events order by channel,status',
    );
    assert.equal(
      events.filter((e) => e.channel === 'email' && e.status === 'sent').length,
      1,
    );
    assert.equal(
      events.filter((e) => e.channel === 'email' && e.status === 'cancelled')
        .length,
      1,
    );
    assert.equal(
      events.filter((e) => e.channel === 'in_app' && e.status === 'sent')
        .length,
      2,
    );
    assert.ok(events.every((event) => event.lease_token === null));
  } finally {
    await db.close();
  }
});
