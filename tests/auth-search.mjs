import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { storageFixture } from './storage-fixture.mjs';

test('tìm kiếm DB: chỉ mục, dấu tiếng Việt, phân trang, xuất bản và quyền sử dụng', async () => {
  const db = new PGlite();
  const author = 'ee000000-0000-4000-8000-000000000101';
  const reviewer = 'ee000000-0000-4000-8000-000000000102';
  const word = 'ee000000-0000-4000-8000-000000000011';
  const story = 'ee000000-0000-4000-8000-000000000012';
  try {
    await db.exec(`
      create role authenticated; create role anon; create role service_role;
      create schema auth;
      create table auth.users(id uuid primary key,raw_user_meta_data jsonb);
      create function auth.uid() returns uuid language sql
      as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    `);
    await db.exec(storageFixture);
    for (const file of (await readdir('supabase/migrations')).sort())
      await db.exec(await readFile('supabase/migrations/' + file, 'utf8'));
    await db.exec(await readFile('supabase/seeds/demo.sql', 'utf8'));
    const q = async (sql, args = []) => (await db.query(sql, args)).rows;
    await q("insert into auth.users values($1,'{}'),($2,'{}')", [
      author,
      reviewer,
    ]);
    await q(
      "insert into toeic.role_assignments(profile_id,role) values($1,'editor')",
      [author],
    );
    await q("insert into toeic.editorial_scopes values($1,'story')", [author]);
    await db.exec('set role anon');
    await assert.rejects(
      q("select * from public.global_search('appointment')"),
      { code: '42501' },
    );
    const assume = async () => {
      await db.exec('reset role');
      await q("select set_config('request.jwt.claim.sub',$1,false)", [author]);
      await db.exec('set role authenticated');
    };
    await assume();
    const search = (term, kind = '', offset = 0) =>
      q('select * from public.global_search($1,$2,$3)', [term, kind, offset]);
    assert.deepEqual(await search('appointment'), []);
    await db.exec('reset role');
    const publish = async (id) => {
      await q(
        "update toeic.content_versions set status='in_review',author_id=$2 where id=$1",
        [id, author],
      );
      await q(
        "update toeic.content_versions set status='published',published_at=now(),reviewer_id=$2 where id=$1",
        [id, reviewer],
      );
    };
    await publish(word);
    await publish(story);
    await assume();
    const accented = await search('CUỘC HẸN', 'word');
    assert.equal(accented[0].id, word);
    assert.equal(accented[0].demo, true);
    assert.deepEqual(await search('cuoc hen', 'word'), accented);
    assert.deepEqual(
      await search('cuộc hẹn'.normalize('NFD'), 'word'),
      accented,
    );
    assert.equal((await search('appoin', 'word'))[0].id, word);
    assert.equal((await search('next appointment', 'story'))[0].id, story);
    assert.deepEqual(await search('appointment', 'news'), []);
    assert.deepEqual(await search('appointment', 'word', 1), []);
    assert.deepEqual(await search("!'<>"), []);
    await assert.rejects(search('appointment', 'draft'), { code: '22023' });
    await db.exec('reset role; set enable_seqscan=off');
    const plan = await q(
      "explain select version_id from toeic.reading_sections where toeic.search_vector(body) @@ 'appointment:*'::tsquery",
    );
    assert.match(
      plan.map((row) => row['QUERY PLAN']).join('\n'),
      /Bitmap Index Scan on search_reading_section/,
    );
    await db.exec(
      "reset enable_seqscan; alter table toeic.content_licenses disable trigger immutable_license; update toeic.content_licenses set valid_until=now()-interval '1 minute' where rights_code='demo-original'; alter table toeic.content_licenses enable trigger immutable_license",
    );
    await assume();
    assert.deepEqual(await search('appointment', 'story'), []);
    assert.equal((await search('appointment', 'word'))[0].id, word);
    await db.exec('reset role');
    await q(
      'update toeic.content_versions set withdrawn_at=now() where id=$1',
      [word],
    );
    await assume();
    assert.deepEqual(await search('appointment'), []);
    await db.exec('reset role');
    await q('update toeic.profiles set suspended_at=now() where id=$1', [
      author,
    ]);
    await assume();
    await assert.rejects(search('appointment'), { code: '42501' });
  } finally {
    await db.close();
  }
});
