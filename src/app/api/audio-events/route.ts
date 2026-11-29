import { mediaPlayback } from '@/features/ops/telemetry';
import { jsonBody, practiceAccess, reply } from '@/features/practice/http';

const sources = ['practice', 'exam', 'preview'] as const;
const codes = [
  'started',
  'network',
  'media',
  'play_blocked',
  'download_failed',
  'unavailable',
] as const;

export async function POST(request: Request) {
  const session = await practiceAccess();
  if (session instanceof Response) return session;
  if (Number(request.headers.get('content-length')) > 1024)
    return reply({ error: 'Sự kiện không hợp lệ.' }, 413);
  const body = await jsonBody(request);
  if (body instanceof Response) return body;
  const source = sources.find((value) => value === body.source);
  const code = codes.find((value) => value === body.code);
  if (!source || !code) return reply({ error: 'Sự kiện không hợp lệ.' }, 400);
  mediaPlayback(source, code);
  return new Response(null, { status: 204 });
}
