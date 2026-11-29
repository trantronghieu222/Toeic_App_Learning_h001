import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  mediaPlayback,
  observeApi,
  observeDatabase,
  requestFailure,
} from '../src/features/ops/telemetry.ts';

test('telemetry chỉ ghi nhãn, status, thời lượng và mã cho phép', async (t) => {
  const info = t.mock.method(console, 'info', () => {});
  const warn = t.mock.method(console, 'warn', () => {});
  const fixture = 'PRIVATE fixture token and answer contents';
  const wrapped = observeApi(
    'exam_autosave',
    async () => new Response(fixture, { status: 409 }),
  );
  assert.equal((await wrapped()).status, 409);
  await observeDatabase('exam_submit', async () => ({
    error: new Error(fixture),
    data: fixture,
  }));
  await assert.rejects(
    observeApi('search', async () => {
      throw new Error(fixture);
    })(),
    /PRIVATE/,
  );
  mediaPlayback('exam', 'network');
  requestFailure();
  const lines = [...info.mock.calls, ...warn.mock.calls].map(
    (call) => call.arguments[0],
  );
  assert.doesNotMatch(lines.join('\n'), /PRIVATE/);
  const records = lines.map((line) => JSON.parse(line));
  assert.deepEqual(
    records.map((record) => record.event),
    ['api.request', 'db.rpc', 'api.request', 'media.playback', 'web.unhandled'],
  );
  assert.equal(records[0].status, 409);
  assert.equal(records[1].outcome, 'error');
});
