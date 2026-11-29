import { observeApi } from '@/features/ops/telemetry';
import { access } from '@/features/auth/server';
import { parseSearch } from '@/features/search/data';
import { loadSearch } from '@/features/search/server';

async function get(request: Request) {
  const auth = await access();
  const headers = { 'Cache-Control': 'private, no-store' };
  if (auth.status !== 200)
    return new Response(null, { status: auth.status, headers });
  const { searchParams } = new URL(request.url);
  const result = await loadSearch(
    auth.client,
    parseSearch((key) => searchParams.get(key)),
  );
  return result
    ? Response.json(result, { headers })
    : new Response(null, { status: 503, headers });
}

export const GET = observeApi('search', get);
