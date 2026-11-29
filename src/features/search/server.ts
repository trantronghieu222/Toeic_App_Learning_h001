import 'server-only';
import { observeDatabase } from '@/features/ops/telemetry';
import type { serverClient } from '@/features/auth/server';
import { pageLimit, pageSize, type Hit, type Search } from './data';

export async function loadSearch(
  client: Awaited<ReturnType<typeof serverClient>>,
  search: Search,
) {
  if (search.q.length < 2) return { hits: [], more: false };
  const { data, error } = await observeDatabase('search', () =>
    client.rpc('global_search', {
      term: search.q,
      kind_filter: search.kind,
      page_offset: (search.page - 1) * pageSize,
    }),
  );
  if (error) return null;
  const hits = (data ?? []) as Hit[];
  return {
    hits: hits.slice(0, pageSize),
    more: search.page < pageLimit && hits.length > pageSize,
  };
}
