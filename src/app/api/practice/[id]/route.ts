import { uuid } from '@/features/learner/data';
import { practiceSession } from '@/features/practice/data';
import { practiceAccess, reply, rpcError } from '@/features/practice/http';

export async function GET(
  _: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!uuid.test(id)) return rpcError('P0002');
  const session = await practiceAccess();
  if (session instanceof Response) return session;
  const result = await practiceSession(session.client, id);
  if (result.error) return rpcError(result.error.code);
  return result.data ? reply(result.data) : rpcError('P0002');
}
