import 'server-only';
import type { serverClient } from '@/features/auth/server';
import type { History, Preview, Queue, ReviewEntry, Session } from './types';

type Client = Awaited<ReturnType<typeof serverClient>>;

export async function practiceSession(client: Client, id: string) {
  const { data, error } = await client.rpc('practice_session', { target: id });
  return { data: data as Session | null, error };
}

export async function practiceHistory(client: Client) {
  const { data, error } = await client.rpc('practice_history');
  return { data: (data as History[] | null) ?? [], error };
}

export async function practiceReview(client: Client, offset: number) {
  const { data, error } = await client.rpc('practice_review_list', {
    page_offset: offset,
  });
  return { data: (data as ReviewEntry[] | null) ?? [], error };
}

export async function questionQueue(client: Client, id?: string, offset = 0) {
  const { data, error } = await client.rpc('question_queue', {
    target: id,
    page_offset: offset,
  });
  return { data: data as Queue | null, error };
}

export async function questionPreview(client: Client, id: string) {
  const { data, error } = await client.rpc('question_preview', { target: id });
  return { data: data as Preview | null, error };
}
