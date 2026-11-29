import { observeApi, observeDatabase } from '@/features/ops/telemetry';
import { uuid } from '@/features/learner/data';
import { examAccess, examError } from '@/features/exams/http';
import { jsonBody, reply, validInteger } from '@/features/practice/http';

async function post(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const session = await examAccess(id);
  if (session instanceof Response) return session;
  const body = await jsonBody(request);
  if (body instanceof Response) return body;
  const { position, choice, sequence } = body;
  if (
    !validInteger(position, 1, 32767) ||
    !validInteger(sequence, 1, 2147483646) ||
    (choice !== null && (typeof choice !== 'string' || !uuid.test(choice)))
  )
    return examError('22023');
  const result = await observeDatabase('exam_autosave', () =>
    session.client.rpc('save_exam_choice', {
      target: id,
      item: position,
      choice,
      sequence_no: sequence,
    }),
  );
  if (result.error) return examError(result.error.code);
  const saved = result.data as { accepted: boolean };
  return reply(saved, saved.accepted ? 200 : 409);
}

export const POST = observeApi('exam_autosave', post);
