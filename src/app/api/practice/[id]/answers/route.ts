import { uuid } from '@/features/learner/data';
import {
  jsonBody,
  practiceAccess,
  reply,
  rpcError,
  validInteger,
} from '@/features/practice/http';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!uuid.test(id)) return rpcError('P0002');
  const session = await practiceAccess();
  if (session instanceof Response) return session;
  const body = await jsonBody(request);
  if (body instanceof Response) return body;
  const { position, choice } = body;
  if (
    !validInteger(position, 1, 30) ||
    typeof choice !== 'string' ||
    !uuid.test(choice)
  )
    return reply({ error: 'Câu trả lời không hợp lệ.' }, 400);
  const result = await session.client.rpc('answer_practice', {
    target: id,
    item: position,
    choice,
  });
  return result.error ? rpcError(result.error.code) : reply(result.data);
}
