import { createClient } from '@supabase/supabase-js';
import { settings } from '@/features/auth/config';
import { uuid } from '@/features/learner/data';
import {
  practiceAccess,
  privateHeaders,
  validInteger,
} from '@/features/practice/http';

export async function GET(
  request: Request,
  {
    params,
  }: { params: Promise<{ id: string; position: string; purpose: string }> },
) {
  const { id, position, purpose } = await params;
  const preview = new URL(request.url).searchParams.get('preview') === '1';
  const item = Number(position);
  if (
    !uuid.test(id) ||
    !['audio', 'image'].includes(purpose) ||
    (!preview && !validInteger(item, 1, 30))
  )
    return new Response(null, { status: 404, headers: privateHeaders });
  const session = await practiceAccess();
  if (session instanceof Response) return session;
  const result = await session.client
    .rpc('practice_media', {
      target: id,
      item: preview ? 0 : item,
      purpose,
      preview,
    })
    .maybeSingle<{ bucket: string; object_key: string }>();
  if (result.error)
    return new Response(null, { status: 502, headers: privateHeaders });
  if (!result.data)
    return new Response(null, { status: 404, headers: privateHeaders });
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return new Response(null, { status: 503, headers: privateHeaders });
  const storage = createClient(settings().url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  }).storage;
  const signed = await storage
    .from(result.data.bucket)
    .createSignedUrl(result.data.object_key, 120);
  if (signed.error || !signed.data?.signedUrl)
    return new Response(null, { status: 502, headers: privateHeaders });
  return new Response(null, {
    status: 307,
    headers: { ...privateHeaders, Location: signed.data.signedUrl },
  });
}
