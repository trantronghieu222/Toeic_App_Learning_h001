import 'server-only';

export function trustedMutation(request: Request, requireOrigin = false) {
  const origin = request.headers.get('origin');
  if (request.headers.get('sec-fetch-site') === 'cross-site') return false;
  if (origin === null) return !requireOrigin;
  const configured = process.env.APP_ORIGIN;
  if (configured) {
    try {
      return origin === new URL(configured).origin;
    } catch {
      return false;
    }
  }
  const url = new URL(request.url);
  const host = request.headers.get('host');
  // Next may normalize request.url to the internal bind host.
  return origin === (host ? url.protocol + '//' + host : url.origin);
}

export async function readBoundedJson(request: Request, limit = 8192) {
  if (Number(request.headers.get('content-length')) > limit)
    return { status: 413 } as const;
  if (!request.body) return { status: 400 } as const;
  const reader = request.body.getReader();
  const bytes = new Uint8Array(limit);
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.byteLength > limit) {
        await reader.cancel().catch(() => undefined);
        return { status: 413 } as const;
      }
      bytes.set(value, size);
      size += value.byteLength;
    }
    const data: unknown = JSON.parse(
      new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size)),
    );
    return data && typeof data === 'object' && !Array.isArray(data)
      ? ({ status: 200, body: data as Record<string, unknown> } as const)
      : ({ status: 400 } as const);
  } catch {
    return { status: 400 } as const;
  } finally {
    reader.releaseLock();
  }
}
