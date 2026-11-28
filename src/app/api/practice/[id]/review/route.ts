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
  const { position, word = null } = body;
  if (
    !validInteger(position, 1, 30) ||
    (word !== null && (typeof word !== 'string' || !uuid.test(word)))
  )
    return reply({ error: 'Mục ôn tập không hợp lệ.' }, 400);
  const result = await session.client.rpc('save_practice_review', {
    target: id,
    item: position,
    word,
  });
  return result.error
    ? rpcError(result.error.code)
    : reply({ id: result.data });
}
