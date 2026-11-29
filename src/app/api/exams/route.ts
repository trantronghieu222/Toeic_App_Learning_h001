import { uuid } from '@/features/learner/data';
import { examError } from '@/features/exams/http';
import { jsonBody, practiceAccess, reply } from '@/features/practice/http';

export async function POST(request: Request) {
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
  const result = await session.client.rpc('start_exam', {
    target: body.form,
    request_key: body.requestId,
  });
  return result.error
    ? examError(result.error.code)
    : reply({ id: result.data }, 201);
}
