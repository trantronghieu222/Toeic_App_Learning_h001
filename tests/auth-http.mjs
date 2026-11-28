// Run against the production build and a local Auth/PostgREST test double.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as pause } from 'node:timers/promises';
const encode = (value) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');
test('HTTP: phiên, bốn role, chính chủ và quyền quản trị', async () => {
  const users = new Map(),
    cookies = {},
    id = '11111111-1111-4111-8111-111111111111';
  const exp = Math.floor(Date.now() / 1000) + 3600;
  for (const role of ['learner', 'editor', 'reviewer', 'admin']) {
    const token = [
      encode({ alg: 'HS256', typ: 'JWT' }),
      encode({
        sub: id,
        role: 'authenticated',
        exp,
        iat: exp - 3600,
        tag: role,
      }),
      encode('fixture'),
    ].join('.');
    users.set(token, role);
    cookies[role] =
      'sb-127-auth-token=base64-' +
      encode({
        access_token: token,
        refresh_token: 'fixture',
        expires_at: exp,
        expires_in: 3600,
        token_type: 'bearer',
        user: { id },
      });
  }
  const backend = createServer((req, res) => {
    const token = req.headers.authorization?.slice(7),
      role = users.get(token);
    res.setHeader('content-type', 'application/json');
    if (
      req.url === '/rest/v1/rpc/manage_account_role' &&
      token === 'local-server-fixture'
    ) {
      res.writeHead(204).end();
      return;
    }
    if (!role) {
      res.writeHead(401).end('{}');
      return;
    }
    if (req.url === '/auth/v1/user') {
      res.end(
        JSON.stringify({
          id,
          email_confirmed_at: '2026-01-01',
          user_metadata: {},
          app_metadata: {},
        }),
      );
      return;
    }
    if (req.url === '/rest/v1/rpc/my_account') {
      res.end(JSON.stringify({ id, roles: [role] }));
      return;
    }
    if (req.url.startsWith('/rest/v1/my_attempts?')) {
      const params = new URL(req.url, 'http://localhost').searchParams;
      const own =
        params.get('profile_id') === 'eq.' + id &&
        params.get('id') === 'eq.' + id;
      res.end(JSON.stringify(own ? [{ id, profile_id: id }] : []));
      return;
    }
    res.writeHead(404).end('{}');
  });
  backend.listen(0, '127.0.0.1');
  await once(backend, 'listening');
  const free = createServer();
  free.listen(0, '127.0.0.1');
  await once(free, 'listening');
  const port = free.address().port;
  await new Promise((r) => free.close(r));
  const next = spawn(
    process.execPath,
    [
      'node_modules/next/dist/bin/next',
      'start',
      '-H',
      '127.0.0.1',
      '-p',
      String(port),
    ],
    {
      env: {
        ...process.env,
        SUPABASE_URL: 'http://127.0.0.1:' + backend.address().port,
        SUPABASE_PUBLISHABLE_KEY: 'local-public-fixture',
        SUPABASE_SERVICE_ROLE_KEY: 'local-server-fixture',
      },
      stdio: 'ignore',
    },
  );
  const call = (path, role, method = 'GET') =>
    fetch('http://127.0.0.1:' + port + path, {
      method,
      redirect: 'manual',
      headers: {
        cookie: cookies[role] ?? '',
        'content-type': 'application/json',
      },
      body:
        method === 'POST'
          ? JSON.stringify({
              target: '22222222-2222-4222-8222-222222222222',
              role: 'editor',
              enabled: true,
              reason: 'Test',
            })
          : undefined,
    });
  try {
    let ready = false;
    for (let i = 0; i < 100; i++) {
      try {
        if ((await call('/login')).ok) {
          ready = true;
          break;
        }
      } catch {}
      await pause(100);
    }
    assert.ok(ready, 'Chạy npm run build trước khi kiểm thử HTTP');
    assert.equal((await call('/api/profile')).status, 401);
    assert.equal((await call('/api/admin/roles', null, 'POST')).status, 401);
    assert.equal((await call('/api/attempts/' + id)).status, 401);
    assert.equal((await call('/api/attempts/' + id, 'learner')).status, 200);
    assert.equal(
      (
        await call(
          '/api/attempts/22222222-2222-4222-8222-222222222222',
          'learner',
        )
      ).status,
      404,
    );
    for (const role of Object.keys(cookies)) {
      assert.equal((await call('/api/profile', role)).status, 200, role);
      assert.equal((await call('/api/profile?id=other', role)).status, 403);
      assert.equal(
        (await call('/api/admin/roles', role, 'POST')).status,
        role === 'admin' ? 204 : 403,
        role,
      );
    }
  } finally {
    const ended = once(next, 'exit');
    next.kill();
    if (next.exitCode === null && next.signalCode === null) await ended;
    await new Promise((r) => backend.close(r));
  }
});
