import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  readBoundedJson,
  trustedMutation,
} from '../src/features/security/request.ts';

const endpoint = 'https://example.test/api/practice';
const json = (body, headers = {}) =>
  new Request(endpoint, { method: 'POST', body, headers });

test('kiểm tra Origin và Fetch Metadata', () => {
  assert.equal(
    trustedMutation(json('{}', { origin: 'https://example.test' }), true),
    true,
  );
  assert.equal(trustedMutation(json('{}'), true), false);
  assert.equal(trustedMutation(json('{}', { origin: 'null' })), false);
  assert.equal(
    trustedMutation(json('{}', { 'sec-fetch-site': 'cross-site' })),
    false,
  );
});

test('đọc JSON giới hạn byte, kể cả khi không có Content-Length', async () => {
  assert.deepEqual(await readBoundedJson(json('{"word":"từ"}')), {
    status: 200,
    body: { word: 'từ' },
  });
  assert.deepEqual(await readBoundedJson(json('[]')), { status: 400 });
  assert.deepEqual(await readBoundedJson(json(Uint8Array.of(0xff))), {
    status: 400,
  });
  assert.deepEqual(
    await readBoundedJson(json('{}', { 'content-length': '20000' })),
    { status: 413 },
  );
  const body = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(16));
      controller.enqueue(new Uint8Array(16));
      controller.close();
    },
  });
  const chunked = new Request(endpoint, {
    method: 'POST',
    body,
    duplex: 'half',
  });
  assert.deepEqual(await readBoundedJson(chunked, 24), { status: 413 });
});
