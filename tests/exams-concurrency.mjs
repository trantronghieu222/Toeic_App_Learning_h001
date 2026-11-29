// Real, multi-connection integration check in a disposable PostgreSQL 17 container.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { readFile, readdir } from 'node:fs/promises';
import { setTimeout as pause } from 'node:timers/promises';
import { storageFixture } from './storage-fixture.mjs';

const name = 'toeic-exam-race-' + randomUUID().slice(0, 8);
function command(args, input = '') {
  const child = spawn('docker', args, { stdio: ['pipe', 'pipe', 'pipe'] });
  let out = '',
    err = '';
  child.stdout.setEncoding('utf8').on('data', (data) => {
    out += data;
  });
  child.stderr.setEncoding('utf8').on('data', (data) => {
    err += data;
  });
  child.stdin.on('error', () => {});
  child.stdin.end(input);
  return new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) =>
      code === 0 ? resolve(out.trim()) : reject(new Error(err || out)),
    );
  });
}
const sql = (script) =>
  command(
    [
      'exec',
      '-i',
      name,
      'psql',
      '-qAt',
      '-v',
      'ON_ERROR_STOP=1',
      '-U',
      'postgres',
    ],
    script,
  );
const user = '44440000-0000-4000-8000-000000000001';
const reviewer = '44440000-0000-4000-8000-000000000002';
const protection = `select set_config('request.jwt.claim.sub','${user}',false);set role authenticated;`;
try {
  await command([
    'run',
    '--detach',
    '--rm',
    '--name',
    name,
    '--env',
    'POSTGRES_HOST_AUTH_METHOD=trust',
    'postgres:17-alpine',
  ]);
  let ready = false;
  for (let i = 0; i < 40 && !ready; i++) {
    await pause(250);
    ready = await command([
      'exec',
      name,
      'pg_isready',
      '-U',
      'postgres',
      '-h',
      '127.0.0.1',
    ]).then(
      () => true,
      () => false,
    );
  }
  assert.ok(ready);
  await sql(`create role authenticated;create role anon;create role service_role;create schema auth;
    create table auth.users(id uuid primary key,raw_user_meta_data jsonb);
    create function auth.uid() returns uuid language sql as
      $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
  await sql(storageFixture);
  for (const file of (await readdir('supabase/migrations')).sort())
    await sql(await readFile('supabase/migrations/' + file, 'utf8'));
  await sql(
    `insert into auth.users values('${user}','{}'),('${reviewer}','{}');` +
      (await readFile('supabase/seeds/demo.sql', 'utf8')),
  );
  const question =
    await sql(`with root as(insert into toeic.content(kind,slug) values('question','local-race') returning id)
    insert into toeic.content_versions(content_id,kind,revision,title,author_id)
    select root.id,'question',1,'Fixture','${user}' from root returning id;`);
  const choices = (
    await sql(`insert into toeic.question_versions(version_id,part,difficulty,topic,stem,explanation,license_id)
    values('${question}',5,1,'office','Choose','Local test','ee000000-0000-4000-8000-000000000022');
    insert into toeic.choices(version_id,position,body,is_correct) values('${question}',1,'A',true),('${question}',2,'B',false) returning id;
    update toeic.content_versions set status='in_review' where id='${question}';
    update toeic.content_versions set status='published',published_at=clock_timestamp(),reviewer_id='${reviewer}' where id='${question}';`)
  ).split('\n');
  const form =
    await sql(`with root as(insert into toeic.content(kind,slug) values('test','local-race') returning id)
    insert into toeic.content_versions(content_id,kind,revision,title,author_id)
    select root.id,'test',1,'Fixture','${user}' from root returning id;`);
  await sql(`insert into toeic.test_forms(version_id,mode,duration_seconds) values('${form}','mini',120);
    insert into toeic.test_sections(version_id,section,duration_seconds) values('${form}','reading',120);
    insert into toeic.test_items values('${form}',1,'reading','${question}');
    update toeic.content_versions set status='in_review' where id='${form}';
    update toeic.content_versions set status='published',published_at=clock_timestamp(),reviewer_id='${reviewer}' where id='${form}';`);
  const id = (
    await sql(
      `${protection}select public.start_exam('${form}',gen_random_uuid());`,
    )
  )
    .split('\n')
    .at(-1);
  const save = (sequence, choice) =>
    `select public.save_exam_choice('${id}',1,'${choice}',${sequence});`;
  const label = 'toeic_exam_lock_' + name;
  const high = sql(
    `set application_name='${label}';begin;${protection}${save(2, choices[0])}select pg_sleep(2);commit;`,
  );
  let locked = false;
  for (let i = 0; i < 30 && !locked; i++) {
    locked =
      (await sql(
        `select exists(select from pg_stat_activity where application_name='${label}' and wait_event='PgSleep');`,
      )) === 't';
    if (!locked) await pause(30);
  }
  assert.ok(locked, 'The newer write must hold the transaction lock first');
  const low = sql(`${protection}${save(1, choices[1])}`);
  const [newer, older] = await Promise.all([high, low]);
  assert.match(newer, /"accepted": true/);
  assert.match(older, /"reason": "stale"/);

  const deadline = await sql(`with a as (
    insert into toeic.attempts(profile_id,test_version_id,mode,started_at,deadline_at,start_key)
    values('${user}','${form}','mini',clock_timestamp()-interval '119 seconds',clock_timestamp()+interval '1 second',gen_random_uuid()) returning id)
    insert into toeic.exam_runtime(attempt_id,last_seen) select id,clock_timestamp() from a returning attempt_id;`);
  const lockLabel = label + '_expiry';
  const block = sql(
    `set application_name='${lockLabel}';begin;select id from toeic.attempts where id='${deadline}' for update;select pg_sleep(2);commit;`,
  );
  locked = false;
  for (let i = 0; i < 30 && !locked; i++) {
    locked =
      (await sql(
        `select exists(select from pg_stat_activity where application_name='${lockLabel}' and wait_event='PgSleep');`,
      )) === 't';
    if (!locked) await pause(30);
  }
  assert.ok(locked);
  const [submit, expire] = await Promise.all([
    sql(`${protection}select public.finish_exam('${deadline}',true);`),
    sql(`${protection}select public.finish_exam('${deadline}',false);`),
    block,
  ]);
  assert.match(submit, /timed_out$/);
  assert.match(expire, /timed_out$/);
  assert.equal(
    await sql(
      `select count(*) from toeic.attempt_results where attempt_id='${deadline}';`,
    ),
    '1',
  );
  console.log(
    'PostgreSQL concurrent connections: autosave out of order and submit versus expiry passed',
  );
} finally {
  await command(['rm', '--force', name]).catch(() => undefined);
}
