import { createClient } from '@supabase/supabase-js';
import { access } from '@/features/auth/server';
import { settings } from '@/features/auth/config';
import { uuid } from '@/features/learner/data';

const headers = { 'Cache-Control': 'private, no-store' };

export async function GET(
  request: Request,
  { params }: { params: Promise<{ versionId: string; activityId: string }> },
) {
  const { versionId, activityId } = await params;
  if (!uuid.test(versionId) || !uuid.test(activityId))
    return new Response(null, { status: 404, headers });
  const session = await access();
  if (session.status !== 200)
    return new Response(null, { status: session.status, headers });
  const asset = await session.client
    .rpc('course_media_asset', {
      target: versionId,
      activity: activityId,
      preview: new URL(request.url).searchParams.get('preview') === '1',
    })
    .maybeSingle<{ bucket: string; object_key: string }>();
  if (asset.error) return new Response(null, { status: 502, headers });
  if (!asset.data) return new Response(null, { status: 404, headers });
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return new Response(null, { status: 503, headers });
  const storage = createClient(settings().url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  }).storage;
  const signed = await storage
    .from(asset.data.bucket)
    .createSignedUrl(asset.data.object_key, 120);
  if (signed.error || !signed.data?.signedUrl)
    return new Response(null, { status: 502, headers });
  return new Response(null, {
    status: 307,
    headers: { ...headers, Location: signed.data.signedUrl },
  });
}
