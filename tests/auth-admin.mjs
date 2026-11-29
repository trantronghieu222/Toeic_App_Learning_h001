import { storageFixture } from './storage-fixture.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('quản trị: quyền RPC/RLS, aggregate, báo lỗi, giấy phép và kiểm toán', async () => {
  const db = new PGlite();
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
    const q = async (sql, args = []) => (await db.query(sql, args)).rows;
    const assume = async (id) => {
      await db.exec('reset role');
      await q("select set_config('request.jwt.claim.sub',$1,false)", [id]);
      await db.exec('set role authenticated');
    };
    const ids = Array.from(
      { length: 12 },
      (_, i) => `abcdef00-0000-4000-8000-${String(i).padStart(12, '0')}`,
    );
    const [admin, editor, reviewer, learner] = ids;
    for (const id of ids)
      await q("insert into auth.users values($1,'{}')", [id]);
    await q("update toeic.profiles set created_at=now()-interval '120 days'");
    await q(
      "insert into toeic.role_assignments(profile_id,role) values($1,'admin'),($2,'editor'),($3,'reviewer')",
      [admin, editor, reviewer],
    );
    await q(
      "insert into toeic.editorial_scopes values($1,'story'),($2,'story')",
      [editor, reviewer],
    );
    await db.exec('set role anon');
    await assert.rejects(q('select public.admin_metrics()'), { code: '42501' });
    for (const subject of [editor, reviewer, learner]) {
      await assume(subject);
      for (const query of [
        'select public.admin_metrics()',
        'select public.admin_operations()',
        'select * from public.admin_users()',
        'select * from public.admin_sources()',
        'select * from public.admin_audit()',
        'select * from toeic.source_registry',
        'select * from toeic.content_reports',
      ])
        await assert.rejects(q(query), { code: '42501' });
    }

    await assume(editor);
    const storyPayload = {
      kind: 'story',
      title: 'Office fixture',
      slug: 'admin-story-fixture',
      topic: 'office',
      level: 'B1',
      minutes: 3,
      publisher: 'Fixture',
      rights: 'Original',
      attribution: 'Test only',
      usage: 'full',
      sections: ['Our team met in the office.'],
      marks: [],
      questions: [],
    };
    const [{ id: story }] = await q('select public.reading_edit(null,$1) id', [
      storyPayload,
    ]);
    const [{ id: draft }] = await q('select public.reading_edit(null,$1) id', [
      { ...storyPayload, slug: 'admin-story-draft-fixture' },
    ]);
    await assert.rejects(
      q("select public.report_content($1,'content','Draft report')", [story]),
      { code: 'P0002' },
    );
    await q("select public.reading_transition($1,'submit')", [story]);
    await assume(reviewer);
    await assert.rejects(
      q("select public.reading_transition($1,'approve')", [story]),
      { code: '22023' },
    );
    await q("select public.reading_transition($1,'approve','Verified text')", [
      story,
    ]);
    await q(
      "select public.reading_transition($1,'publish','Rights verified')",
      [story],
    );

    await assume(learner);
    const [{ id: flag }] = await q(
      "select public.report_content($1,'content','Check example content') id",
      [story],
    );
    await assert.rejects(
      q("select public.admin_update_report($1,'resolved','Done')", [flag]),
      { code: '42501' },
    );
    await db.exec('reset role');
    const completed = (start, end, when) =>
      q(
        `
      insert into toeic.reading_progress(profile_id,version_id,completed_at)
      select uid,$2,(date_trunc('day',statement_timestamp() at time zone 'Asia/Ho_Chi_Minh')
        at time zone 'Asia/Ho_Chi_Minh') - $3::interval
      from unnest($1::uuid[]) uid
    `,
        [ids.slice(start, end), story, when],
      );
    await completed(3, 7, '12 hours');
    await assume(admin);
    const metrics = async (kind = 'all') =>
      (await q("select public.admin_metrics(7,'day',$1) report", [kind]))[0]
        .report;
    let result = await metrics();
    assert.equal(result.totalUsers, 12);
    assert.equal(result.activeUsers, null);
    assert.equal(result.activity, null);
    assert.equal(result.trend, null);
    assert.equal(
      (Date.parse(result.to) - Date.parse(result.from)) / 86_400_000,
      7,
    );
    assert.equal(new Date(result.to).getUTCHours(), 17);
    await assert.rejects(q('select public.admin_metrics(8)'), {
      code: '22023',
    });
    await db.exec('reset role');
    await completed(7, 8, '8 hours');
    await completed(8, 9, '0 hours');
    await assume(admin);
    result = await metrics('story');
    assert.equal(result.activeUsers, 5);
    assert.deepEqual(result.activity, [{ kind: 'story', count: 5 }]);
    assert.equal(result.trend[0].learners, 5);
    assert.doesNotMatch(JSON.stringify(result), /abcdef00|email|display_name/);
    assert.deepEqual((await metrics('news')).activity, []);

    assert.equal(
      (await q('select public.admin_operations() data'))[0].data.reports,
      1,
    );
    await q(
      "select public.admin_update_report($1,'resolved','Reviewed issue')",
      [flag],
    );
    assert.equal(
      (await q('select * from public.admin_reports()'))[0].status,
      'resolved',
    );
    await assert.rejects(
      q("select public.admin_access_change($1,'lock','',true,'Self lock')", [
        admin,
      ]),
      { code: '22023' },
    );
    await q(
      "select public.admin_access_change($1,'scope','news',true,'Expand scope')",
      [editor],
    );
    await q(
      "select public.admin_access_change($1,'lock','',true,'Policy review')",
      [editor],
    );
    const [lock] = await q("select * from public.admin_audit('admin.lock')");
    assert.equal(lock.changes.before.suspended, false);
    assert.equal(lock.changes.after.suspended, true);
    assert.equal(
      (
        await q(
          "select * from public.admin_audit('admin.workflow.reading.approve')",
        )
      )[0].reason,
      'Verified text',
    );
    assert.deepEqual(
      (await q('select * from public.admin_users($1)', [editor]))[0].scopes,
      ['story', 'news'],
    );
    await assume(editor);
    await assert.rejects(q('select public.admin_metrics()'), { code: '42501' });
    await assume(admin);
    const source = {
      publisher: 'Registry fixture',
      author: 'Test author',
      url: 'https://example.org/item',
      rights: 'Original',
      attribution: 'Fixture',
      usage: 'full',
    };
    await assert.rejects(
      q('select public.admin_save_source($1)', [
        { ...source, url: 'javascript:alert(1)' },
      ]),
      { code: '22023' },
    );
    const [{ license }] = await q(
      'select public.admin_save_source($1) license',
      [source],
    );
    const original = (await q('select * from public.admin_sources()')).find(
      (row) => row.license_id === license,
    );
    assert.ok(original);
    const [{ next }] = await q('select public.admin_save_source($1,$2) next', [
      source,
      original.id,
    ]);
    const replacement = (await q('select * from public.admin_sources()')).find(
      (row) => row.license_id === next,
    );
    assert.equal(replacement.revision, 2);
    await q("select public.admin_archive_source($1,'Superseded')", [
      original.id,
    ]);
    assert.equal(
      (await q('select * from public.admin_sources()')).find(
        (row) => row.id === original.id,
      ).archived,
      true,
    );
    await q(
      "select public.admin_attach_license($1,$2,'Replace draft license')",
      [draft, next],
    );
    const [audit] = await q(
      "select * from public.admin_audit('admin.license.attach')",
    );
    assert.equal(audit.changes.after, next);
    assert.notEqual(audit.changes.before, audit.changes.after);
    const [draftAudit] = await q(
      "select * from public.admin_audit('admin.draft.save')",
    );
    assert.equal(draftAudit.changes.before, null);
    assert.match(draftAudit.changes.after.fingerprint, /^[a-f0-9]{32}$/);
    await db.exec('reset role');
    const [{ id: missing }] = await q(
      `insert into toeic.media_assets
      (license_id,bucket,object_key,mime_type,size_bytes,sha256) values
      ($1,'toeic-listening','tracks/admin-test.mp3','audio/mpeg',20,repeat('a',64)) returning id`,
      [next],
    );
    await assume(admin);
    const issue = (await q('select * from public.admin_media_issues()')).find(
      (row) => row.id === missing,
    );
    assert.equal(issue.issue, 'missing');
    await assert.rejects(
      q(
        "select public.admin_attach_license($1,$2,'Replace on published version')",
        [story, next],
      ),
      { code: 'P0002' },
    );
    await assume(learner);
    for (let i = 1; i < 10; i++)
      await q(
        "select public.report_content($1,'content','Repeated test fixture')",
        [story],
      );
    await assert.rejects(
      q("select public.report_content($1,'content','Report above limit')", [
        story,
      ]),
      { code: 'PT429' },
    );
  } finally {
    await db.close();
  }
});
