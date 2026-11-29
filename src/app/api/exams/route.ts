import { observeApi, observeDatabase } from '@/features/ops/telemetry';
import { uuid } from '@/features/learner/data';
import { examError } from '@/features/exams/http';
import { jsonBody, practiceAccess, reply } from '@/features/practice/http';

async function post(request: Request) {
  const session = await practiceAccess();
  if (session instanceof Response) return session;
  const body = await jsonBody(request);
  if (body instanceof Response) return body;
  if (
    typeof body.form !== 'string' ||
    typeof body.requestId !== 'string' ||
    !uuid.test(body.form) ||
    !uuid.test(body.requestId)
  )
    return examError('22023');
  const result = await observeDatabase('exam_start', () =>
    session.client.rpc('start_exam', {
      target: body.form,
      request_key: body.requestId,
    }),
  );
  return result.error
    ? examError(result.error.code)
    : reply({ id: result.data }, 201);
}

export const POST = observeApi('exam_start', post);
