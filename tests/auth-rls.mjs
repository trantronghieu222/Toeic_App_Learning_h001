import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { storageFixture } from './storage-fixture.mjs';

test('RLS: ownership, publication, independent review and private Storage', async () => {
  const db = new PGlite();
  const [alice, bob, reviewer, admin, form, attempt] = Array.from(
    { length: 6 },
    randomUUID,
  );
  const question = randomUUID();
  const rows = async (sql, args = []) => (await db.query(sql, args)).rows;
  const denied = (sql) => assert.rejects(rows(sql), { code: '42501' });
  async function act(role, id = '') {
    await db.exec('reset role');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
    await db.exec('set role ' + role);
  }
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role;
 create schema auth;create table auth.users(id uuid primary key,raw_user_meta_data jsonb);
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
    await db.exec(storageFixture);
    for (const file of (await readdir('supabase/migrations')).sort())
      await db.exec(await readFile('supabase/migrations/' + file, 'utf8'));
    assert.deepEqual(
      await rows(
        "select relname from pg_class where relnamespace='toeic'::regnamespace and relkind='r' and not relrowsecurity",
      ),
      [],
    );
    for (const id of [alice, bob, reviewer, admin])
      await db.query('insert into auth.users(id) values($1)', [id]);
    await db.exec(`insert into toeic.role_assignments(profile_id,role) values('${alice}','editor'),('${alice}','reviewer'),('${reviewer}','reviewer'),('${admin}','admin');
 insert into storage.buckets(id) values('audio');insert into storage.objects values('audio','private.mp3');
 insert into toeic.content(id,kind,slug) values('${form}','test','test');
 insert into toeic.content_versions(id,content_id,revision,title,kind) values('${form}','${form}',1,'Test','test');
 insert into toeic.test_forms(version_id,mode) values('${form}','practice');
 insert into toeic.content_sources(id,publisher) values('${question}','Test');
 insert into toeic.content_licenses(id,source_id,rights_code,attribution,usage_mode) values('${question}','${question}','test','test','full');
 insert into toeic.content(id,kind,slug) values('${question}','question','question');
 insert into toeic.content_versions(id,content_id,revision,title,kind) values('${question}','${question}',1,'Q','question');
 insert into toeic.question_versions(version_id,part,difficulty,topic,stem,explanation,license_id) values('${question}',5,1,'office','Q','Explanation','${question}');
 insert into toeic.choices(version_id,position,body,is_correct) values('${question}',1,'A',true),('${question}',2,'B',false);
 insert into toeic.test_sections(version_id,section) values('${form}','reading');
 insert into toeic.test_items values('${form}',1,'reading','${question}');
 update toeic.content_versions set status='in_review',author_id='${alice}',reviewer_id='${reviewer}';
 update toeic.content_versions set status='published',published_at=now() where id='${question}';
 update toeic.content_versions set status='published',published_at=now() where id='${form}';
 insert into toeic.attempts(id,profile_id,test_version_id,mode,start_key) values('${attempt}','${alice}','${form}','practice',gen_random_uuid());
 update toeic.content set archived_at=now() where id in ('${question}','${form}');`);
    await act('authenticated', admin);
    for (const id of [alice, reviewer])
      await rows("select public.set_editorial_scope($1,'word',true,'test')", [
        id,
      ]);
    await act('authenticated', alice);
    const [{ id: word }] = await rows(
      "select public.save_word(null,'meeting','Meeting','meeting','cuộc họp','noun','office') id",
    );
    assert.equal((await rows('select * from public.my_attempts')).length, 1);
    assert.equal(
      (await rows('select * from public.content_catalog')).length,
      1,
    );
    await rows('select public.transition_revision($1,false)', [word]);
    await denied("select public.transition_revision('" + word + "',true)");
    await rows('select public.save_response($1,1::smallint,null,false,1)', [
      attempt,
    ]);
    await db.exec('reset role');
    await rows(
      "update toeic.attempts set status='submitted',closed_at=now() where id=$1",
      [attempt],
    );
    await act('authenticated', alice);
    await assert.rejects(
      rows('select public.save_response($1,1::smallint,null,true,2)', [
        attempt,
      ]),
      { code: '23514' },
    );
    await act('authenticated', bob);
    assert.deepEqual(await rows('select * from public.my_attempts'), []);
    await denied(
      "select public.save_response('" + attempt + "',1::smallint,null,false,1)",
    );
    await denied("update toeic.attempts set status='submitted'");
    await denied('update toeic.attempt_results set correct_count=100');
    await denied('update toeic.score_bands set scaled_score=495');
    await denied("update toeic.role_assignments set role='admin'");
    await denied(
      "insert into public.notification_preferences(profile_id,channel) values('" +
        alice +
        "','email')",
    );
    await rows(
      "insert into public.notification_preferences(profile_id,channel) values($1,'email')",
      [bob],
    );
    assert.deepEqual(await rows('select * from public.content_catalog'), []);
    for (const role of ['authenticated', 'anon']) {
      await act(role, role === 'anon' ? '' : bob);
      assert.deepEqual(
        await rows('select * from public.vocabulary_entries'),
        [],
      );
      assert.deepEqual(await rows('select * from storage.objects'), []);
      await denied("insert into storage.objects values('audio','new')");
      assert.deepEqual(
        await rows('delete from storage.objects returning name'),
        [],
      );
    }
    await act('authenticated', reviewer);
    await rows('select public.transition_revision($1,true)', [word]);
    await act('anon');
    assert.equal(
      (await rows('select * from public.vocabulary_entries')).length,
      1,
    );
    const [{ content_id }] = await rows(
      'select content_id from public.content_catalog',
    );
    await act('authenticated', admin);
    await rows("select public.archive_content($1,'test')", [content_id]);
    await act('anon');
    assert.deepEqual(await rows('select * from public.content_catalog'), []);
  } finally {
    await db.close();
  }
});
