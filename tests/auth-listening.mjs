import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { storageFixture } from './storage-fixture.mjs';
import {
  playbackState,
  playbackRequestAllowed,
  freshAudioUrl,
} from '../src/features/listening/playback.ts';

test('playback state preserves retry on network/expiry and blocks replay after delivery', () => {
  const initial = { phase: 'idle', spent: false };
  const fetching = playbackState(initial, 'request');
  assert.equal(playbackRequestAllowed(fetching, true), false);
  assert.equal(
    playbackRequestAllowed(playbackState(fetching, 'error'), true),
    true,
  );
  assert.equal(
    freshAudioUrl('/media?preview=1', 1),
    '/media?preview=1&retry=1',
  );
  const spent = playbackState(fetching, 'spent');
  assert.equal(
    playbackRequestAllowed(playbackState(spent, 'error'), false),
    false,
  );
  const ended = playbackState(playbackState(spent, 'playing'), 'ended');
  assert.deepEqual(playbackState(ended, 'playing'), ended);
  const waiting = playbackState({ phase: 'playing', spent: false }, 'waiting');
  assert.equal(playbackState(waiting, 'playing').phase, 'playing');
  assert.equal(playbackState(waiting, 'paused').phase, 'paused');
});

test('audio: version registry, private bucket, ownership, no replay and persistent answers', async () => {
  const db = new PGlite();
  const admin = '99000000-0000-4000-8000-000000000001';
  const editor = '99000000-0000-4000-8000-000000000002';
  const learner = '99000000-0000-4000-8000-000000000003';
  const stranger = '99000000-0000-4000-8000-000000000004';
  const asset = '99000000-0000-4000-8000-000000000011';
  const replacement = '99000000-0000-4000-8000-000000000012';
  const q = async (sql, args = []) => (await db.query(sql, args)).rows;
  const as = async (id) => {
    await db.exec('reset role');
    await q("select set_config('request.jwt.claim.sub',$1,false)", [id]);
    await db.exec('set role authenticated');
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
    assert.equal(
      (
        await q(
          "select public,file_size_limit from storage.buckets where id='toeic-listening'",
        )
      )[0].public,
      false,
    );
    await assert.rejects(
      q("update storage.buckets set public=true where id='toeic-listening'"),
      { code: '23514' },
    );
    await q(
      "insert into auth.users values($1,'{}'),($2,'{}'),($3,'{}'),($4,'{}')",
      [admin, editor, learner, stranger],
    );
    await q(
      "insert into toeic.role_assignments(profile_id,role) values($1,'admin'),($2,'editor')",
      [admin, editor],
    );
    await q(
      "insert into storage.objects(bucket_id,name) values('toeic-listening',$1),('toeic-listening',$2)",
      [`tracks/${asset}.mp3`, `tracks/${replacement}.mp3`],
    );
    const register = (
      actor,
      id,
      previous = null,
      bytes = 10,
      mime = 'audio/mpeg',
    ) =>
      q(
        "select public.register_listening_audio($1,$2,$3,$4,$5,repeat('c',64),1000,'Fixture','Original','TOEIC Flow') id",
        [actor, id, previous, mime, bytes],
      );
    await as(admin);
    await assert.rejects(register(admin, asset), { code: '42501' });
    await db.exec('reset role;set role service_role');
    await assert.rejects(register(editor, asset), { code: '42501' });
    await assert.rejects(register(admin, asset, null, 20971521), {
      code: '22023',
    });
    await assert.rejects(register(admin, asset, null, 10, 'text/html'), {
      code: '22023',
    });
    assert.deepEqual(await register(admin, asset), [{ id: asset }]);
    assert.deepEqual(await register(admin, replacement, asset), [
      { id: replacement },
    ]);
    await as(admin);
    const versions = await q(
      'select id,version,prior,latest from public.admin_listening_audio() order by version',
    );
    assert.deepEqual(versions, [
      { id: asset, version: 1, prior: null, latest: false },
      { id: replacement, version: 2, prior: asset, latest: true },
    ]);
    await as(learner);
    assert.equal(
      (await q('select * from public.admin_listening_asset($1)', [asset]))
        .length,
      0,
    );

    await db.exec('reset role');
    const license = 'ee000000-0000-4000-8000-000000000022';
    const createQuestion = async (slug) => {
      const [{ id }] = await q(
        `with root as (insert into toeic.content(kind,slug) values('question',$1) returning id)
        insert into toeic.content_versions(content_id,kind,revision,title,author_id)
        select root.id,'question',1,'Listening item',$2 from root returning id`,
        [slug, editor],
      );
      await q(
        "insert into toeic.question_versions(version_id,part,difficulty,topic,stem,explanation,license_id) values($1,3,1,'office','Choose.','Explanation',$2)",
        [id, license],
      );
      const [{ id: choice }] = await q(
        "insert into toeic.choices(version_id,position,body,is_correct) values($1,1,'A',true),($1,2,'B',false) returning id",
        [id],
      );
      await q("insert into toeic.version_media values($1,$2,'audio')", [
        id,
        asset,
      ]);
      await publish(id);
      return { id, choice };
    };
    const publish = async (id) => {
      await q(
        "update toeic.content_versions set status='in_review' where id=$1",
        [id],
      );
      await q(
        "update toeic.content_versions set status='published',reviewer_id=$2,published_at=now() where id=$1",
        [id, admin],
      );
    };
    const first = await createQuestion('listening-exam-one');
    const second = await createQuestion('listening-exam-two');
    async function attempt(slug, replay) {
      const [{ id: form }] = await q(
        `with root as (insert into toeic.content(kind,slug) values('test',$1) returning id)
        insert into toeic.content_versions(content_id,kind,revision,title,author_id)
        select root.id,'test',1,'Listening fixture',$2 from root returning id`,
        [slug, editor],
      );
      await q(
        "insert into toeic.test_forms(version_id,mode) values($1,'mini')",
        [form],
      );
      await q(
        "insert into toeic.test_sections(version_id,section,allow_replay,allow_seek,allow_pause) values($1,'listening',$2,false,true)",
        [form, replay],
      );
      await q(
        "insert into toeic.test_items values($1,1,'listening',$2),($1,2,'listening',$3)",
        [form, first.id, second.id],
      );
      await publish(form);
      return (
        await q(
          "insert into toeic.attempts(profile_id,test_version_id,mode,start_key) values($1,$2,'mini',gen_random_uuid()) returning id",
          [learner, form],
        )
      )[0].id;
    }
    const strict = await attempt('strict-listening', false);
    const open = await attempt('flexible-listening', true);
    const get = async (id, position = 1) =>
      (await q('select * from public.exam_audio($1,$2)', [id, position]))[0];
    const claim = async (id, position = 1) =>
      (
        await q('select public.claim_exam_audio($1,$2,$3) claimed', [
          id,
          position,
          asset,
        ])
      )[0].claimed;
    await as(stranger);
    assert.equal(await get(strict), undefined);
    assert.equal(await claim(strict), false);
    assert.equal(
      (await q('select public.listening_attempt($1) data', [strict]))[0].data,
      null,
    );
    await as(learner);
    assert.equal((await get(strict)).asset_id, asset);
    assert.equal((await get(strict)).allow_replay, false);
    assert.equal((await get(strict)).allow_pause, false);
    assert.equal((await get(open)).allow_replay, true);
    assert.equal((await get(open)).allow_seek, false);
    assert.equal((await get(open)).allow_pause, true);
    assert.equal(await claim(open), false);
    assert.equal(await claim(strict), true);
    assert.equal(await claim(strict), false);
    assert.equal(await claim(strict, 2), false);
    assert.equal((await get(strict, 2)).claimed, true);
    const save = (revision, choice = first.choice) =>
      q('select public.save_listening_choice($1,1::smallint,$2,$3) revision', [
        strict,
        choice,
        revision,
      ]);
    assert.deepEqual(await save(0), [{ revision: 1 }]);
    assert.deepEqual(await save(0), [{ revision: 1 }]);
    await assert.rejects(save(1, second.choice), { code: '22023' });
    const attemptState = (
      await q('select public.listening_attempt($1) data', [strict])
    )[0].data;
    assert.equal(attemptState.items[0].choice, first.choice);
    assert.equal(
      Object.hasOwn(attemptState.items[0].options[0], 'is_correct'),
      false,
    );
    await db.exec('reset role');
    await q(
      "update toeic.attempts set status='submitted',closed_at=clock_timestamp() where id=$1",
      [strict],
    );
    await as(learner);
    assert.equal(await get(strict), undefined);
    await assert.rejects(save(1), { code: 'P0002' });
  } finally {
    await db.close();
  }
});
