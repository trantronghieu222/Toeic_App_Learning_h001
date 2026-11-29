import { examAccess, examError } from '@/features/exams/http';
import { jsonBody, reply } from '@/features/practice/http';

export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const session = await examAccess(id);
  if (session instanceof Response) return session;
  const result = await session.client.rpc('exam_snapshot', { target: id });
  return result.error ? examError(result.error.code) : reply(result.data);
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const session = await examAccess(id);
  if (session instanceof Response) return session;
  const body = await jsonBody(request);
  if (body instanceof Response) return body;
  if (!['submit', 'expire', 'resume'].includes(String(body.operation)))
    return examError('22023');
  if (body.operation !== 'resume') {
    const finished = await session.client.rpc('finish_exam', {
      target: id,
      submit: body.operation === 'submit',
    });
    if (finished.error) return examError(finished.error.code);
  }
  const result = await session.client.rpc('exam_snapshot', {
    target: id,
    touch: body.operation === 'resume',
  });
  return result.error ? examError(result.error.code) : reply(result.data);
}
