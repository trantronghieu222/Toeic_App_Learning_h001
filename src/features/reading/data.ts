import 'server-only';
import type { serverClient } from '@/features/auth/server';
import type { Editorial, Entry, Payload } from './types';

type Client = Awaited<ReturnType<typeof serverClient>>;

export async function readingLibrary(
  client: Client,
  filters: {
    kind_filter?: string;
    level_filter?: string;
    topic_filter?: string;
    max_minutes?: number;
    state_filter?: string;
    page_offset?: number;
    target?: string;
  } = {},
) {
  const { data, error } = await client.rpc('reading_library', filters);
  return { data: (data as Entry[] | null) ?? [], error };
}

export async function readingPayload(client: Client, id: string) {
  const { data, error } = await client.rpc('reading_payload', { target: id });
  return { data: data as Payload | null, error };
}

export async function editorialReading(client: Client, id?: string) {
  const { data, error } = await client.rpc('reading_editorial', { target: id });
  return { data: data as Editorial | null, error };
}
