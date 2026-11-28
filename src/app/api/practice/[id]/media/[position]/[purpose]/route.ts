import { signListeningAsset } from '@/features/listening/storage';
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
  const signed = await signListeningAsset(result.data);
  return new Response(null, {
    status: signed.status,
    headers: {
      ...privateHeaders,
      ...(signed.url ? { Location: signed.url } : {}),
    },
  });
}
