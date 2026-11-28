import { jsonBody, practiceAccess, reply } from '@/features/practice/http';

const sources = ['practice', 'exam', 'preview'];
const codes = [
  'network',
  'media',
  'play_blocked',
  'download_failed',
  'unavailable',
];

export async function POST(request: Request) {
  const session = await practiceAccess();
  if (session instanceof Response) return session;
  if (Number(request.headers.get('content-length')) > 1024)
    return reply({ error: 'Sự kiện không hợp lệ.' }, 413);
  const body = await jsonBody(request);
  if (body instanceof Response) return body;
  const { source, code } = body;
  if (
    typeof source !== 'string' ||
    !sources.includes(source) ||
    typeof code !== 'string' ||
    !codes.includes(code)
  )
    return reply({ error: 'Sự kiện không hợp lệ.' }, 400);
  console.warn('[listening-playback]', { source, code });
  return new Response(null, { status: 204 });
}
