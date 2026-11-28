import { uuid } from '@/features/learner/data';
import {
  signListeningAsset,
  type StoredAsset,
} from '@/features/listening/storage';
import { maxAudioBytes } from '@/features/listening/constants';
import {
  practiceAccess,
  privateHeaders,
  validInteger,
} from '@/features/practice/http';

type Track = StoredAsset & {
  asset_id: string;
  mime_type: string;
  size_bytes: number;
  allow_replay: boolean;
  claimed: boolean;
};
type Params = { params: Promise<{ id: string; position: string }> };
const empty = (status: number) =>
  new Response(null, { status, headers: privateHeaders });

async function resolveTrack(context: Params) {
  const { id, position } = await context.params;
  const item = Number(position);
  if (!uuid.test(id) || !validInteger(item, 1, 32767)) return empty(404);
  const session = await practiceAccess();
  if (session instanceof Response) return session;
  const result = await session.client
    .rpc('exam_audio', { target: id, item })
    .maybeSingle<Track>();
  if (result.error) return empty(502);
  if (!result.data) return empty(404);
  return { id, item, client: session.client, track: result.data };
}

export async function GET(_: Request, context: Params) {
  const result = await resolveTrack(context);
  if (result instanceof Response) return result;
  if (!result.track.allow_replay) return empty(405);
  const signed = await signListeningAsset(result.track);
  return new Response(null, {
    status: signed.status,
    headers: {
      ...privateHeaders,
      ...(signed.url ? { Location: signed.url } : {}),
    },
  });
}

export async function POST(request: Request, context: Params) {
  const origin = request.headers.get('origin');
  if (
    request.headers.get('sec-fetch-site') === 'cross-site' ||
    (origin && origin !== new URL(request.url).origin)
  )
    return empty(403);
  const result = await resolveTrack(context);
  if (result instanceof Response) return result;
  const { track, id, item, client } = result;
  if (track.allow_replay) return empty(405);
  if (track.claimed) return empty(409);
  const signed = await signListeningAsset(track);
  if (!signed.url) return empty(signed.status);
  let upstream: Response;
  try {
    upstream = await fetch(signed.url, {
      cache: 'no-store',
      signal: request.signal,
    });
  } catch {
    console.warn('[listening-storage]', { code: 'exam_fetch_failed' });
    return empty(502);
  }
  const expected = Number(track.size_bytes);
  const length = upstream.headers.get('content-length');
  if (
    !Number.isSafeInteger(expected) ||
    expected < 1 ||
    expected > maxAudioBytes ||
    !upstream.ok ||
    !upstream.body ||
    (length !== null && Number(length) !== expected)
  ) {
    await upstream.body?.cancel().catch(() => undefined);
    console.warn('[listening-storage]', { code: 'exam_fetch_failed' });
    return empty(502);
  }
  const claim = await client.rpc('claim_exam_audio', {
    target: id,
    item,
    wanted: track.asset_id,
  });
  if (claim.error || !claim.data) {
    await upstream.body.cancel().catch(() => undefined);
    return empty(claim.error ? 502 : 409);
  }
  let bytes = 0;
  const bounded = upstream.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        bytes += chunk.byteLength;
        if (bytes > maxAudioBytes || bytes > expected)
          throw new Error('Audio size mismatch');
        controller.enqueue(chunk);
      },
      flush() {
        if (bytes !== expected) throw new Error('Audio size mismatch');
      },
    }),
  );
  return new Response(bounded, {
    headers: {
      ...privateHeaders,
      'Content-Type': track.mime_type,
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
