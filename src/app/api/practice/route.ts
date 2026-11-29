import { observeApi, observeDatabase } from '@/features/ops/telemetry';
import { uuid } from '@/features/learner/data';
import {
  jsonBody,
  practiceAccess,
  reply,
  rpcError,
  validInteger,
} from '@/features/practice/http';

async function post(request: Request) {
  const session = await practiceAccess();
  if (session instanceof Response) return session;
  const body = await jsonBody(request);
  if (body instanceof Response) return body;
  const { part, topic = '', difficulty = null, count, requestId } = body;
  if (
    !validInteger(part, 1, 7) ||
    !validInteger(count, 1, 30) ||
    (difficulty !== null && !validInteger(difficulty, 1, 5)) ||
    typeof topic !== 'string' ||
    topic.trim().length > 100 ||
    typeof requestId !== 'string' ||
    !uuid.test(requestId)
  )
    return reply({ error: 'Bộ lọc phiên luyện không hợp lệ.' }, 400);
  const result = await observeDatabase('practice_start', () =>
    session.client.rpc('start_practice', {
      part_filter: part,
      topic_filter: topic,
      difficulty_filter: difficulty,
      question_count: count,
      request_key: requestId,
    }),
  );
  if (result.error)
    return rpcError(result.error.code, 'Chưa có câu hỏi phù hợp với bộ lọc.');
  return reply({ id: result.data }, 201);
}

export const POST = observeApi('practice_start', post);
