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
  const { position, choice, revision } = body;
  if (
    !validInteger(position, 1, 32767) ||
    !validInteger(revision, 0, 2147483646) ||
    typeof choice !== 'string' ||
    !uuid.test(choice)
  )
    return reply({ error: 'Câu trả lời không hợp lệ.' }, 400);
  const result = await session.client.rpc('save_listening_choice', {
    target: id,
    item: position,
    choice,
    known_revision: revision,
  });
  if (result.error?.code === '23505')
    return reply(
      { error: 'Đáp án đã thay đổi ở phiên khác. Tải lại để đồng bộ.' },
      409,
    );
  if (result.error?.code === '23514')
    return reply({ error: 'Lượt thi đã hết thời gian trả lời.' }, 409);
  return result.error
    ? rpcError(result.error.code, 'Lượt thi không còn mở.')
    : reply({ revision: result.data });
}
