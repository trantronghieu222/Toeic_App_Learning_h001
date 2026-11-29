import 'server-only';

type Operation =
  | 'readiness'
  | 'search'
  | 'practice_start'
  | 'exam_start'
  | 'exam_snapshot'
  | 'exam_autosave'
  | 'exam_submit'
  | 'exam_command'
  | 'exam_expire'
  | 'media_sign'
  | 'study_jobs';

type MediaSource = 'practice' | 'exam' | 'preview';
type MediaCode =
  | 'started'
  | 'network'
  | 'media'
  | 'play_blocked'
  | 'download_failed'
  | 'unavailable';

function metric(event: object, failure = false) {
  const record = JSON.stringify({
    at: new Date().toISOString(),
    service: 'toeic-web',
    ...event,
  });
  if (failure) console.warn(record);
  else console.info(record);
}

export function observeApi<Args extends unknown[]>(
  operation: Operation,
  handler: (...args: Args) => Promise<Response>,
) {
  return async (...args: Args) => {
    const start = performance.now();
    try {
      const response = await handler(...args);
      metric(
        {
          event: 'api.request',
          operation,
          status: response.status,
          duration_ms: Math.round(performance.now() - start),
        },
        response.status >= 500,
      );
      return response;
    } catch (error) {
      metric(
        {
          event: 'api.request',
          operation,
          status: 500,
          duration_ms: Math.round(performance.now() - start),
        },
        true,
      );
      throw error;
    }
  };
}

export async function observeDatabase<Result extends { error: unknown }>(
  operation: Operation,
  query: () => PromiseLike<Result>,
) {
  const start = performance.now();
  let ok = false;
  try {
    const result = await query();
    ok = !result.error;
    return result;
  } finally {
    metric(
      {
        event: operation === 'media_sign' ? 'storage.request' : 'db.rpc',
        operation,
        outcome: ok ? 'ok' : 'error',
        duration_ms: Math.round(performance.now() - start),
      },
      !ok,
    );
  }
}

export function mediaPlayback(source: MediaSource, code: MediaCode) {
  const failed = code !== 'started';
  metric(
    {
      event: 'media.playback',
      outcome: failed ? 'error' : 'started',
      source,
      code,
    },
    failed,
  );
}

export function requestFailure() {
  metric({ event: 'web.unhandled', outcome: 'error' }, true);
}
