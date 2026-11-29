// Run against the production build and a local Auth/PostgREST test double.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as pause } from 'node:timers/promises';
const encode = (value) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');
function silentWav(samples = 8000) {
  const bytes = Buffer.alloc(44 + samples * 2);
  bytes.write('RIFF', 0);
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(8000, 24);
  bytes.writeUInt32LE(16000, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(samples * 2, 40);
  return bytes;
}

test('HTTP: phiên, bốn role, chính chủ và quyền quản trị', async () => {
  const schedulerSecret = 'fixture-scheduler-secret-at-least-32-characters';
  let scheduledJobs = 0;
  let databaseReady = true;
  let learnerData = 'filled';
  let audioReplay = true;
  let audioClaimed = false;
  let audioOnline = true;
  let signingCount = 0;
  let expiredToken = 0;
  let storedAnswer = null;
  let managedAnswer = null;
  let managedStatus = 'in_progress';
  let rejectSave = true;
  const managed = '11111111-1111-4111-8111-111111111119';
  let uploadMetadata = null;
  const wav = silentWav();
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
    if (req.url === '/rest/v1/rpc/mvp_readiness') {
      return databaseReady
        ? res.end(JSON.stringify('mvp-17'))
        : res
            .writeHead(503)
            .end(JSON.stringify({ message: 'private fixture detail' }));
    }

    if (
      req.url === '/auth/v1/token?grant_type=password' &&
      req.method === 'POST'
    ) {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      req.on('end', () => {
        const request = JSON.parse(body);
        if (
          request.email !== 'learner@example.test' ||
          request.password !== 'Fixture password'
        )
          return res.writeHead(400).end(
            JSON.stringify({
              error_code: 'invalid_credentials',
              msg: 'Fixture denied',
            }),
          );
        const session = JSON.parse(
          Buffer.from(
            cookies.learner.split('base64-')[1],
            'base64url',
          ).toString(),
        );
        res.end(
          JSON.stringify({
            ...session,
            expires_in: 3600,
            user: {
              id,
              email: 'learner@example.test',
              email_confirmed_at: '2026-01-01',
              app_metadata: {},
              user_metadata: {},
            },
          }),
        );
      });
      return;
    }

    if (
      req.url === '/rest/v1/rpc/manage_account_role' &&
      token === 'local-server-fixture'
    ) {
      res.writeHead(204).end();
      return;
    }
    const storagePath = new URL(req.url, 'http://localhost');
    if (
      token === 'local-server-fixture' &&
      req.method === 'POST' &&
      req.url.startsWith('/storage/v1/object/sign/')
    ) {
      req.on('data', () => {});
      req.on('end', () =>
        res.end(
          JSON.stringify({
            signedURL: `/object/sign/toeic-listening/mock.wav?token=${++signingCount}`,
          }),
        ),
      );
      return;
    }
    if (
      req.method === 'GET' &&
      storagePath.pathname ===
        '/storage/v1/object/sign/toeic-listening/mock.wav'
    ) {
      const token = Number(storagePath.searchParams.get('token'));
      if (!audioOnline) {
        res.writeHead(503).end();
        return;
      }
      if (token <= expiredToken) {
        res.writeHead(403).end();
        return;
      }
      res.setHeader('content-type', 'audio/wav');
      res.setHeader('content-length', wav.length);
      res.end(wav);
      return;
    }
    if (
      token === 'local-server-fixture' &&
      req.method === 'POST' &&
      req.url.startsWith('/storage/v1/object/toeic-listening/tracks/')
    ) {
      assert.equal(req.headers['x-upsert'], 'false');
      req.on('data', () => {});
      req.on('end', () =>
        res.end(JSON.stringify({ Key: 'toeic-listening/fixture.wav' })),
      );
      return;
    }
    if (
      token === 'local-server-fixture' &&
      req.url === '/rest/v1/rpc/register_listening_audio'
    ) {
      let raw = '';
      req.on('data', (chunk) => {
        raw += chunk;
      });
      req.on('end', () => {
        uploadMetadata = JSON.parse(raw);
        res.end(JSON.stringify(uploadMetadata.target));
      });
      return;
    }
    if (
      req.url === '/rest/v1/rpc/prepare_study_notices' &&
      token === 'local-server-fixture'
    ) {
      scheduledJobs++;
      res.end('2');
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
    if (req.url === '/rest/v1/rpc/admin_metrics') {
      if (role !== 'admin') return res.writeHead(403).end('{}');
      res.end(
        JSON.stringify({
          asOf: '2026-11-28T18:00:00Z',
          from: '2026-11-21T17:00:00Z',
          to: '2026-11-28T17:00:00Z',
          threshold: 5,
          totalUsers: 12,
          newUsers: null,
          activeUsers: 5,
          plannedMinutes: 0,
          learnedWords: 0,
          reviewedWords: 0,
          courseCompletion: null,
          activity: [],
          trend: null,
          courses: [{ label: '=1+1', count: 5, complete: 5 }],
          parts: [],
        }),
      );
      return;
    }
    if (req.url === '/rest/v1/rpc/admin_operations') {
      if (role !== 'admin') return res.writeHead(403).end('{}');
      res.end(JSON.stringify({ pending: 0, reports: 0, media: 0, news: 0 }));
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
    if (url.pathname === '/rest/v1/rpc/my_study_settings') {
      res.end(JSON.stringify({ days: [1, 3, 5], reminder: '19:30:00' }));
      return;
    }
    if (url.pathname === '/rest/v1/rpc/my_notification_settings') {
      res.end(
        JSON.stringify({
          channels: { in_app: true, email: false },
          topics: { 'in_app/study_reminder': true },
        }),
      );
      return;
    }

    const asset = {
      asset_id: id,
      bucket: 'toeic-listening',
      object_key: 'mock.wav',
      mime_type: 'audio/wav',
      size_bytes: wav.length,
      duration_ms: 1000,
      allow_replay: audioReplay,
      claimed: audioClaimed,
    };
    if (url.pathname === '/rest/v1/rpc/admin_listening_audio') {
      res.end('[]');
      return;
    }
    if (url.pathname === '/rest/v1/rpc/admin_listening_asset') {
      res.end(JSON.stringify(role === 'admin' ? [asset] : []));
      return;
    }
    if (url.pathname === '/rest/v1/rpc/exam_audio') {
      res.end(JSON.stringify(role === 'learner' ? [asset] : []));
      return;
    }
    if (url.pathname === '/rest/v1/rpc/claim_exam_audio') {
      const granted = role === 'learner' && !audioReplay && !audioClaimed;
      if (granted) audioClaimed = true;
      res.end(JSON.stringify(granted));
      return;
    }
    if (
      url.pathname === '/rest/v1/rpc/exam_catalog' ||
      url.pathname === '/rest/v1/rpc/exam_history'
    ) {
      res.end('[]');
      return;
    }
    if (url.pathname === '/rest/v1/rpc/start_exam') {
      res.end(JSON.stringify(managed));
      return;
    }
    if (url.pathname === '/rest/v1/rpc/exam_snapshot') {
      let raw = '';
      req.on('data', (chunk) => {
        raw += chunk;
      });
      req.on('end', () => {
        if (JSON.parse(raw).target === id) {
          res.end(JSON.stringify({ managed: false, status: 'in_progress' }));
          return;
        }
        if (role !== 'learner') {
          res.writeHead(404).end(JSON.stringify({ code: 'P0002' }));
          return;
        }
        const now = Date.now(),
          complete = managedStatus !== 'in_progress';
        res.end(
          JSON.stringify({
            id: managed,
            managed: true,
            title: 'Mini fixture',
            mode: 'mini',
            status: managedStatus,
            started: new Date(now - 1000).toISOString(),
            deadline: new Date(now + 60000).toISOString(),
            serverTime: new Date(now).toISOString(),
            resumeGrace: null,
            sections: [
              {
                name: 'reading',
                active: !complete,
                closes: new Date(now + 60000).toISOString(),
              },
            ],
            items: [
              {
                position: 1,
                section: 'reading',
                part: 5,
                choice: managedAnswer,
                revision: managedAnswer ? 2 : 0,
                stem: 'Managed question fixture',
                options: [{ id, position: 1, body: 'Choice A' }],
                feedback: complete
                  ? {
                      explanation: 'Final-only exam explanation',
                      correctChoice: id,
                    }
                  : null,
              },
            ],
            result: complete
              ? {
                  correct: 1,
                  incorrect: 0,
                  omitted: 0,
                  listening: null,
                  reading: null,
                  breakdown: [],
                }
              : null,
          }),
        );
      });
      return;
    }
    if (url.pathname === '/rest/v1/rpc/save_exam_choice') {
      if (rejectSave) {
        rejectSave = false;
        res.writeHead(503).end(JSON.stringify({ code: 'upstream' }));
        return;
      }
      let raw = '';
      req.on('data', (chunk) => {
        raw += chunk;
      });
      req.on('end', () => {
        managedAnswer = JSON.parse(raw).choice;
        res.end(
          JSON.stringify({
            accepted: true,
            choice: managedAnswer,
            revision: 2,
          }),
        );
      });
      return;
    }
    if (url.pathname === '/rest/v1/rpc/finish_exam') {
      managedStatus = 'submitted';
      res.end(JSON.stringify(managedStatus));
      return;
    }
    if (url.pathname === '/rest/v1/rpc/listening_attempts') {
      res.end(
        JSON.stringify(
          role === 'learner'
            ? [
                {
                  id,
                  title: 'Listening fixture',
                  started_at: '2026-11-28T12:00:00Z',
                },
              ]
            : [],
        ),
      );
      return;
    }
    if (url.pathname === '/rest/v1/rpc/listening_attempt') {
      res.end(
        JSON.stringify(
          role === 'learner'
            ? {
                id,
                title: 'Listening fixture',
                items: [
                  {
                    position: 1,
                    stem: 'Listen to the fixture.',
                    part: 3,
                    choice: storedAnswer,
                    revision: storedAnswer ? 1 : 0,
                    options: [{ id, position: 1, body: 'Fixture option' }],
                    audio: {
                      id,
                      replay: audioReplay,
                      seek: audioReplay,
                      pause: audioReplay,
                      claimed: audioClaimed,
                    },
                  },
                ],
              }
            : null,
        ),
      );
      return;
    }
    if (url.pathname === '/rest/v1/rpc/save_listening_choice') {
      let raw = '';
      req.on('data', (chunk) => {
        raw += chunk;
      });
      req.on('end', () => {
        storedAnswer = JSON.parse(raw).choice;
        res.end('1');
      });
      return;
    }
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
    if (url.pathname === '/rest/v1/rpc/global_search') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      req.on('end', () => {
        const { term, kind_filter, page_offset } = JSON.parse(body);
        if (term === 'error') return res.writeHead(500).end('{}');
        const kind = kind_filter || 'story';
        const count = term === 'office' ? (page_offset === 0 ? 13 : 1) : 0;
        res.end(
          JSON.stringify(
            Array.from({ length: count }, (_, index) => ({
              id:
                index === 0
                  ? id
                  : id.slice(0, -2) + String(index).padStart(2, '0'),
              version_id: id,
              kind,
              title: `Kết quả ${kind} ${page_offset + index + 1}`,
              description: 'Office fixture',
              demo: true,
              part: null,
            })),
          ),
        );
      });
      return;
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
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      req.on('end', () => {
        const filters = JSON.parse(body);
        const word = {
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
        };
        const second = {
          ...word,
          version_id: '55555555-5555-4555-8555-555555555555',
          lemma: 'schedule fixture',
          meaning_vi: 'lịch trình',
        };
        res.end(
          JSON.stringify(
            learnerData !== 'filled'
              ? []
              : filters.word_id || filters.term || filters.topic_filter
                ? [word]
                : [word, second],
          ),
        );
      });
      return;
    }
    if (url.pathname === '/rest/v1/rpc/save_vocabulary') {
      res.end(JSON.stringify(id));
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
          version_id: id,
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
        {
          id,
          channel: 'in_app',
          status: 'sent',
          notification_kind: 'study_reminder',
          sent_at: '2026-11-28T12:00:00Z',
        },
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
        STUDY_SCHEDULER_SECRET: schedulerSecret,
        STUDY_EMAIL_ENV: '',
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
    assert.equal((await call('/api/search?q=office')).status, 401);
    const liveness = await call('/api/health/live');
    assert.equal(liveness.status, 200);
    assert.deepEqual(await liveness.json(), { status: 'ok' });
    const readyProbe = await call('/api/health/ready');
    assert.equal(readyProbe.status, 200);
    assert.equal(readyProbe.headers.get('cache-control'), 'no-store');
    databaseReady = false;
    const unavailableProbe = await call('/api/health/ready');
    assert.equal(unavailableProbe.status, 503);
    assert.deepEqual(await unavailableProbe.json(), { status: 'unavailable' });
    assert.equal((await call('/api/health/live')).status, 200);
    databaseReady = true;
    const guestSearch = await call('/search?q=office');
    if (guestSearch.headers.has('location'))
      assert.equal(guestSearch.headers.get('location'), '/login');
    else
      assert.match(await guestSearch.text(), /NEXT_REDIRECT;replace;\/login;/);
    const searchResponse = await call(
      '/api/search?q=office&kind=story',
      'learner',
    );
    assert.equal(
      searchResponse.headers.get('cache-control'),
      'private, no-store',
    );
    const search = await searchResponse.json();
    assert.equal(search.hits.length, 12);
    assert.ok(search.hits.every((hit) => hit.kind === 'word'));
    assert.equal(search.more, true);
    assert.equal(
      (await (await call('/api/search?q=office&page=2', 'learner')).json())
        .more,
      false,
    );
    assert.equal((await call('/api/search?q=error', 'learner')).status, 503);
    const searchPage = await call('/search?q=office', 'learner');
    assert.match(await searchPage.text(), /Kết quả word 1/);
    if (process.env.TOEIC_BROWSER_MODULE) {
      const { verifySearchBrowser } = await import('./search-browser.mjs');
      await verifySearchBrowser(
        'http://127.0.0.1:' + port,
        cookies.learner,
        id,
        cookies.admin,
      );
    }
    const exportPath = '/api/admin/reports?days=7&bucket=week&kind=course';
    assert.equal((await call(exportPath)).status, 401);
    for (const role of ['learner', 'editor', 'reviewer'])
      assert.equal((await call(exportPath, role)).status, 403);
    const exportResponse = await call(exportPath, 'admin');
    assert.equal(exportResponse.status, 200);
    assert.equal(
      exportResponse.headers.get('cache-control'),
      'private, no-store',
    );
    const csv = await exportResponse.text();
    assert.match(csv, /"'=1\+1","5","5"/);
    assert.match(csv, /"Đăng ký mới","",""/);
    assert.doesNotMatch(csv, /11111111|@|Học viên kiểm thử/);
    const adminPage = await call(
      '/admin?days=7&bucket=week&kind=course',
      'admin',
    );
    assert.equal(adminPage.status, 200);
    const adminHtml = await adminPage.text();
    assert.match(adminHtml, /Tổng quan hệ thống/);
    assert.match(adminHtml, /Tải CSV tổng hợp/);
    assert.match(adminHtml, /Dữ liệu được ẩn/);
    for (const [route, content] of [
      ['/dashboard', 'Học theo câu'],
      ['/profile', 'Học viên kiểm thử'],
      ['/notifications', 'Chưa đọc'],
      ['/study-plan', 'Học từ kiểm thử'],
      ['/practice/' + id, 'Choose the fixture option.'],
      ['/practice/review', 'Chưa có câu sai được lưu.'],
      ['/vocabulary?q=meeting&topic=office&level=B1&part=5', 'meeting fixture'],
      ['/vocabulary/' + id, 'English fixture'],
      ['/vocabulary/notebook', 'meeting fixture'],
      ['/vocabulary/review', 'Anh → Việt'],
      ['/vocabulary/study?mode=cards&topic=office', 'meeting fixture'],
      ['/vocabulary/study?mode=sentences', 'English fixture'],
      ['/vocabulary/study?mode=choices', 'Chọn đáp án'],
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
    for (const route of [
      '/courses',
      '/courses/' + id,
      '/courses/' + id + '/lessons/' + id,
      '/reading',
      '/practice',
      '/exams',
      '/results',
    ]) {
      const retired = await call(route, 'learner');
      assert.equal(retired.status, 307, route);
      assert.equal(retired.headers.get('location'), '/vocabulary', route);
    }
    assert.doesNotMatch(
      dashboard,
      /href="\/(courses|reading|practice|exams|results)([/"?])/,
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

    const exam = '/api/exams/' + id + '/listening';
    const track = exam + '/1';
    assert.equal((await call(track)).status, 401);
    assert.equal((await call(track, 'reviewer')).status, 404);
    const firstSigned = await call(track, 'learner');
    assert.equal(firstSigned.status, 307);
    assert.equal(firstSigned.headers.get('cache-control'), 'private, no-store');
    const firstUrl = firstSigned.headers.get('location');
    expiredToken = signingCount;
    assert.equal((await fetch(firstUrl)).status, 403);
    const freshSigned = await call(track + '?retry=1', 'learner');
    assert.notEqual(firstUrl, freshSigned.headers.get('location'));
    assert.equal(
      (await fetch(freshSigned.headers.get('location'))).status,
      200,
    );
    audioReplay = false;
    assert.equal((await call(track, 'learner')).status, 405);
    audioOnline = false;
    assert.equal((await call(track, 'learner', 'POST', {})).status, 502);
    assert.equal(audioClaimed, false);
    audioOnline = true;
    const onceTrack = await call(track, 'learner', 'POST', {});
    assert.equal(onceTrack.status, 200);
    assert.equal(onceTrack.headers.has('location'), false);
    assert.deepEqual(Buffer.from(await onceTrack.arrayBuffer()), wav);
    assert.equal((await call(track, 'learner', 'POST', {})).status, 409);
    const savedListening = await call(exam, 'learner', 'POST', {
      position: 1,
      choice: id,
      revision: 0,
    });
    assert.equal(savedListening.status, 200);
    assert.deepEqual(await savedListening.json(), { revision: 1 });
    const restored = await (await call('/exams/' + id, 'learner')).text();
    assert.match(restored, /Đã dùng lượt phát/);
    assert.match(restored, /checked=""/);

    const upload = (role, bytes, origin = 'http://127.0.0.1:' + port) => {
      const data = new FormData();
      data.set('audio', new Blob([bytes], { type: 'audio/wav' }), 'test.wav');
      data.set('publisher', 'Fixture author');
      data.set('rights', 'Original fixture');
      data.set('credit', 'TOEIC Flow');
      return fetch('http://127.0.0.1:' + port + '/api/admin/listening', {
        method: 'POST',
        headers: { cookie: cookies[role] ?? '', origin },
        body: data,
      });
    };
    assert.equal(
      (await upload('admin', wav, 'https://outside.example')).status,
      403,
    );
    assert.equal(
      (
        await call('/api/practice', 'learner', 'POST', {
          ...startBody,
          padding: 'x'.repeat(8192),
        })
      ).status,
      413,
    );
    assert.equal((await upload('learner', wav)).status, 403);
    assert.equal(
      (await upload('admin', Buffer.from('<html>not audio</html>'))).status,
      415,
    );
    assert.equal(
      (await upload('admin', Buffer.alloc(20 * 1024 * 1024 + 1))).status,
      413,
    );
    assert.equal((await upload('admin', wav)).status, 201);
    assert.equal(uploadMetadata.mime, 'audio/wav');
    assert.equal(uploadMetadata.duration, 1000);
    assert.equal(uploadMetadata.bytes, wav.length);
    assert.match(uploadMetadata.digest, /^[a-f0-9]{64}$/);
    const largerWav = silentWav(5_300_000);
    assert.equal((await upload('admin', largerWav)).status, 201);
    assert.equal(uploadMetadata.bytes, largerWav.length);

    assert.equal(
      (await call('/api/admin/listening/' + id, 'learner')).status,
      403,
    );
    assert.equal(
      (await call('/api/admin/listening/' + id, 'admin')).status,
      307,
    );
    assert.equal(
      (
        await call('/api/audio-events', 'learner', 'POST', {
          source: 'exam',
          code: 'network',
        })
      ).status,
      204,
    );
    assert.equal(
      (
        await call('/api/audio-events', 'learner', 'POST', {
          source: 'exam',
          code: 'https://secret.example',
        })
      ).status,
      400,
    );

    const managedPath = '/api/exams/' + managed;
    assert.equal(
      (await call('/api/exams', 'learner', 'POST', { form: id, requestId: id }))
        .status,
      201,
    );
    assert.equal((await call(managedPath, 'reviewer')).status, 404);
    const initialExam = await (
      await call('/exams/' + managed, 'learner')
    ).text();
    assert.doesNotMatch(initialExam, /Final-only exam explanation/);
    const queued = { position: 1, choice: id, sequence: 2 };
    assert.equal(
      (await call(managedPath + '/answer', 'learner', 'POST', queued)).status,
      502,
    );
    assert.equal(
      (await (await call(managedPath, 'learner')).json()).items[0].choice,
      null,
    );
    assert.equal(
      (await call(managedPath + '/answer', 'learner', 'POST', queued)).status,
      200,
    );
    assert.equal(
      (
        await (
          await call(managedPath, 'learner', 'POST', { operation: 'resume' })
        ).json()
      ).items[0].choice,
      id,
    );
    const submitted = await (
      await call(managedPath, 'learner', 'POST', { operation: 'submit' })
    ).json();
    assert.equal(submitted.status, 'submitted');
    assert.equal(submitted.result.correct, 1);
    assert.match(
      await (await call('/exams/' + managed, 'learner')).text(),
      /Final-only exam explanation/,
    );

    const studyHtml = await (await call('/study-plan', 'learner')).text();
    assert.match(studyHtml, /Điểm mục tiêu TOEIC/);
    assert.match(studyHtml, /Ngày học trong tuần/);
    const notifications = await (
      await call('/notifications', 'learner')
    ).text();
    assert.match(
      notifications,
      /Email chưa bật hoặc chưa cấu hình nhà cung cấp/,
    );
    assert.match(notifications, /Nhắc nhiệm vụ quá hạn/);
    const issueReminder = (authorization) =>
      fetch('http://127.0.0.1:' + port + '/api/jobs/study-reminders', {
        method: 'POST',
        headers: { authorization },
      });
    assert.equal((await issueReminder('Bearer wrong')).status, 401);
    assert.equal(scheduledJobs, 0);
    const scheduled = await issueReminder('Bearer ' + schedulerSecret);
    assert.equal(scheduled.status, 200);
    assert.deepEqual(await scheduled.json(), {
      prepared: 2,
      email: 'unconfigured',
      sent: 0,
      retryOrFailed: 0,
    });
    assert.equal(scheduledJobs, 1);

    learnerData = 'empty';
    assert.match(
      await (await call('/vocabulary/study?mode=cards', 'learner')).text(),
      /Chưa có thẻ trong nhóm này/,
    );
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
