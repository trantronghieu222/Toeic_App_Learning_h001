import { observeApi, observeDatabase } from '@/features/ops/telemetry';
import { examAccess, examError } from '@/features/exams/http';
import { jsonBody, reply } from '@/features/practice/http';

async function get(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const session = await examAccess(id);
  if (session instanceof Response) return session;
  const result = await observeDatabase('exam_snapshot', () =>
    session.client.rpc('exam_snapshot', { target: id }),
  );
  return result.error ? examError(result.error.code) : reply(result.data);
}

async function post(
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
    const finished = await observeDatabase(
      body.operation === 'submit' ? 'exam_submit' : 'exam_expire',
      () =>
        session.client.rpc('finish_exam', {
          target: id,
          submit: body.operation === 'submit',
        }),
    );
    if (finished.error) return examError(finished.error.code);
  }
  const result = await observeDatabase('exam_snapshot', () =>
    session.client.rpc('exam_snapshot', {
      target: id,
      touch: body.operation === 'resume',
    }),
  );
  return result.error ? examError(result.error.code) : reply(result.data);
}

export const GET = observeApi('exam_snapshot', get);

export const POST = observeApi('exam_command', post);
