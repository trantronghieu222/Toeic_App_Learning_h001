import 'server-only';
import type { serverClient } from '@/features/auth/server';
import type { ReviewItem, Source, Stats, Word } from './types';

type Client = Awaited<ReturnType<typeof serverClient>>;

export async function catalog(
  client: Client,
  filters: {
    term?: string;
    topic_filter?: string;
    level_filter?: string;
    part_filter?: number;
    page_offset?: number;
    source?: Source;
  } = {},
) {
  const { source, ...args } = filters;
  const { data, error } = await client.rpc('vocabulary_catalog', {
    ...args,
    source_type: source?.type,
    source_id: source?.id,
  });
  return { data: (data as Word[] | null) ?? [], error };
}

export async function notebook(client: Client, mode: string, offset = 0) {
  const { data, error } = await client.rpc('vocabulary_notebook', {
    mode,
    page_offset: offset,
  });
  return { data: (data as ReviewItem[] | null) ?? [], error };
}

export async function vocabularyStats(client: Client) {
  const { data, error } = await client.rpc('vocabulary_stats');
  return { data: data as Stats | null, error };
}
