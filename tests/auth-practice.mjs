import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { storageFixture } from './storage-fixture.mjs';

test('luyện Part 1–7: lọc, snapshot, khóa đáp án, media và sổ ôn', async () => {
  const db = new PGlite();
  const editor = '90000000-0000-4000-8000-000000000001';
  const reviewer = '90000000-0000-4000-8000-000000000002';
  const learner = '90000000-0000-4000-8000-000000000003';
  const stranger = '90000000-0000-4000-8000-000000000004';
  const key = (number) =>
    '70000000-0000-4000-8000-' + String(number).padStart(12, '0');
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
    await db.exec(seed);
    await q(
      "insert into auth.users values($1,'{}'),($2,'{}'),($3,'{}'),($4,'{}')",
      [editor, reviewer, learner, stranger],
    );
    await q(
      "insert into toeic.role_assignments(profile_id,role) values($1,'editor'),($1,'reviewer'),($2,'reviewer')",
      [editor, reviewer],
    );
    await q(
      "insert into toeic.editorial_scopes values($1,'question'),($2,'question')",
      [editor, reviewer],
    );
    const word = 'ee000000-0000-4000-8000-000000000011';
    const license = 'ee000000-0000-4000-8000-000000000022';
    await q(
      "update toeic.content_versions set status='in_review',author_id=$2 where id=$1",
      [word, editor],
    );
    await q(
      "update toeic.content_versions set status='published',reviewer_id=$2,published_at=now() where id=$1",
      [word, reviewer],
    );
    await db.exec(
      "insert into storage.buckets values('practice',false);insert into storage.objects values('practice','prompt.mp3'),('practice','prompt.png')",
    );
    const [{ id: audio }] = await q(
      "insert into toeic.media_assets(license_id,bucket,object_key,mime_type,size_bytes,sha256) values($1,'practice','prompt.mp3','audio/mpeg',8,repeat('a',64)) returning id",
      [license],
    );
    const [{ id: image }] = await q(
      "insert into toeic.media_assets(license_id,bucket,object_key,mime_type,size_bytes,sha256) values($1,'practice','prompt.png','image/png',8,repeat('b',64)) returning id",
      [license],
    );
    const [{ id: missing }] = await q(
      "insert into toeic.media_assets(license_id,bucket,object_key,mime_type,size_bytes,sha256) values($1,'practice','missing.png','image/png',8,repeat('c',64)) returning id",
      [license],
    );

    const draft = (part) => ({
      title: 'Practice Part ' + part,
      slug: 'practice-fixture-' + part,
      part,
      skill: 'meaning',
      difficulty: 3,
      topic: 'office',
      choices: ['Option A', 'Option B', 'Option C', 'Option D'].slice(
        0,
        part === 2 ? 3 : 4,
      ),
      correct: 2,
      stem: part <= 2 ? 'Listen and choose.' : 'Choose the best answer.',
      explanation: 'Private explanation v1',
      transcript: part <= 4 ? 'Private transcript v1' : null,
      stimulus: part >= 6 ? 'This is the practice passage.' : null,
      publisher: 'TOEIC Flow fixtures',
      source: 'Original test material',
      license: 'fixture-original',
      attribution: 'TOEIC Flow',
      tags: ['work', 'work'],
      words: [word],
      audio: part <= 4 ? audio : null,
      image: part === 1 ? image : null,
      image_alt: part === 1 ? 'Office scene' : null,
    });
    const write = async (payload, target = null) =>
      (
        await q('select public.save_question_draft($1,$2) id', [
          target,
          payload,
        ])
      )[0].id;
    const transition = (id, action, note = 'Reviewed fixture') =>
      q('select public.question_transition($1,$2,$3)', [id, action, note]);
    const get = async (id) =>
      (await q('select public.practice_session($1) data', [id]))[0].data;
    const start = async (
      part,
      index,
      topic = 'office',
      difficulty = 3,
      count = 2,
    ) =>
      (
        await q('select public.start_practice($1,$2,$3,$4,$5) id', [
          part,
          topic,
          difficulty,
          count,
          key(index),
        ])
      )[0].id;
    const answer = async (id, choice) =>
      (await q('select public.answer_practice($1,1,$2) data', [id, choice]))[0]
        .data;
    await as(editor);
    const bank = [];
    for (let part = 1; part <= 7; part++) {
      const id = await write(draft(part));
      await transition(id, 'submit');
      bank.push(id);
    }
    const broken = await write({
      ...draft(1),
      slug: 'missing-image-fixture',
      image: missing,
    });
    await transition(broken, 'submit');
    assert.match(
      (
        await q('select public.question_preview($1) data', [broken])
      )[0].data.issues.join(),
      /ảnh/,
    );
    const wrongTopic = await write({
      ...draft(5),
      slug: 'other-topic',
      topic: 'sales',
    });
    await transition(wrongTopic, 'submit');
    await assert.rejects(transition(bank[0], 'publish'), { code: '42501' });
    await as(reviewer);
    await assert.rejects(
      q('select public.transition_revision($1,true)', [bank[0]]),
      { code: '42501' },
    );
    await assert.rejects(transition(broken, 'publish'), { code: '23514' });
    await transition(broken, 'reject', 'Upload image');
    for (const version of [...bank, wrongTopic])
      await transition(version, 'publish');

    await as(learner);
    assert.equal(
      (await q('select public.question_preview($1) data', [bank[0]]))[0].data,
      null,
    );
    assert.equal(
      (
        await q("select * from public.practice_media($1,0,'audio',true)", [
          bank[0],
        ])
      ).length,
      0,
    );
    await assert.rejects(q('select * from toeic.choices'), { code: '42501' });
    const sessions = [];
    for (let part = 1; part <= 7; part++) {
      const id = await start(part, part);
      const session = await get(id);
      const [item] = session.items;
      assert.equal(session.items.length, 1);
      assert.equal(session.requested, 2);
      assert.equal(item.question.id, bank[part - 1]);
      assert.equal(item.question.part, part);
      assert.equal(item.question.solution, null);
      assert.equal(item.answer, null);
      assert.equal(item.words, null);
      assert.equal(
        Object.hasOwn(item.question.choices[0], 'is_correct'),
        false,
      );
      if (part <= 2) assert.equal(item.question.choices[0].body, null);
      if (part >= 6) assert.match(item.question.stimulus, /practice passage/);
      sessions.push(id);
    }
    assert.equal(await start(1, 1), sessions[0]);
    await assert.rejects(start(1, 1, 'sales'), { code: '23505' });
    await assert.rejects(start(5, 50, 'office', 4), { code: 'P0002' });
    const id = sessions[0];
    const [item] = (await get(id)).items;
    const [bad, good] = item.question.choices;
    assert.equal(
      (await q("select * from public.practice_media($1,1,'audio')", [id]))[0]
        .object_key,
      'prompt.mp3',
    );
    await assert.rejects(q('select public.save_practice_review($1,1)', [id]), {
      code: 'P0002',
    });
    await assert.rejects(answer(id, key(60)), { code: '22023' });
    await as(stranger);
    assert.equal(await get(id), null);
    assert.equal(
      (await q("select * from public.practice_media($1,1,'audio')", [id]))
        .length,
      0,
    );
    await assert.rejects(answer(id, bad.id), { code: 'P0002' });
    await as(learner);
    const result = await answer(id, bad.id);
    assert.equal(result.choice, bad.id);
    assert.equal(result.correct, false);
    assert.equal(result.question.solution.correct_choice, good.id);
    assert.equal(result.question.solution.transcript, 'Private transcript v1');
    assert.deepEqual(await answer(id, good.id), result);
    assert.equal((await get(id)).items[0].words[0].id, word);
    const save = (word) =>
      q('select public.save_practice_review($1,1,$2) id', [id, word]);
    const saved = await save(null);
    assert.deepEqual(await save(null), saved);
    const savedWord = await save(word);
    assert.deepEqual(await save(word), savedWord);
    assert.equal(
      (await q('select * from public.practice_review_list()'))[0].session_id,
      id,
    );

    await as(editor);
    const next = await write({
      ...draft(1),
      previous: bank[0],
      explanation: 'New v2 explanation',
    });
    await transition(next, 'submit');
    await as(reviewer);
    await transition(next, 'publish');
    await as(learner);
    const fresh = await start(1, 100);
    assert.equal((await get(fresh)).items[0].question.id, next);
    assert.equal((await get(id)).items[0].question.id, bank[0]);
    assert.equal(
      (await get(id)).items[0].question.solution.explanation,
      'Private explanation v1',
    );
    await db.exec('reset role');
    await q(
      "update toeic.mutation_limits set requests=15,window_start=date_trunc('minute',clock_timestamp())+interval '1 minute' where owner=$1 and operation='practice_start'",
      [learner],
    );
    await as(learner);
    assert.equal(await start(1, 100), fresh);
    await assert.rejects(start(1, 101), { code: 'PT429' });
    await db.exec(
      "reset role;delete from storage.objects where name='prompt.mp3'",
    );
    await as(learner);
    assert.equal((await get(id)).items[0].available, false);
    assert.equal(
      (await q("select * from public.practice_media($1,1,'audio')", [id]))
        .length,
      0,
    );
    await db.exec('reset role;set role anon');
    await assert.rejects(q('select public.practice_session($1)', [id]), {
      code: '42501',
    });
  } finally {
    await db.close();
  }
});
