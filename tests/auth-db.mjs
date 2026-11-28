import { storageFixture } from './storage-fixture.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
test('quyền RPC, hồ sơ chính chủ và lịch sử cấp/thu hồi quyền', async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role authenticated;create role anon;create role service_role;create schema auth;
 create table auth.users(id uuid primary key,raw_user_meta_data jsonb);
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;`);
    await db.exec(storageFixture);
    for (const file of (await readdir('supabase/migrations')).sort())
      await db.exec(await readFile('supabase/migrations/' + file, 'utf8'));
    const ids = Array.from(
      { length: 4 },
      (_, i) => 'aaaaaaaa-aaaa-4aaa-aaaa-00000000000' + i,
    );
    for (const id of ids)
      await db.query('insert into auth.users values($1,\'{"role":"admin"}\')', [
        id,
      ]);
    const q = async (sql, args = []) => (await db.query(sql, args)).rows;
    assert.deepEqual(
      (await q('select distinct role from toeic.role_assignments')).map(
        (r) => r.role,
      ),
      ['learner'],
    );
    await db.query(
      "insert into toeic.role_assignments(profile_id,role) values($1,'admin'),($2,'editor'),($3,'reviewer')",
      [ids[3], ids[1], ids[2]],
    );
    for (const [i, id] of ids.entries()) {
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        id,
      ]);
      await db.exec('set role authenticated');
      const [{ account }] = await q('select public.my_account() account');
      assert.equal(account.id, id);
      assert.ok(
        account.roles.includes(['learner', 'editor', 'reviewer', 'admin'][i]),
      );
      await assert.rejects(q('select * from toeic.profiles'), {
        code: '42501',
      });
      await assert.rejects(
        q("select public.manage_account_role($1,$2,'admin',true,'test')", [
          ids[3],
          id,
        ]),
        { code: '42501' },
      );
      await db.exec(
        "select public.save_my_profile('Updated',null,null,null,'Asia/Ho_Chi_Minh','vi',null)",
      );
      await db.exec('reset role');
      assert.equal(
        (
          await q(
            "select count(*)::int n from toeic.profiles where display_name='Updated'",
          )
        )[0].n,
        i + 1,
      );
    }
    await db.exec('set role anon');
    await assert.rejects(q('select public.my_account()'), { code: '42501' });
    await db.exec('reset role;set role service_role');
    for (const id of ids.slice(0, 3))
      await assert.rejects(
        q("select public.manage_account_role($1,$2,'admin',true,'test')", [
          id,
          ids[0],
        ]),
        { code: '42501' },
      );
    for (const enabled of [true, true, false])
      await q("select public.manage_account_role($1,$2,'editor',$3,'test')", [
        ids[3],
        ids[0],
        enabled,
      ]);
    await db.exec('reset role');
    assert.equal(
      (await q('select count(*)::int n from toeic.audit_logs'))[0].n,
      2,
    );
    await db.query('update toeic.profiles set suspended_at=now() where id=$1', [
      ids[3],
    ]);
    assert.equal((await q('select public.my_account() a'))[0].a, null);
  } finally {
    await db.close();
  }
});
