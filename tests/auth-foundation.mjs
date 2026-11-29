import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { storageFixture } from './storage-fixture.mjs';

test('foundation corpus publishes searchable lessons and immutable Reading forms', async () => {
  const db = new PGlite();
  const reviewer = 'ee000000-0000-4000-8000-000000000102';
  try {
    await db.exec(`
      create role authenticated; create role anon; create role service_role;
      create schema auth;
      create table auth.users(id uuid primary key, raw_user_meta_data jsonb);
      create function auth.uid() returns uuid language sql
      as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    `);
    await db.exec(storageFixture);
    for (const file of (await readdir('supabase/migrations')).sort()) {
      await db.exec(await readFile('supabase/migrations/' + file, 'utf8'));
    }
    await db.query("insert into auth.users values($1,'{}')", [reviewer]);
    await db.query(
      "insert into toeic.role_assignments(profile_id,role) values($1,'admin')",
      [reviewer],
    );
    const sql = execFileSync(
      'python3',
      ['scripts/generate-foundation-sql.py', '--reviewer', reviewer],
      { encoding: 'utf8' },
    );
    await db.exec(sql);
    await assert.rejects(db.exec(sql), /already installed/);
    const {
      rows: [counts],
    } = await db.query(`
      select
        (select count(*)::int from toeic.vocabulary_entries) as words,
        (select count(*)::int from toeic.course_versions) as courses,
        (select count(*)::int from toeic.lessons) as lessons,
        (select count(*)::int from toeic.test_items i
          join toeic.content_versions v on v.id=i.version_id
          join toeic.content c on c.id=v.content_id
          where c.slug='foundation-01-reading-complete' and v.status='published') as reading
    `);
    assert.deepEqual(counts, {
      words: 285,
      courses: 6,
      lessons: 48,
      reading: 100,
    });
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
      reviewer,
    ]);
    await db.exec('set role authenticated');
    const { rows } = await db.query(
      "select * from public.global_search('appointment','word')",
    );
    assert.ok(rows.some((row) => row.title.toLowerCase() === 'appointment'));
  } finally {
    await db.close();
  }
});
