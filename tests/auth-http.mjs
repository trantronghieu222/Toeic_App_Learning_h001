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
  let learnerData = 'filled';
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
      res.end(
        JSON.stringify({
          id,
          roles: [role],
          display_name: 'Học viên kiểm thử',
          timezone: 'Asia/Ho_Chi_Minh',
          locale: 'vi',
          daily_minutes: 25,
        }),
      );
      return;
    }
    if (req.url.startsWith('/rest/v1/my_attempts?')) {
      const params = new URL(req.url, 'http://localhost').searchParams;
      if (!params.has('id')) {
        res.end(
          JSON.stringify(
            learnerData === 'filled'
              ? [{ id, mode: 'mock', closed_at: '2026-11-28T12:00:00Z' }]
              : [],
          ),
        );
        return;
      }
      const own =
        params.get('profile_id') === 'eq.' + id &&
        params.get('id') === 'eq.' + id;
      res.end(JSON.stringify(own ? [{ id, profile_id: id }] : []));
      return;
    }
    const url = new URL(req.url, 'http://localhost');
    if (
      url.pathname === '/rest/v1/rpc/practice_history' ||
      url.pathname === '/rest/v1/rpc/practice_review_list'
    ) {
      res.end('[]');
      return;
    }
    if (url.pathname === '/rest/v1/rpc/start_practice') {
      res.end(JSON.stringify(id));
      return;
    }
    if (url.pathname === '/rest/v1/rpc/practice_session') {
      res.end(
        JSON.stringify(
          role === 'learner'
            ? {
                id,
                part: 5,
                requested: 1,
                items: [
                  {
                    position: 1,
                    available: true,
                    answer: null,
                    words: null,
                    question: {
                      id,
                      part: 5,
                      title: 'Fixture question',
                      stem: 'Choose the fixture option.',
                      topic: 'office',
                      difficulty: 3,
                      question_type: 'Hoàn thành câu',
                      choices: [{ id, position: 1, body: 'Choice A' }],
                      solution: null,
                    },
                  },
                ],
              }
            : null,
        ),
      );
      return;
    }
    if (url.pathname === '/rest/v1/rpc/answer_practice') {
      if (role !== 'learner') {
        res
          .writeHead(404)
          .end(JSON.stringify({ code: 'P0002', message: 'Missing session' }));
      } else {
        res.end(
          JSON.stringify({
            choice: id,
            correct: true,
            question: {
              solution: {
                correct_choice: id,
                explanation: 'Secret feedback fixture',
                transcript: null,
              },
            },
          }),
        );
      }
      return;
    }
    if (url.pathname === '/rest/v1/rpc/save_practice_review') {
      res.end(JSON.stringify(id));
      return;
    }
    if (url.pathname === '/rest/v1/rpc/practice_media') {
      res.end('[]');
      return;
    }
    if (url.pathname.startsWith('/rest/v1/rpc/course_')) {
      const course = {
        id,
        title: 'Khóa kiểm thử',
        summary: 'Giới thiệu kiểm thử',
        level: 'B1',
        goal_score: 650,
        duration_minutes: 30,
        is_demo: true,
        archived: false,
        enrolled: true,
      };
      switch (url.pathname.split('/').at(-1)) {
        case 'course_catalog':
          res.end(JSON.stringify(learnerData === 'filled' ? [course] : []));
          return;
        case 'course_outline':
          res.end(
            JSON.stringify(
              learnerData === 'filled'
                ? {
                    ...course,
                    revision: 1,
                    resume: id,
                    modules: [
                      {
                        id,
                        title: 'Chủ đề kiểm thử',
                        lessons: [{ id, title: 'Bài kiểm thử', percent: null }],
                      },
                    ],
                  }
                : null,
            ),
          );
          return;
        case 'course_lesson':
          res.end(
            JSON.stringify(
              learnerData === 'filled'
                ? {
                    id,
                    title: 'Bài kiểm thử',
                    course: course.title,
                    body: 'Nội dung bài kiểm thử',
                    archived: false,
                    started: false,
                    percent: 0,
                    next: null,
                    activities: [
                      {
                        id,
                        kind: 'media',
                        required: true,
                        available: false,
                        mime: 'audio/mpeg',
                      },
                    ],
                  }
                : null,
            ),
          );
          return;
        case 'course_editorial':
          res.end(
            JSON.stringify({
              editor: role === 'editor',
              reviewer: role === 'reviewer',
              admin: role === 'admin',
              entries: [],
            }),
          );
          return;
        case 'course_media_asset':
          res.end('[]');
          return;
      }
    }
    if (url.pathname === '/rest/v1/rpc/reading_library') {
      res.end(
        JSON.stringify(
          learnerData === 'filled'
            ? [
                {
                  version_id: id,
                  title: 'Truyện kiểm thử',
                  kind: 'story',
                  is_demo: true,
                  revision: 1,
                  level: 'A2',
                  topic: 'office',
                  reading_minutes: 2,
                  publisher: 'Fixture publisher',
                  attribution: 'Original fixture',
                  rights_code: 'Original',
                  usage_mode: 'full',
                  body_available: true,
                  original_url: 'javascript:alert(99)',
                },
              ]
            : [],
        ),
      );
      return;
    }
    if (url.pathname === '/rest/v1/rpc/reading_payload') {
      res.end(
        JSON.stringify({
          sections: [
            {
              position: 1,
              body: 'Read <img src=x onerror=alert(1)> appointment.',
            },
          ],
          marks: [
            {
              id,
              position: 1,
              word: id,
              sentence: 'Read <img src=x onerror=alert(1)> appointment.',
              term: 'appointment',
              lemma: 'appointment',
              meaning: 'cuộc hẹn',
              examples: [],
            },
          ],
          questions: [
            {
              id,
              stem: 'What is the main idea?',
              skill: 'main_idea',
              choices: [{ id, body: 'A meeting' }],
              answer: null,
            },
          ],
        }),
      );
      return;
    }
    if (url.pathname === '/rest/v1/rpc/reading_editorial') {
      res.end(
        JSON.stringify({
          editor: role === 'editor' ? ['story'] : [],
          reviewer: role === 'reviewer' ? ['story'] : [],
          entries: [],
        }),
      );
      return;
    }
    if (url.pathname === '/rest/v1/rpc/my_reading_word_sources') {
      res.end('[]');
      return;
    }
    if (url.pathname === '/rest/v1/rpc/vocabulary_stats') {
      if (learnerData === 'error') {
        res.writeHead(500).end('{}');
      } else {
        res.end(
          JSON.stringify({
            due: learnerData === 'filled' ? 2 : 0,
            saved: 2,
            remembered: 1,
            reviewed_today: 1,
          }),
        );
      }
      return;
    }
    if (url.pathname === '/rest/v1/rpc/vocabulary_catalog') {
      res.end(
        JSON.stringify(
          learnerData === 'filled'
            ? [
                {
                  version_id: id,
                  lemma: 'meeting fixture',
                  meaning_vi: 'cuộc họp',
                  part_of_speech: 'noun',
                  ipa: 'miːtɪŋ',
                  topic: 'office',
                  level: 'B1',
                  toeic_part: 5,
                  revision: 1,
                  has_audio: false,
                },
              ]
            : [],
        ),
      );
      return;
    }
    if (url.pathname === '/rest/v1/rpc/vocabulary_notebook') {
      res.end(
        JSON.stringify(
          learnerData === 'filled'
            ? [
                {
                  id,
                  version_id: id,
                  lemma: 'meeting fixture',
                  meaning_vi: 'cuộc họp',
                  due_at: '2026-11-28T12:00:00Z',
                  due_status: 'due',
                  last_rating: null,
                  note: null,
                },
              ]
            : [],
        ),
      );
      return;
    }
    const rows = {
      vocabulary_examples: [
        {
          position: 1,
          sentence_en: 'English fixture',
          translation_vi: 'Bản dịch',
        },
      ],
      content_catalog: [{ id, title: 'Khóa kiểm thử' }],
      study_plans: [{ id }],
      study_tasks: [
        {
          id,
          title: 'Học từ kiểm thử',
          due_on: '2099-01-01',
          minutes: 15,
          status: 'pending',
        },
      ],
      notification_events: [
        { id, channel: 'email', sent_at: '2026-11-28T12:00:00Z' },
      ],
      notification_preferences: [{ channel: 'email', enabled: true }],
      attempt_results: [
        {
          attempt_id: id,
          correct_count: 6,
          incorrect_count: 2,
          omitted_count: 1,
          estimated_reading: 100,
        },
      ],
    };
    const relation = url.pathname.split('/').at(-1);
    if (Object.hasOwn(rows, relation)) {
      const kind = url.searchParams.get('kind');
      const catalog =
        kind === 'eq.story'
          ? [{ id, title: 'Truyện kiểm thử' }]
          : kind === 'eq.news'
            ? [{ id, title: 'Tin kiểm thử' }]
            : rows.content_catalog;
      res.end(
        JSON.stringify(
          learnerData === 'filled'
            ? relation === 'content_catalog'
              ? catalog
              : rows[relation]
            : [],
        ),
      );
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
  const call = (path, role, method = 'GET', payload, origin) =>
    fetch('http://127.0.0.1:' + port + path, {
      method,
      redirect: 'manual',
      headers: {
        cookie: cookies[role] ?? '',
        'content-type': 'application/json',
        ...(origin ? { origin } : {}),
      },
      body:
        method === 'POST'
          ? JSON.stringify(
              payload ?? {
                target: '22222222-2222-4222-8222-222222222222',
                role: 'editor',
                enabled: true,
                reason: 'Test',
              },
            )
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
    for (const [route, content] of [
      ['/dashboard', 'Truyện kiểm thử'],
      ['/profile', 'Học viên kiểm thử'],
      ['/notifications', 'Chưa đọc'],
      ['/study-plan', 'Học từ kiểm thử'],
      ['/courses', 'Khóa kiểm thử'],
      ['/courses/' + id, 'Chủ đề kiểm thử'],
      ['/courses/' + id + '/lessons/' + id, 'Nội dung bài kiểm thử'],
      ['/results', 'Reading 100'],
      ['/practice', 'Bắt đầu luyện'],
      ['/practice/' + id, 'Choose the fixture option.'],
      ['/practice/review', 'Chưa có câu sai được lưu.'],
      ['/vocabulary?q=meeting&topic=office&level=B1&part=5', 'meeting fixture'],
      ['/vocabulary/' + id, 'English fixture'],
      ['/vocabulary/notebook', 'meeting fixture'],
      ['/vocabulary/review', 'Anh → Việt'],
      [
        '/reading?kind=story&level=A2&topic=office&minutes=3',
        'Truyện kiểm thử',
      ],
      ['/reading/' + id, 'What is the main idea?'],
    ]) {
      const guest = await call(route);
      if (guest.headers.has('location')) {
        assert.equal(guest.headers.get('location'), '/login', route);
      } else {
        const html = await guest.text();
        assert.match(html, /NEXT_REDIRECT;replace;\/login;/, route);
        assert.ok(!html.includes(content), route);
      }
      const page = await call(route, 'learner');
      assert.equal(page.status, 200, route);
      assert.ok(
        (await page.text())
          .replaceAll('<!---->', '')
          .replaceAll('<!-- -->', '')
          .includes(content),
        route,
      );
    }
    const dashboard = await (await call('/dashboard', 'learner')).text();
    assert.match(dashboard, /<dt>Từ đến hạn ôn<\/dt><dd>2<\/dd>/);
    const lesson = await (
      await call('/courses/' + id + '/lessons/' + id, 'learner')
    ).text();
    assert.match(lesson, /aria-current="page" href="\/courses"/);
    assert.match(lesson, /Nội dung hoặc tệp của hoạt động chưa khả dụng/);
    assert.match(
      await (await call('/courses/' + id, 'learner')).text(),
      /Tiếp tục học/,
    );
    const preview = await (
      await call('/courses/editorial/' + id + '/preview/' + id, 'editor')
    ).text();
    assert.match(preview, /Chế độ xem trước không ghi tiến độ/);
    assert.doesNotMatch(preview, /Lưu bài này để học tiếp/);
    assert.equal(
      (await call('/api/courses/' + id + '/media/' + id, 'learner')).status,
      404,
    );
    assert.equal(
      (await call('/api/courses/' + id + '/media/' + id)).status,
      401,
    );

    const reading = await (await call('/reading/' + id, 'learner')).text();
    assert.match(reading, /&lt;img src=x onerror=alert\(1\)&gt;/);
    assert.doesNotMatch(reading, /<img src=x onerror=alert\(1\)>/);
    assert.doesNotMatch(reading, /href="javascript:/i);
    assert.match(reading, /aria-label="Số đoạn đã lưu"/);
    assert.match(reading, /<fieldset[^>]*><legend>/);
    assert.match(reading, new RegExp('href="#word-' + id + '"'));
    assert.match(reading, /Demo/);

    const deniedEditorial = await call('/reading/editorial', 'learner');
    if (deniedEditorial.headers.has('location')) {
      assert.equal(deniedEditorial.headers.get('location'), '/denied');
    } else {
      assert.match(
        await deniedEditorial.text(),
        /NEXT_REDIRECT;replace;\/denied;/,
      );
    }
    assert.match(
      await (await call('/reading/editorial', 'editor')).text(),
      /Lưu bản nháp/,
    );

    const exercise = '/api/practice/' + id;
    const startBody = {
      part: 5,
      topic: 'office',
      difficulty: 3,
      count: 1,
      requestId: id,
    };
    assert.equal(
      (await call('/api/practice', null, 'POST', startBody)).status,
      401,
    );
    assert.equal(
      (
        await call('/api/practice', 'learner', 'POST', {
          ...startBody,
          part: 8,
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await call(
          '/api/practice',
          'learner',
          'POST',
          startBody,
          'https://other.example',
        )
      ).status,
      403,
    );
    const created = await call('/api/practice', 'learner', 'POST', startBody);
    assert.equal(created.status, 201);
    assert.deepEqual(await created.json(), { id });
    const response = await call(exercise, 'learner');
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    const session = await response.json();
    assert.equal(session.items[0].question.solution, null);
    const practice = await (await call('/practice/' + id, 'learner')).text();
    assert.doesNotMatch(
      practice,
      /Secret feedback fixture|correct_choice|is_correct/,
    );
    assert.equal((await call(exercise, 'reviewer')).status, 404);
    const choice = { position: 1, choice: id };
    assert.equal(
      (await call(exercise + '/answers', 'reviewer', 'POST', choice)).status,
      404,
    );
    assert.equal(
      (
        await call(exercise + '/answers', 'learner', 'POST', {
          position: 1,
          choice: 'invalid',
        })
      ).status,
      400,
    );
    const answered = await call(
      exercise + '/answers',
      'learner',
      'POST',
      choice,
    );
    assert.equal(answered.status, 200);
    assert.equal(
      (await answered.json()).question.solution.explanation,
      'Secret feedback fixture',
    );
    assert.equal(
      (
        await call(exercise + '/review', 'learner', 'POST', {
          position: 1,
          word: id,
        })
      ).status,
      200,
    );
    assert.equal(
      (await call(exercise + '/media/1/audio', 'learner')).status,
      404,
    );

    learnerData = 'empty';
    assert.match(
      await (await call('/courses', 'learner')).text(),
      /Chưa có khóa học đã xuất bản/,
    );
    const missing = await call('/courses/' + id, 'learner');
    if (missing.status !== 404) {
      assert.match(await missing.text(), /NEXT_HTTP_ERROR_FALLBACK;404/);
    }
    learnerData = 'error';
    const failedDashboard = await (await call('/dashboard', 'learner')).text();
    assert.match(failedDashboard, /Không thể tải dữ liệu/);
    assert.match(failedDashboard, /Thử lại/);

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
